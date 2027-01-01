'use strict';

import crypto from 'crypto';
import axios from 'axios';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { SubscriptionService } from './subscription.service';
import { normalizeBillingSchedule } from './subscription-intervals';

export interface RazorpayCredentials {
  keyId?: string;
  keySecret?: string;
}

export interface RazorpayAddonItem {
  item: {
    name: string;
    amount: number; // smallest unit (paise/cents)
    currency?: string;
  };
}

export interface RazorpayPlanInput {
  planCode: string;
  name: string;
  description?: string;
  amount: number;
  currency?: string;
  interval?: string; // MONTHLY, YEARLY, WEEKLY
  intervalCount?: number;
  credentials?: RazorpayCredentials | null;
  strict?: boolean;
}

export interface RazorpaySubscriptionInput {
  razorpayPlanId: string;
  totalCount?: number;
  quantity?: number;
  customerNotify?: boolean;
  startAt?: number; // Unix epoch seconds for trial delay
  addons?: RazorpayAddonItem[]; // Upfront charge/mandate fee during trial
  notes?: Record<string, any>;
  credentials?: RazorpayCredentials | null;
}

export class RazorpaySubscriptionService {
  private static getCredentials(explicit?: RazorpayCredentials | null): { keyId: string; keySecret: string } | null {
    const keyId = (explicit?.keyId || process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (explicit?.keySecret || process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) return null;
    return { keyId, keySecret };
  }

  private static getAuthHeader(explicit?: RazorpayCredentials | null): string | null {
    const creds = this.getCredentials(explicit);
    if (!creds) return null;
    return Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  }

  private static isSimulatedCredentials(creds: { keyId: string; keySecret: string } | null): boolean {
    if (!creds) return true;
    const { keyId, keySecret } = creds;
    return (
      keyId.includes('simulated') ||
      keyId.includes('mock_') ||
      keySecret.includes('simulated') ||
      keySecret.includes('mock_') ||
      keySecret.includes('placeholder')
    );
  }

  /**
   * 1. Provisions or retrieves the recurring plan in Razorpay
   */
  static async syncPlanWithRazorpay(input: RazorpayPlanInput): Promise<string> {
    const {
      planCode,
      name,
      description,
      amount,
      currency = 'USD',
      interval = 'MONTHLY',
      intervalCount = 1,
      credentials,
      strict = false,
    } = input;
    const creds = this.getCredentials(credentials);
    const authHeader = creds ? Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64') : null;

    // Map interval + intervalCount to Razorpay format ('daily' | 'weekly' | 'monthly' | 'yearly')
    const schedule = normalizeBillingSchedule(interval, intervalCount);
    const period = schedule.razorpayPeriod;
    const normalizedCurrency = currency.toUpperCase();
    const amountInSmallestUnit = Math.max(100, Math.round(amount * 100)); // cents or paise

    if (!authHeader || process.env.NODE_ENV === 'test' || this.isSimulatedCredentials(creds)) {
      console.warn('[RazorpaySubscriptionService] Using simulated Razorpay plan ID.');
      return `plan_sim_${planCode}_${Date.now()}`;
    }

    try {
      const res = await axios.post(
        'https://api.razorpay.com/v1/plans',
        {
          period,
          interval: schedule.intervalCount,
          item: {
            name: `${name}`,
            amount: amountInSmallestUnit,
            currency: normalizedCurrency,
            description: description || `180 Pay plan ${planCode}`,
          },
          notes: {
            platform: '180_pay',
            planCode,
          },
        },
        {
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      return res.data.id;
    } catch (err: any) {
      const errMsg = err.response?.data?.error?.description || err.message;
      if (strict) {
        throw new Error(`Razorpay plan sync failed: ${errMsg}`);
      }
      console.warn(
        `[RazorpaySubscriptionService] Razorpay plan sync note (${errMsg}). Using fallback simulated plan.`
      );
      return `plan_fallback_${planCode}_${Date.now()}`;
    }
  }

  /**
   * 2. Creates a Razorpay Subscription for the customer (supports start_at trial delay & upfront addons)
   */
  static async createRazorpaySubscription(input: RazorpaySubscriptionInput): Promise<{
    id: string;
    shortUrl?: string;
    status: string;
    startAt?: number;
  }> {
    const {
      razorpayPlanId,
      totalCount = 60,
      quantity = 1,
      customerNotify = true,
      startAt,
      addons,
      notes = {},
      credentials,
    } = input;
    const creds = this.getCredentials(credentials);
    const authHeader = creds ? Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64') : null;

    if (!authHeader || process.env.NODE_ENV === 'test' || this.isSimulatedCredentials(creds)) {
      if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV !== 'production' || this.isSimulatedCredentials(creds)) {
        const mockId = `sub_sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        return {
          id: mockId,
          shortUrl: `https://rzp.io/i/sim_${mockId}`,
          status: 'created',
          startAt,
        };
      }
      throw new Error('Razorpay subscription credentials not configured on platform');
    }

    const payload: Record<string, any> = {
      plan_id: razorpayPlanId,
      total_count: totalCount,
      quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
      customer_notify: customerNotify ? 1 : 0,
      notes,
    };

    if (startAt && Number.isFinite(startAt) && startAt > Math.floor(Date.now() / 1000) + 60) {
      payload.start_at = Math.floor(startAt);
    }

    if (Array.isArray(addons) && addons.length > 0) {
      payload.addons = addons
        .filter((a) => a?.item && Number(a.item.amount) > 0)
        .map((a) => ({
          item: {
            name: a.item.name,
            amount: Math.round(Number(a.item.amount)),
            currency: (a.item.currency || 'INR').toUpperCase(),
          },
        }));
      if (payload.addons.length === 0) {
        delete payload.addons;
      }
    }

    try {
      const res = await axios.post('https://api.razorpay.com/v1/subscriptions', payload, {
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });

      return {
        id: res.data.id,
        shortUrl: res.data.short_url,
        status: res.data.status || 'created',
        startAt: res.data.start_at || startAt,
      };
    } catch (err: any) {
      const errMsg = err.response?.data?.error?.description || err.message || 'Razorpay subscription creation failed';
      console.error(`[RazorpaySubscriptionService] Subscription creation failed:`, errMsg);
      if (process.env.NODE_ENV === 'test') {
        const mockId = `sub_fallback_${Date.now()}`;
        return {
          id: mockId,
          shortUrl: `https://rzp.io/i/fallback_${mockId}`,
          status: 'created',
          startAt,
        };
      }
      throw new Error(`Razorpay subscription failed: ${errMsg}`);
    }
  }

  /**
   * 3. Cancels a Razorpay Subscription at the bank / card mandate level
   */
  static async cancelRazorpaySubscription(
    razorpaySubscriptionId: string,
    cancelImmediately = true,
    credentials?: RazorpayCredentials | null
  ): Promise<{ success: boolean; status: string }> {
    if (!razorpaySubscriptionId || razorpaySubscriptionId.startsWith('sub_sim_') || razorpaySubscriptionId.startsWith('sub_fallback_')) {
      return { success: true, status: 'cancelled' };
    }

    const authHeader = this.getAuthHeader(credentials);
    if (!authHeader) {
      return { success: true, status: 'cancelled' };
    }

    try {
      const res = await axios.post(
        `https://api.razorpay.com/v1/subscriptions/${razorpaySubscriptionId}/cancel`,
        {
          cancel_at_cycle_end: cancelImmediately ? 0 : 1,
        },
        {
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      return {
        success: true,
        status: res.data.status || 'cancelled',
      };
    } catch (err: any) {
      console.warn(
        `[RazorpaySubscriptionService] Razorpay cancellation note for ${razorpaySubscriptionId}: ${err.response?.data?.error?.description || err.message}`
      );
      return {
        success: false,
        status: 'error',
      };
    }
  }

  /**
   * 3b. Pauses or resumes a Razorpay AutoPay Subscription
   */
  static async pauseRazorpaySubscription(
    razorpaySubscriptionId: string,
    credentials?: RazorpayCredentials | null
  ): Promise<{ success: boolean; status: string }> {
    if (!razorpaySubscriptionId || razorpaySubscriptionId.startsWith('sub_sim_') || razorpaySubscriptionId.startsWith('sub_fallback_')) {
      return { success: true, status: 'paused' };
    }
    const authHeader = this.getAuthHeader(credentials);
    if (!authHeader) return { success: true, status: 'paused' };
    try {
      const res = await axios.post(
        `https://api.razorpay.com/v1/subscriptions/${razorpaySubscriptionId}/pause`,
        { pause_at: 'now' },
        { headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' }, timeout: 10000 }
      );
      return { success: true, status: res.data?.status || 'paused' };
    } catch (err: any) {
      console.warn(`[RazorpaySubscriptionService] Pause note for ${razorpaySubscriptionId}:`, err.response?.data?.error?.description || err.message);
      return { success: false, status: 'error' };
    }
  }

  static async resumeRazorpaySubscription(
    razorpaySubscriptionId: string,
    credentials?: RazorpayCredentials | null
  ): Promise<{ success: boolean; status: string }> {
    if (!razorpaySubscriptionId || razorpaySubscriptionId.startsWith('sub_sim_') || razorpaySubscriptionId.startsWith('sub_fallback_')) {
      return { success: true, status: 'active' };
    }
    const authHeader = this.getAuthHeader(credentials);
    if (!authHeader) return { success: true, status: 'active' };
    try {
      const res = await axios.post(
        `https://api.razorpay.com/v1/subscriptions/${razorpaySubscriptionId}/resume`,
        { resume_at: 'now' },
        { headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' }, timeout: 10000 }
      );
      return { success: true, status: res.data?.status || 'active' };
    } catch (err: any) {
      console.warn(`[RazorpaySubscriptionService] Resume note for ${razorpaySubscriptionId}:`, err.response?.data?.error?.description || err.message);
      return { success: false, status: 'error' };
    }
  }

  /**
   * 4. Verifies incoming Razorpay webhook signature
   */
  static verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
    if (!webhookSecret) return true; // Accept if no secret is set in dev
    try {
      const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
      return expected === signature;
    } catch {
      return false;
    }
  }

  /**
   * 5. Handles incoming Razorpay subscription webhooks (subscription.charged, subscription.cancelled, etc.)
   */
  static async handleRazorpaySubscriptionWebhook(eventPayload: any): Promise<{
    handled: boolean;
    event: string;
    subscriptionId?: string;
  }> {
    const event = eventPayload?.event;
    if (!event || !event.startsWith('subscription.')) {
      return { handled: false, event: event || 'unknown' };
    }

    const subEntity = eventPayload?.payload?.subscription?.entity;
    const paymentEntity = eventPayload?.payload?.payment?.entity;
    const rzpSubId = subEntity?.id || eventPayload?.payload?.payment?.entity?.subscription_id;

    if (!rzpSubId) {
      return { handled: false, event, subscriptionId: undefined };
    }

    // Locate the recurring subscription
    let sub = await (prisma as any).recurringSubscription.findFirst({
      where: { razorpaySubscriptionId: rzpSubId },
      include: {
        plan: true,
        app: true,
      },
    });

    // Fallback: if webhook arrives before frontend direct-verify, activate from CheckoutSession
    if (!sub && (event === 'subscription.authenticated' || event === 'subscription.activated' || event === 'subscription.charged')) {
      try {
        const noteSessionId = subEntity?.notes?.sessionId || subEntity?.notes?.session_id || paymentEntity?.notes?.sessionId;
        let checkoutSession = noteSessionId
          ? await (prisma as any).checkoutSession.findUnique({ where: { id: noteSessionId } })
          : null;

        if (!checkoutSession) {
          const candidateSessions = await (prisma as any).checkoutSession.findMany({
            where: { mode: 'subscription' },
            orderBy: { createdAt: 'desc' },
            take: 50,
          });
          checkoutSession = candidateSessions.find(
            (s: any) => (s.metadata as any)?.razorpaySubscriptionId === rzpSubId
          ) || null;
        }

        if (checkoutSession) {
          if (paymentEntity?.id && checkoutSession.status === 'PENDING') {
            const CheckoutService = require('../checkout/checkout.service').CheckoutService;
            await CheckoutService.captureFromVerifiedWebhook({
              sessionId: checkoutSession.id,
              orderId: paymentEntity.order_id || subEntity?.id || `sub_ord_${Date.now()}`,
              subscriptionId: rzpSubId,
              paymentId: paymentEntity.id,
            }).catch(() => {});
          } else {
            // For ₹0 free-trial mandates (`subscription.authenticated` with no upfront payment entity), mark session CAPTURED
            if (checkoutSession.status === 'PENDING' && Number(checkoutSession.amount || 0) === 0) {
              await (prisma as any).checkoutSession.update({
                where: { id: checkoutSession.id },
                data: {
                  status: 'CAPTURED',
                  completedAt: new Date(),
                  metadata: {
                    ...((checkoutSession.metadata as any) || {}),
                    razorpaySubscriptionId: rzpSubId,
                    paymentId: `sub_auth_${rzpSubId}`,
                    gateway: 'RAZORPAY',
                  },
                },
              }).catch(() => {});
            }

            await SubscriptionService.activateSubscriptionFromSession(
              checkoutSession.id,
              checkoutSession.userId || (checkoutSession.metadata as any)?.userId || null,
              prisma,
              {
                customerEmail: paymentEntity?.email || (checkoutSession.metadata as any)?.customerEmail,
                razorpayCustomerId: subEntity?.customer_id || null,
                razorpaySubscriptionId: rzpSubId,
              }
            ).catch(() => {});
          }

          sub = await (prisma as any).recurringSubscription.findFirst({
            where: { razorpaySubscriptionId: rzpSubId },
            include: { plan: true, app: true },
          });
        }
      } catch (lookupErr: any) {
        console.warn('[RazorpaySubscriptionService] Session fallback lookup warning:', lookupErr.message);
      }
    }

    if (!sub) {
      console.warn(`[RazorpaySubscriptionService] No matching subscription found for Razorpay ID ${rzpSubId}`);
      return { handled: true, event, subscriptionId: rzpSubId };
    }

    if (event === 'subscription.authenticated') {
      const chargeAt = subEntity?.charge_at ? new Date(subEntity.charge_at * 1000) : sub.nextBillingDate;
      const isTrial = Boolean(chargeAt && chargeAt.getTime() > Date.now() + 60 * 1000 && (sub.status === 'TRIALING' || Number((sub.metadata as any)?.trialDays || 0) > 0));
      const nextStatus = sub.status === 'ACTIVE' ? 'ACTIVE' : isTrial ? 'TRIALING' : 'ACTIVE';

      await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: nextStatus,
          razorpayCustomerId: subEntity?.customer_id || sub.razorpayCustomerId,
          nextBillingDate: chargeAt || sub.nextBillingDate,
        },
      });

      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: 'subscription.authenticated',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan.planCode,
          status: nextStatus,
          razorpaySubscriptionId: rzpSubId,
          nextBillingDate: (chargeAt || sub.nextBillingDate)?.toISOString?.() || null,
          userId: sub.userId,
          metadata: sub.metadata,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});

      return { handled: true, event, subscriptionId: sub.id };
    }

