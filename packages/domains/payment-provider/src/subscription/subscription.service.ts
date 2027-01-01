'use strict';

import crypto from 'crypto';
import axios from 'axios';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { RazorpaySubscriptionService } from './razorpay-subscription.service';

function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

function timingSafeCompare(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface CreatePlanInput {
  clientId: string;
  clientSecret: string;
  planCode: string;
  name: string;
  description?: string;
  amount: number;
  currency?: string;
  interval?: 'MONTHLY' | 'YEARLY' | 'WEEKLY';
  intervalCount?: number;
  trialDays?: number;
  metadata?: Record<string, any>;
}

export interface CreateSubscriptionSessionInput {
  clientId: string;
  clientSecret: string;
  planCode: string;
  amount?: number;
  recurringAmount?: number;
  setupAmount?: number;
  trialDays?: number;
  totalCount?: number;
  customerEmail?: string;
  currency?: string;
  title?: string;
  description?: string;
  returnUrl?: string;
  cancelUrl?: string;
  metadata?: Record<string, any>;
  expiresInMinutes?: number;
  paymentSource?: 'WALLET' | 'RAZORPAY_RECURRING' | 'HYBRID';
}

export class SubscriptionService {
  /**
   * Helper to authenticate developer OAuth credentials
   */
  private static async authenticateApp(clientId: string, clientSecret: string) {
    const app = await (prisma as any).oAuthApp.findUnique({
      where: { clientId },
    });

    if (!app || !app.isActive) {
      throw new Error('Invalid or inactive OAuth client credentials');
    }

    const isValidSecret = timingSafeCompare(hashSecret(clientSecret), app.clientSecretHash);
    if (!isValidSecret) {
      throw new Error('Invalid client secret');
    }

    if (app.enablePay === false) {
      throw new Error('180 Pay is currently disabled for this application.');
    }

    return app;
  }

  /**
   * 1. Register or update a reusable subscription plan (Open API for any developer)
   * Also automatically provisions a corresponding plan in Razorpay Subscriptions
   */
  static async createOrUpdatePlan(input: CreatePlanInput) {
    const {
      clientId,
      clientSecret,
      planCode,
      name,
      description = '',
      amount,
      currency = 'USD',
      interval = 'MONTHLY',
      intervalCount = 1,
      trialDays = 0,
      metadata = {},
    } = input;

    if (!planCode || !name || !amount || amount <= 0) {
      throw new Error('planCode, name, and valid amount (>0) are required');
    }

    const app = await this.authenticateApp(clientId, clientSecret);

    // Sync with Razorpay Subscriptions Plan API
    let razorpayPlanId: string | null = null;
    try {
      razorpayPlanId = await RazorpaySubscriptionService.syncPlanWithRazorpay({
        planCode: planCode.toLowerCase().trim(),
        name,
        description,
        amount,
        currency,
        interval,
      });
    } catch (err: any) {
      console.warn('[SubscriptionService] Razorpay plan sync non-blocking note:', err.message);
    }

    let plan;
    try {
      plan = await (prisma as any).subscriptionPlan.upsert({
        where: {
          appId_planCode: {
            appId: app.id,
            planCode: planCode.toLowerCase().trim(),
          },
        },
        update: {
          name,
          description,
          amount: Math.round(amount * 100) / 100,
          currency: currency.toUpperCase(),
          interval,
          intervalCount,
          trialDays,
          razorpayPlanId: razorpayPlanId || undefined,
          metadata,
          isActive: true,
        },
        create: {
          appId: app.id,
          planCode: planCode.toLowerCase().trim(),
          name,
          description,
          amount: Math.round(amount * 100) / 100,
          currency: currency.toUpperCase(),
          interval,
          intervalCount,
          trialDays,
          razorpayPlanId,
          metadata,
          isActive: true,
        },
      });
    } catch (upsertErr: any) {
      if (upsertErr.message?.includes('razorpayPlanId')) {
        plan = await (prisma as any).subscriptionPlan.upsert({
          where: {
            appId_planCode: {
              appId: app.id,
              planCode: planCode.toLowerCase().trim(),
            },
          },
          update: {
            name,
            description,
            amount: Math.round(amount * 100) / 100,
            currency: currency.toUpperCase(),
            interval,
            intervalCount,
            trialDays,
            metadata: { ...metadata, razorpayPlanId },
            isActive: true,
          },
          create: {
            appId: app.id,
            planCode: planCode.toLowerCase().trim(),
            name,
            description,
            amount: Math.round(amount * 100) / 100,
            currency: currency.toUpperCase(),
            interval,
            intervalCount,
            trialDays,
            metadata: { ...metadata, razorpayPlanId },
            isActive: true,
          },
        });
        if (razorpayPlanId) {
          try {
            await (prisma as any).$executeRawUnsafe(
              `UPDATE "SubscriptionPlan" SET "razorpayPlanId" = $1 WHERE "id" = $2`,
              razorpayPlanId,
              plan.id
            );
            plan.razorpayPlanId = razorpayPlanId;
          } catch (_) {}
        }
      } else {
        throw upsertErr;
      }
    }

    return {
      success: true,
      data: plan,
    };
  }

  /**
   * 2. List all available plans for a developer app
   */
  static async listPlans(clientId: string) {
    const app = await (prisma as any).oAuthApp.findUnique({
      where: { clientId },
      select: { id: true, name: true },
    });

    if (!app) {
      throw new Error('OAuth app not found');
    }

    const plans = await (prisma as any).subscriptionPlan.findMany({
      where: { appId: app.id, isActive: true },
      orderBy: { amount: 'asc' },
    });

    return {
      success: true,
      data: plans,
    };
  }

  /**
   * 3. Create a recurring Subscription Checkout Session
   */
  static async createSubscriptionSession(input: CreateSubscriptionSessionInput) {
    const {
      clientId,
      clientSecret,
      planCode,
      amount: overrideAmount,
      recurringAmount: overrideRecurringAmount,
      setupAmount: explicitSetupAmount,
      trialDays: explicitTrialDays,
      totalCount: explicitTotalCount,
      customerEmail,
      currency: overrideCurrency,
      title: overrideTitle,
      description,
      returnUrl,
      cancelUrl,
      metadata,
      expiresInMinutes = 60,
      paymentSource = 'WALLET',
    } = input;

    const app = await this.authenticateApp(clientId, clientSecret);

    const plan = await (prisma as any).subscriptionPlan.findUnique({
      where: {
        appId_planCode: {
          appId: app.id,
          planCode: planCode.toLowerCase().trim(),
        },
      },
    });

    if (!plan || !plan.isActive) {
      throw new Error(`Subscription plan "${planCode}" not found or inactive`);
    }

    const recurringAmount =
      overrideRecurringAmount !== undefined && Number(overrideRecurringAmount) > 0
        ? Math.round(Number(overrideRecurringAmount) * 100) / 100
        : overrideAmount !== undefined && Number(overrideAmount) > 0 && explicitTrialDays === undefined && explicitSetupAmount === undefined
        ? Math.round(Number(overrideAmount) * 100) / 100
        : plan.amount;

    const effectiveTrialDays =
      explicitTrialDays !== undefined && explicitTrialDays !== null
        ? Math.max(0, Math.floor(Number(explicitTrialDays)))
        : Math.max(0, Number(plan.trialDays || 0));

    const hasExplicitSetup = explicitSetupAmount !== undefined && explicitSetupAmount !== null;
    const upfrontAmount = hasExplicitSetup
      ? Math.max(0, Math.round(Number(explicitSetupAmount) * 100) / 100)
      : overrideRecurringAmount && Number(overrideRecurringAmount) > 0 && overrideAmount !== undefined && Number(overrideAmount) >= 0 && Number(overrideAmount) !== Number(overrideRecurringAmount)
      ? Math.round(Number(overrideAmount) * 100) / 100
      : effectiveTrialDays > 0
      ? 0
      : recurringAmount;

    const finalCurrency = (overrideCurrency || plan.currency || 'USD').toUpperCase();
    const finalTitle = overrideTitle || `${plan.name} (${plan.interval.toLowerCase()} subscription)`;
    const appCredentials =
      (app as any).customGatewayType === 'RAZORPAY' && (app as any).customGatewayKeyId && (app as any).customGatewaySecret
        ? { keyId: (app as any).customGatewayKeyId, keySecret: (app as any).customGatewaySecret }
        : null;

    const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

    // If Razorpay plan ID is missing, try provisioning now
    let razorpayPlanId = plan.razorpayPlanId;
    if (!razorpayPlanId) {
      try {
        razorpayPlanId = await RazorpaySubscriptionService.syncPlanWithRazorpay({
          planCode: plan.planCode,
          name: plan.name,
          description: plan.description || '',
          amount: recurringAmount,
          currency: finalCurrency,
          interval: plan.interval,
          intervalCount: plan.intervalCount || 1,
          credentials: appCredentials,
        });
        await (prisma as any).subscriptionPlan.update({
          where: { id: plan.id },
          data: { razorpayPlanId },
        });
      } catch (_) {}
    }

    const startAtEpoch =
      effectiveTrialDays > 0
        ? Math.floor(Date.now() / 1000) + effectiveTrialDays * 24 * 60 * 60
        : undefined;
    const addons =
      effectiveTrialDays > 0 && upfrontAmount > 0
        ? [
            {
              item: {
                name: `${plan.name} AutoPay Setup`,
                amount: Math.round(upfrontAmount * 100),
                currency: finalCurrency,
              },
            },
          ]
        : undefined;

    // Provision Razorpay recurring subscription if backed by Razorpay
    let razorpaySub: any = null;
    if (razorpayPlanId) {
      try {
        razorpaySub = await RazorpaySubscriptionService.createRazorpaySubscription({
          razorpayPlanId,
          totalCount: explicitTotalCount || (plan.interval === 'YEARLY' ? 10 : plan.interval === 'WEEKLY' ? 104 : 60),
          startAt: startAtEpoch,
          addons,
          credentials: appCredentials,
          notes: {
            appId: app.id,
            planCode: plan.planCode,
            clientCompanyId: metadata?.companyId || '',
            trialDays: String(effectiveTrialDays),
          },
        });
      } catch (_) {}
    }

    const session = await (prisma as any).checkoutSession.create({
      data: {
        appId: app.id,
        amount: upfrontAmount,
        originalAmount: upfrontAmount,
        currency: finalCurrency,
        status: 'PENDING',
        mode: 'subscription',
        planId: plan.id,
        billingInterval: plan.interval,
        title: finalTitle,
        description: description || plan.description || '',
        returnUrl: returnUrl || '',
        cancelUrl: cancelUrl || '',
        metadata: {
          ...(metadata || {}),
          planCode: plan.planCode,
          planId: plan.id,
          planTier: plan.planCode.includes('enterprise') 
            ? 'ENTERPRISE' 
            : plan.planCode.includes('pro') 
              ? 'PRO' 
              : 'STARTER',
          interval: plan.interval,
          trialDays: effectiveTrialDays,
          setupAmount: upfrontAmount,
          upfrontAmount,
          recurringAmount,
          planAmount: recurringAmount,
          totalCount: explicitTotalCount || (plan.interval === 'YEARLY' ? 10 : plan.interval === 'WEEKLY' ? 104 : 60),
          nextChargeAt: startAtEpoch ? new Date(startAtEpoch * 1000).toISOString() : undefined,
          customerEmail: customerEmail || metadata?.customerEmail || undefined,
          paymentSource: paymentSource === 'WALLET' && effectiveTrialDays === 0 ? 'WALLET' : 'RAZORPAY_RECURRING',
          razorpayPlanId,
          razorpaySubscriptionId: razorpaySub?.id || null,
          isSubscription: true,
        },
        expiresAt,
      },
      include: {
        app: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            isVerified: true,
          },
        },
      },
    });

    const checkoutBase = process.env.PROFILE_FRONTEND_URL || process.env.NEXT_PUBLIC_PROFILE_URL || '';

    return {
      success: true,
      sessionId: session.id,
      amount: session.amount,
      currency: session.currency,
      interval: plan.interval,
      planCode: plan.planCode,
      paymentSource,
      razorpaySubscriptionId: razorpaySub?.id || null,
      expiresAt: session.expiresAt,
      checkoutUrl: `${checkoutBase}/checkout/${session.id}`,
    };
  }

  /**
   * 4. Activate Subscription upon successful checkout capture
   */
  static async activateSubscriptionFromSession(
    sessionId: string,
    userId?: string | null,
    tx: any = prisma,
    overrides?: {
      customerEmail?: string | null;
      razorpayCustomerId?: string | null;
      razorpaySubscriptionId?: string | null;
      paymentId?: string | null;
    }
  ) {
    const client = tx || prisma;
    const session = await client.checkoutSession.findUnique({
      where: { id: sessionId },
      include: { app: true },
    });

    if (!session || session.mode !== 'subscription') {
      return null;
    }

    const subMetadata = (session.metadata as any) || {};
    const effectiveRzpSubId = overrides?.razorpaySubscriptionId || subMetadata.razorpaySubscriptionId || null;

    // Idempotency: return existing subscription if already activated for this session or Razorpay sub ID
    if (effectiveRzpSubId) {
      const existingByRzp = await client.recurringSubscription.findFirst({
        where: { razorpaySubscriptionId: effectiveRzpSubId },
      });
      if (existingByRzp) return existingByRzp;
    }
    const existingByPayment = await client.recurringSubscription.findFirst({
      where: {
        appId: session.appId,
        lastPaymentId: { in: [session.id, overrides?.paymentId].filter(Boolean) as string[] },
      },
    });
    if (existingByPayment) return existingByPayment;

    // Resolve or provision SubscriptionPlan when session was created directly via /checkout/sessions
    let plan = session.planId
      ? await client.subscriptionPlan.findUnique({ where: { id: session.planId } })
      : null;

    const recurringAmount =
      Number(subMetadata.recurringAmount || subMetadata.planAmount || plan?.amount || session.amount || 0);
    const trialDays = Math.max(0, Math.floor(Number(subMetadata.trialDays ?? plan?.trialDays ?? 0)));
    const normalizedInterval = (session.billingInterval || subMetadata.interval || plan?.interval || 'MONTHLY').toUpperCase();

    if (!plan) {
      const fallbackPlanCode = String(
        subMetadata.planCode || subMetadata.planId || `plan_${session.id.slice(0, 12)}`
      )
        .toLowerCase()
        .trim();
      plan = await client.subscriptionPlan.upsert({
        where: {
          appId_planCode: {
            appId: session.appId,
            planCode: fallbackPlanCode,
          },
        },
        update: {},
        create: {
          appId: session.appId,
          planCode: fallbackPlanCode,
          name: session.title || fallbackPlanCode,
          description: session.description || '',
          amount: Math.max(1, recurringAmount || session.amount || 1),
          currency: (session.currency || 'INR').toUpperCase(),
          interval: ['MONTHLY', 'YEARLY', 'WEEKLY'].includes(normalizedInterval) ? normalizedInterval : 'MONTHLY',
          trialDays,
          razorpayPlanId: subMetadata.razorpayPlanId || null,
          isActive: true,
        },
      });
    }

    // Resolve userId (fallback to email or lightweight guest subscriber if unauthenticated checkout)
    let resolvedUserId = userId || session.userId || subMetadata.userId || null;
    if (!resolvedUserId) {
      const emailCandidate = String(overrides?.customerEmail || subMetadata.customerEmail || '').trim().toLowerCase();
      if (emailCandidate && emailCandidate.includes('@')) {
        const existingUser = await client.user.findUnique({ where: { email: emailCandidate } });
        if (existingUser) {
          resolvedUserId = existingUser.id;
        } else {
          const safeSlug = emailCandidate.split('@')[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'sub';
          const createdUser = await client.user.create({
            data: {
              email: emailCandidate,
              name: subMetadata.customerName || emailCandidate.split('@')[0] || 'Subscriber',
              username: `pay_${safeSlug}_${Date.now().toString(36)}`,
            },
          });
          resolvedUserId = createdUser.id;
        }
      } else {
        const guestUsername = `autopay_${session.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14)}_${Date.now().toString(36)}`;
        const createdGuest = await client.user.create({
          data: {
            name: subMetadata.customerName || 'AutoPay Subscriber',
            username: guestUsername,
          },
        });
        resolvedUserId = createdGuest.id;
      }
    }

    const startDate = new Date();
    const nextBillingDate = new Date(startDate);
    if (trialDays > 0) {
      if (subMetadata.nextChargeAt) {
        const parsedNext = new Date(subMetadata.nextChargeAt);
        if (!isNaN(parsedNext.getTime()) && parsedNext.getTime() > startDate.getTime()) {
          nextBillingDate.setTime(parsedNext.getTime());
        } else {
          nextBillingDate.setDate(nextBillingDate.getDate() + trialDays);
        }
      } else {
        nextBillingDate.setDate(nextBillingDate.getDate() + trialDays);
      }
    } else if (plan.interval === 'YEARLY') {
      nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);
    } else if (plan.interval === 'WEEKLY') {
      nextBillingDate.setDate(nextBillingDate.getDate() + 7);
    } else {
      nextBillingDate.setMonth(nextBillingDate.getMonth() + 1);
    }

    const initialStatus = trialDays > 0 ? 'TRIALING' : 'ACTIVE';
    const paymentSource = effectiveRzpSubId
      ? 'RAZORPAY_RECURRING'
      : subMetadata.paymentSource || 'WALLET';
    const mergedSubMetadata = {
      ...subMetadata,
      trialDays,
      trialStart: trialDays > 0 ? startDate.toISOString() : undefined,
      trialEnd: trialDays > 0 ? nextBillingDate.toISOString() : undefined,
      recurringAmount: recurringAmount || plan.amount,
      setupAmount: subMetadata.setupAmount ?? session.amount,
      checkoutSessionId: session.id,
      paymentSource,
      razorpaySubscriptionId: effectiveRzpSubId,
    };

    let sub;
    try {
      sub = await client.recurringSubscription.create({
        data: {
          appId: session.appId,
          planId: plan.id,
          userId: resolvedUserId,
          status: initialStatus,
          billingCycle: plan.interval,
          amount: recurringAmount || plan.amount || session.amount,
          currency: (subMetadata.recurringCurrency || session.currency || plan.currency || 'INR').toUpperCase(),
          currentPeriodStart: startDate,
          currentPeriodEnd: nextBillingDate,
          nextBillingDate,
          lastPaymentId: overrides?.paymentId || session.id,
          paymentSource,
          razorpaySubscriptionId: effectiveRzpSubId,
          razorpayCustomerId: overrides?.razorpayCustomerId || null,
          metadata: mergedSubMetadata,
        },
      });
    } catch (createErr: any) {
      if (createErr.message?.includes('paymentSource') || createErr.message?.includes('razorpaySubscriptionId')) {
        sub = await client.recurringSubscription.create({
          data: {
            appId: session.appId,
            planId: plan.id,
            userId: resolvedUserId,
            status: initialStatus,
            billingCycle: plan.interval,
            amount: recurringAmount || plan.amount || session.amount,
            currency: (subMetadata.recurringCurrency || session.currency || plan.currency || 'INR').toUpperCase(),
            currentPeriodStart: startDate,
            currentPeriodEnd: nextBillingDate,
            nextBillingDate,
            lastPaymentId: overrides?.paymentId || session.id,
            metadata: mergedSubMetadata,
          },
        });
        try {
          await client.$executeRawUnsafe(
            `UPDATE "RecurringSubscription" SET "paymentSource" = $1, "razorpaySubscriptionId" = $2 WHERE "id" = $3`,
            paymentSource,
            effectiveRzpSubId,
            sub.id
          );
          sub.paymentSource = paymentSource;
          sub.razorpaySubscriptionId = effectiveRzpSubId;
        } catch (_) {}
      } else {
        throw createErr;
      }
    }

    // Dispatch webhook event asynchronously
    this.dispatchSubscriptionWebhook(session.appId, {
      event: 'subscription.activated',
      data: {
        subscriptionId: sub.id,
        sessionId: session.id,
        planCode: plan.planCode,
        planName: plan.name,
        amount: sub.amount,
        upfrontAmount: session.amount,
        trialDays,
        currency: sub.currency,
        billingCycle: sub.billingCycle,
        currentPeriodStart: sub.currentPeriodStart.toISOString(),
        currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
        nextBillingDate: sub.nextBillingDate.toISOString(),
        status: sub.status,
        paymentSource: sub.paymentSource,
        razorpaySubscriptionId: effectiveRzpSubId,
        userId: resolvedUserId,
        metadata: mergedSubMetadata,
        timestamp: new Date().toISOString(),
      },
    }).catch((err) => {
      console.warn('[SubscriptionService] Failed to dispatch subscription.activated webhook:', err.message);
    });

    return sub;
  }

  /**
   * 4.5 Get subscription details (for 180 Pay management bottom sheet / portal)
   */
  static async getSubscriptionDetails(subscriptionId: string, appId?: string, userId?: string) {
    const where: any = { id: subscriptionId };
    if (appId) where.appId = appId;
    if (userId) where.userId = userId;

    const sub = await (prisma as any).recurringSubscription.findFirst({
      where,
      include: {
        plan: true,
        app: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            clientId: true,
          },
        },
      },
    });

    if (!sub) {
      throw new Error('Subscription not found or unauthorized');
    }

    return {
      success: true,
      subscription: {
        id: sub.id,
        planCode: sub.plan.planCode,
        planName: sub.plan.name,
        description: sub.plan.description,
        amount: sub.plan.amount,
        currency: sub.plan.currency,
        interval: sub.plan.interval,
        intervalCount: sub.plan.intervalCount,
        status: sub.status,
        paymentSource: sub.paymentSource,
        razorpaySubscriptionId: sub.razorpaySubscriptionId,
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        nextBillingDate: sub.nextBillingDate,
        nextBillingAt: sub.nextBillingDate || sub.nextBillingAt,
        startedAt: sub.createdAt || sub.startedAt,
        createdAt: sub.createdAt,
        cancelledAt: sub.cancelledAt,
        cancelReason: sub.cancelReason,
        metadata: sub.metadata,
        app: sub.app,
      },
    };
  }

  /**
   * 5. Cancel an active subscription
   * Cancels in 180 Pay AND automatically triggers bank mandate cancellation in Razorpay
   */
  static async cancelSubscription(subscriptionId: string, appId?: string, reason = 'User requested cancellation', userId?: string) {
    const where: any = { id: subscriptionId };
    if (appId) where.appId = appId;
    if (userId) where.userId = userId;

    const sub = await (prisma as any).recurringSubscription.findFirst({
      where,
      include: { plan: true, app: true },
    });

    if (!sub) {
      throw new Error('Subscription not found');
    }

    // 1. Cancel in Razorpay if backed by Razorpay mandate (supporting BYOG credentials)
    if (sub.razorpaySubscriptionId) {
      try {
        const appCreds =
          sub.app?.customGatewayType === 'RAZORPAY' && sub.app?.customGatewayKeyId && sub.app?.customGatewaySecret
            ? { keyId: sub.app.customGatewayKeyId, keySecret: sub.app.customGatewaySecret }
            : null;
        await RazorpaySubscriptionService.cancelRazorpaySubscription(sub.razorpaySubscriptionId, true, appCreds);
        console.log(`[SubscriptionService] Revoked Razorpay mandate for subscription ${sub.razorpaySubscriptionId}`);
      } catch (rzpErr: any) {
        console.warn(`[SubscriptionService] Razorpay cancellation note: ${rzpErr.message}`);
      }
    }

    // 2. Mark local subscription cancelled
    const updated = await (prisma as any).recurringSubscription.update({
      where: { id: subscriptionId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason,
      },
    });

    // 3. Dispatch subscription.cancelled webhook to the developer application
    this.dispatchSubscriptionWebhook(sub.appId, {
      event: 'subscription.cancelled',
      data: {
        subscriptionId: sub.id,
        planCode: sub.plan.planCode,
        status: 'CANCELLED',
        cancelledAt: updated.cancelledAt,
        cancelReason: reason,
        metadata: sub.metadata,
      },
    }).catch(() => {});

    return {
      success: true,
      data: updated,
    };
  }

  /**
   * 6. Universal Webhook Dispatcher with HMAC-SHA256 signature
   */
  static async dispatchSubscriptionWebhook(appId: string, payload: any) {
    const endpoints = await (prisma as any).webhookEndpoint.findMany({
      where: { appId, isActive: true },
    });

    if (!endpoints.length) return;

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const payloadString = JSON.stringify(payload);

    for (const ep of endpoints) {
      try {
        const signPayload = `${timestamp}.${payloadString}`;
        const signature = crypto.createHmac('sha256', ep.secret).update(signPayload).digest('hex');

        await axios.post(ep.url, payload, {
          timeout: 7000,
          headers: {
            'Content-Type': 'application/json',
            'x-180-signature': `t=${timestamp},v1=${signature}`,
            'x-180-event': payload.event,
          },
        });
      } catch (err: any) {
        console.warn(`[Webhook Delivery Failed] ${ep.url}:`, err.message);
      }
    }
  }
}