    if (event === 'subscription.charged') {
      const currentPeriodStart = subEntity?.current_start ? new Date(subEntity.current_start * 1000) : new Date();
      const currentPeriodEnd = subEntity?.current_end ? new Date(subEntity.current_end * 1000) : new Date(Date.now() + 30 * 24 * 3600 * 1000);
      const nextBillingDate = subEntity?.charge_at ? new Date(subEntity.charge_at * 1000) : currentPeriodEnd;
      const chargedAmount = paymentEntity?.amount ? Math.round(Number(paymentEntity.amount)) / 100 : sub.amount;

      // Credit developer revenue wallet (idempotent by paymentEntity.id)
      try {
        let alreadyCredited = false;
        if (paymentEntity?.id) {
          const existingEntry = await (prisma as any).ledgerEntry.findFirst({
            where: {
              OR: [
                { referenceId: paymentEntity.id },
                { metadata: { path: ['razorpayPaymentId'], equals: paymentEntity.id } },
              ],
            },
          });
          alreadyCredited = Boolean(existingEntry);
        }

        if (!alreadyCredited && chargedAmount > 0) {
          let devWallet = await (prisma as any).wallet.findUnique({
            where: { developerAppId: sub.appId },
          });

          if (!devWallet) {
            devWallet = await (prisma as any).wallet.create({
              data: {
                developerAppId: sub.appId,
                balance: 0,
                currency: sub.currency,
              },
            });
          }

          const updatedDevWallet = await (prisma as any).wallet.update({
            where: { id: devWallet.id },
            data: { balance: { increment: chargedAmount } },
          });

          await (prisma as any).ledgerEntry.create({
            data: {
              walletId: devWallet.id,
              amount: chargedAmount,
              balanceAfter: updatedDevWallet.balance,
              type: 'CHECKOUT_RECEIVE',
              referenceId: paymentEntity?.id || sub.id,
              description: `Subscription revenue (Razorpay AutoPay): ${sub.plan?.name || sub.id}`,
              metadata: {
                subscriptionId: sub.id,
                planId: sub.planId,
                payerUserId: sub.userId,
                razorpayPaymentId: paymentEntity?.id || null,
                razorpaySubscriptionId: rzpSubId,
              },
            },
          });
        }
      } catch (walletErr: any) {
        console.warn('[RazorpaySubscriptionService] Developer wallet ledger credit note:', walletErr.message);
      }

      const wasTrialAddonOnly =
        sub.status === 'TRIALING' &&
        sub.amount > 0 &&
        chargedAmount < sub.amount * 0.5 &&
        subEntity?.charge_at &&
        subEntity.charge_at * 1000 > Date.now() + 60 * 1000;

      // Update recurring subscription
      await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: wasTrialAddonOnly ? 'TRIALING' : 'ACTIVE',
          razorpayCustomerId: subEntity?.customer_id || sub.razorpayCustomerId,
          currentPeriodStart,
          currentPeriodEnd: wasTrialAddonOnly ? sub.currentPeriodEnd : currentPeriodEnd,
          nextBillingDate,
          failedAttempts: 0,
          lastPaymentId: paymentEntity?.id || sub.lastPaymentId,
        },
      });

      // Dispatch webhook to client application
      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: wasTrialAddonOnly ? 'subscription.trial_verified' : 'subscription.renewed',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan.planCode,
          amount: chargedAmount,
          recurringAmount: sub.amount,
          currency: sub.currency,
          currentPeriodStart: currentPeriodStart.toISOString(),
          currentPeriodEnd: currentPeriodEnd.toISOString(),
          nextBillingDate: nextBillingDate.toISOString(),
          status: 'ACTIVE',
          paymentSource: 'RAZORPAY_RECURRING',
          userId: sub.userId,
          metadata: sub.metadata,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});

      return { handled: true, event, subscriptionId: sub.id };
    }

    if (event === 'subscription.cancelled') {
      const updated = await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: 'Cancelled via Razorpay auto-debit mandate',
        },
      });

      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: 'subscription.cancelled',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan.planCode,
          status: 'CANCELLED',
          cancelledAt: updated.cancelledAt,
          cancelReason: 'Cancelled via Razorpay auto-debit mandate',
          metadata: sub.metadata,
        },
      }).catch(() => {});

      return { handled: true, event, subscriptionId: sub.id };
    }

    if (event === 'subscription.halted' || event === 'subscription.pending') {
      await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'PAST_DUE',
          failedAttempts: (sub.failedAttempts || 0) + 1,
        },
      });

      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: 'subscription.payment_failed',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan.planCode,
          failedAttempts: (sub.failedAttempts || 0) + 1,
          status: 'PAST_DUE',
          error: 'Razorpay subscription recurring charge failed',
          metadata: sub.metadata,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});

      return { handled: true, event, subscriptionId: sub.id };
    }

    if (event === 'subscription.activated' || event === 'subscription.resumed') {
      await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'ACTIVE',
        },
      });

      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: 'subscription.activated',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan.planCode,
          status: 'ACTIVE',
          metadata: sub.metadata,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});

      return { handled: true, event, subscriptionId: sub.id };
    }

    return { handled: true, event, subscriptionId: sub.id };
  }
}
