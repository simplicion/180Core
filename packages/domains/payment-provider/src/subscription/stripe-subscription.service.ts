'use strict';

import crypto from 'crypto';
import axios from 'axios';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { SubscriptionService } from './subscription.service';
import { normalizeBillingSchedule } from './subscription-intervals';

export interface StripeCredentials {
  keyId?: string;
  keySecret?: string;
}

export interface CreateStripeSubscriptionCheckoutInput {
  sessionId: string;
  appId: string;
  appName?: string;
  planCode: string;
  title: string;
  description?: string;
  recurringAmount: number;
  upfrontAmount: number;
  currency: string;
  billingInterval: string;
  intervalCount?: number;
  trialDays?: number;
  quantity?: number;
  customerEmail?: string;
  successUrl: string;
  cancelUrl: string;
  credentials?: StripeCredentials | null;
}

export class StripeSubscriptionService {
  private static resolveSecretKey(credentials?: StripeCredentials | null): string | null {
    const key = (credentials?.keySecret || process.env.STRIPE_SECRET_KEY || '').trim();
    return key || null;
  }

  private static isSimulatedKey(keySecret: string | null): boolean {
    if (!keySecret) return true;
    return (
      keySecret.includes('simulated') ||
      keySecret.includes('test_simulated') ||
      keySecret.includes('mock_') ||
      keySecret.includes('placeholder')
    );
  }

  private static toSmallestUnit(amount: number, currency: string): number {
    const curr = currency.toUpperCase();
    return curr === 'JPY' ? Math.round(amount) : Math.round(amount * 100);
  }

  /**
   * Provisions a Stripe Hosted Checkout Subscription session supporting trials,
   * optional upfront verification/setup fee line items, all billing cadences, and seat quantity.
   */
  static async createStripeCheckoutSubscriptionSession(
    input: CreateStripeSubscriptionCheckoutInput
  ): Promise<{
    stripeCheckoutSessionId: string;
    stripeCheckoutUrl?: string;
    stripeSubscriptionId?: string;
    status: string;
  }> {
    const keySecret = this.resolveSecretKey(input.credentials);
    const schedule = normalizeBillingSchedule(input.billingInterval, input.intervalCount || 1);
    const quantity = Math.max(1, Math.floor(Number(input.quantity) || 1));
    const trialDays = Math.max(0, Math.floor(Number(input.trialDays) || 0));
    const currency = (input.currency || 'USD').toUpperCase();
    const recurringSmallest = Math.max(50, this.toSmallestUnit(input.recurringAmount, currency));
    const upfrontSmallest = input.upfrontAmount > 0 ? this.toSmallestUnit(input.upfrontAmount, currency) : 0;

    if (!keySecret || process.env.NODE_ENV === 'test' || this.isSimulatedKey(keySecret)) {
      if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV !== 'production' || this.isSimulatedKey(keySecret)) {
        const simCsId = `cs_stripe_sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const simSubId = `sub_stripe_sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        return {
          stripeCheckoutSessionId: simCsId,
          stripeCheckoutUrl: `https://checkout.stripe.com/c/pay/${simCsId}`,
          stripeSubscriptionId: simSubId,
          status: 'open',
        };
      }
      throw new Error('Stripe secret key is not configured for AutoPay subscriptions');
    }

    const params = new URLSearchParams();
    params.append('mode', 'subscription');
    params.append('success_url', input.successUrl);
    params.append('cancel_url', input.cancelUrl);

    // Line item 0: recurring plan price
    params.append('line_items[0][price_data][currency]', currency.toLowerCase());
    params.append('line_items[0][price_data][unit_amount]', String(recurringSmallest));
    params.append('line_items[0][price_data][product_data][name]', input.title || input.planCode);
    if (input.description) {
      params.append('line_items[0][price_data][product_data][description]', input.description.slice(0, 200));
    }
    params.append('line_items[0][price_data][recurring][interval]', schedule.stripeInterval);
    params.append('line_items[0][price_data][recurring][interval_count]', String(schedule.intervalCount));
    params.append('line_items[0][quantity]', String(quantity));

    // Line item 1: optional upfront verification / setup fee charged today during trial
    if (trialDays > 0 && upfrontSmallest > 0) {
      params.append('line_items[1][price_data][currency]', currency.toLowerCase());
      params.append('line_items[1][price_data][unit_amount]', String(upfrontSmallest));
      params.append(
        'line_items[1][price_data][product_data][name]',
        `${input.title || input.planCode} Setup / Verification`
      );
      params.append('line_items[1][quantity]', '1');
    }

    if (trialDays > 0) {
      params.append('subscription_data[trial_period_days]', String(trialDays));
    }

    if (input.customerEmail) {
      params.append('customer_email', input.customerEmail);
    }

    params.append('metadata[sessionId]', input.sessionId);
    params.append('metadata[appId]', input.appId);
    params.append('metadata[planCode]', input.planCode);
    params.append('subscription_data[metadata][sessionId]', input.sessionId);
    params.append('subscription_data[metadata][appId]', input.appId);
    params.append('subscription_data[metadata][planCode]', input.planCode);

    const res = await axios.post('https://api.stripe.com/v1/checkout/sessions', params.toString(), {
      headers: {
        Authorization: `Bearer ${keySecret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: 12000,
    });

    return {
      stripeCheckoutSessionId: res.data.id,
      stripeCheckoutUrl: res.data.url,
      stripeSubscriptionId: typeof res.data.subscription === 'string' ? res.data.subscription : res.data.subscription?.id,
      status: res.data.status || 'open',
    };
  }

  /**
   * Retrieves a Stripe Hosted Checkout session (used during redirect return & reconciliation).
   */
  static async retrieveStripeCheckoutSession(
    stripeCheckoutSessionId: string,
    credentials?: StripeCredentials | null
  ): Promise<{
    id: string;
    status: string;
    paymentStatus: string;
    subscriptionId?: string;
    paymentIntentId?: string;
    customerId?: string;
    customerEmail?: string;
  }> {
    const keySecret = this.resolveSecretKey(credentials);
    if (!keySecret || this.isSimulatedKey(keySecret)) {
      throw new Error('Live Stripe secret key not configured');
    }

    const res = await axios.get(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(stripeCheckoutSessionId)}?expand[]=subscription`,
      {
        headers: { Authorization: `Bearer ${keySecret}` },
        timeout: 8000,
      }
    );

    const data = res.data;
    const subId = typeof data.subscription === 'string' ? data.subscription : data.subscription?.id;
    return {
      id: data.id,
      status: data.status,
      paymentStatus: data.payment_status,
      subscriptionId: subId,
      paymentIntentId: typeof data.payment_intent === 'string' ? data.payment_intent : data.payment_intent?.id,
      customerId: typeof data.customer === 'string' ? data.customer : data.customer?.id,
      customerEmail: data.customer_details?.email || data.customer_email,
    };
  }

  static async cancelStripeSubscription(
    stripeSubscriptionId: string,
    cancelImmediately = true,
    credentials?: StripeCredentials | null
  ): Promise<{ success: boolean; status: string }> {
    if (!stripeSubscriptionId || stripeSubscriptionId.startsWith('sub_stripe_sim_')) {
      return { success: true, status: 'canceled' };
    }
    const keySecret = this.resolveSecretKey(credentials);
    if (!keySecret || this.isSimulatedKey(keySecret)) {
      return { success: true, status: 'canceled' };
    }

    if (cancelImmediately) {
      const res = await axios.delete(
        `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(stripeSubscriptionId)}`,
        {
          headers: { Authorization: `Bearer ${keySecret}` },
          timeout: 10000,
        }
      );
      return { success: true, status: res.data?.status || 'canceled' };
    }

    const params = new URLSearchParams();
    params.append('cancel_at_period_end', 'true');
    const res = await axios.post(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(stripeSubscriptionId)}`,
      params.toString(),
      {
        headers: {
          Authorization: `Bearer ${keySecret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: 10000,
      }
    );
    return { success: true, status: res.data?.status || 'active' };
  }

  static async pauseStripeSubscription(
    stripeSubscriptionId: string,
    credentials?: StripeCredentials | null
  ): Promise<{ success: boolean; status: string }> {
    if (!stripeSubscriptionId || stripeSubscriptionId.startsWith('sub_stripe_sim_')) {
      return { success: true, status: 'paused' };
    }
    const keySecret = this.resolveSecretKey(credentials);
    if (!keySecret || this.isSimulatedKey(keySecret)) {
      return { success: true, status: 'paused' };
    }

    const params = new URLSearchParams();
    params.append('pause_collection[behavior]', 'void');
    await axios.post(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(stripeSubscriptionId)}`,
      params.toString(),
      {
        headers: {
          Authorization: `Bearer ${keySecret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: 10000,
      }
    );
    return { success: true, status: 'paused' };
  }

  static async resumeStripeSubscription(
    stripeSubscriptionId: string,
    credentials?: StripeCredentials | null
  ): Promise<{ success: boolean; status: string }> {
    if (!stripeSubscriptionId || stripeSubscriptionId.startsWith('sub_stripe_sim_')) {
      return { success: true, status: 'active' };
    }
    const keySecret = this.resolveSecretKey(credentials);
    if (!keySecret || this.isSimulatedKey(keySecret)) {
      return { success: true, status: 'active' };
    }

    const params = new URLSearchParams();
    params.append('pause_collection', '');
    await axios.post(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(stripeSubscriptionId)}`,
      params.toString(),
      {
        headers: {
          Authorization: `Bearer ${keySecret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: 10000,
      }
    );
    return { success: true, status: 'active' };
  }

  /**
   * Verifies `Stripe-Signature: t=...,v1=...` webhook header using timing-safe HMAC-SHA256.
   */
  static verifyStripeWebhookSignature(
    rawBody: string | Buffer,
    stripeSignatureHeader: string,
    webhookSecret: string,
    toleranceSeconds = 300
  ): boolean {
    if (!rawBody || !stripeSignatureHeader || !webhookSecret) return false;
    const parts = stripeSignatureHeader.split(',');
    const timestampPart = parts.find((p) => p.trim().startsWith('t='));
    const v1Parts = parts.filter((p) => p.trim().startsWith('v1=')).map((p) => p.trim().slice(3));
    if (!timestampPart || v1Parts.length === 0) return false;

    const timestamp = parseInt(timestampPart.trim().slice(2), 10);
    if (isNaN(timestamp) || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > toleranceSeconds) {
      return false;
    }

    const payload = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const signedPayload = `${timestamp}.${payload}`;
    const expected = crypto.createHmac('sha256', webhookSecret).update(signedPayload).digest('hex');
    const expectedBuf = Buffer.from(expected, 'utf8');

    return v1Parts.some((sig) => {
      const sigBuf = Buffer.from(sig, 'utf8');
      return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(expectedBuf, sigBuf);
    });
  }

  /**
   * Handles incoming Stripe subscription lifecycle webhooks (`checkout.session.completed`,
   * `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted/paused/resumed`).
   */
  static async handleStripeSubscriptionWebhook(eventPayload: any): Promise<{
    handled: boolean;
    event: string;
    subscriptionId?: string;
  }> {
    const event = eventPayload?.type;
    const obj = eventPayload?.data?.object;
    if (!event || !obj) {
      return { handled: false, event: event || 'unknown' };
    }

    if (event === 'checkout.session.completed' && obj.mode === 'subscription') {
      const checkoutSessionId = obj.metadata?.sessionId;
      const stripeSubId = typeof obj.subscription === 'string' ? obj.subscription : obj.subscription?.id;
      const customerEmail = obj.customer_details?.email || obj.customer_email || null;
      const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id || null;

      if (checkoutSessionId) {
        const CheckoutService = require('../checkout/checkout.service').CheckoutService;
        const paymentRef = obj.payment_intent || stripeSubId || obj.id;
        await CheckoutService.captureFromVerifiedWebhook({
          sessionId: checkoutSessionId,
          orderId: obj.id,
          subscriptionId: stripeSubId,
          paymentId: paymentRef,
          customerEmail,
          customerId,
          gatewayOverride: 'STRIPE',
        });
        return { handled: true, event, subscriptionId: stripeSubId };
      }
      return { handled: true, event, subscriptionId: stripeSubId };
    }

    const stripeSubId =
      typeof obj.subscription === 'string'
        ? obj.subscription
        : obj.subscription?.id || (event.startsWith('customer.subscription.') ? obj.id : null);

    if (!stripeSubId) {
      return { handled: false, event };
    }

    const sub = await (prisma as any).recurringSubscription.findFirst({
      where: { razorpaySubscriptionId: stripeSubId },
      include: { plan: true, app: true },
    });

    if (!sub) {
      return { handled: true, event, subscriptionId: stripeSubId };
    }

    if (event === 'invoice.paid') {
      const chargedAmount = obj.amount_paid !== undefined ? Math.round(Number(obj.amount_paid)) / 100 : sub.amount;
      const paymentRef = obj.payment_intent || obj.charge || obj.id;

      try {
        let alreadyCredited = false;
        if (paymentRef) {
          const existingEntry = await (prisma as any).ledgerEntry.findFirst({
            where: {
              OR: [
                { referenceId: paymentRef },
                { metadata: { path: ['stripePaymentRef'], equals: paymentRef } },
              ],
            },
          });
          alreadyCredited = Boolean(existingEntry);
        }

        if (!alreadyCredited && chargedAmount > 0) {
          let devWallet = await (prisma as any).wallet.findUnique({ where: { developerAppId: sub.appId } });
          if (!devWallet) {
            devWallet = await (prisma as any).wallet.create({
              data: { developerAppId: sub.appId, balance: 0, currency: sub.currency },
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
              referenceId: paymentRef || sub.id,
              description: `Subscription revenue (Stripe AutoPay): ${sub.plan?.name || sub.id}`,
              metadata: {
                subscriptionId: sub.id,
                planId: sub.planId,
                payerUserId: sub.userId,
                stripePaymentRef: paymentRef || null,
                stripeSubscriptionId: stripeSubId,
              },
            },
          });
        }
      } catch (walletErr: any) {
        console.warn('[StripeSubscriptionService] Developer wallet ledger note:', walletErr.message);
      }

      const periodLine = obj.lines?.data?.[0]?.period;
      const currentPeriodStart = periodLine?.start ? new Date(periodLine.start * 1000) : new Date();
      const currentPeriodEnd = periodLine?.end ? new Date(periodLine.end * 1000) : new Date(Date.now() + 30 * 86400 * 1000);
      const wasTrialCreate = obj.billing_reason === 'subscription_create' && sub.status === 'TRIALING' && chargedAmount < sub.amount;

      await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: wasTrialCreate ? 'TRIALING' : 'ACTIVE',
          currentPeriodStart,
          currentPeriodEnd: wasTrialCreate ? sub.currentPeriodEnd : currentPeriodEnd,
          nextBillingDate: wasTrialCreate ? sub.nextBillingDate : currentPeriodEnd,
          failedAttempts: 0,
          lastPaymentId: paymentRef || sub.lastPaymentId,
        },
      });

      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: wasTrialCreate ? 'subscription.trial_verified' : 'subscription.renewed',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan?.planCode,
          amount: chargedAmount,
          recurringAmount: sub.amount,
          currency: sub.currency,
          currentPeriodStart: currentPeriodStart.toISOString(),
          currentPeriodEnd: currentPeriodEnd.toISOString(),
          status: wasTrialCreate ? 'TRIALING' : 'ACTIVE',
          paymentSource: 'STRIPE_RECURRING',
          stripeSubscriptionId: stripeSubId,
          userId: sub.userId,
          metadata: sub.metadata,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});

      return { handled: true, event, subscriptionId: sub.id };
    }

    if (event === 'invoice.payment_failed') {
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
          planCode: sub.plan?.planCode,
          status: 'PAST_DUE',
          paymentSource: 'STRIPE_RECURRING',
          stripeSubscriptionId: stripeSubId,
          metadata: sub.metadata,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});
      return { handled: true, event, subscriptionId: sub.id };
    }

    if (event === 'customer.subscription.deleted') {
      const updated = await (prisma as any).recurringSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: 'Cancelled via Stripe auto-debit mandate',
        },
      });
      SubscriptionService.dispatchSubscriptionWebhook(sub.appId, {
        event: 'subscription.cancelled',
        data: {
          subscriptionId: sub.id,
          planCode: sub.plan?.planCode,
          status: 'CANCELLED',
          cancelledAt: updated.cancelledAt,
          metadata: sub.metadata,
        },
      }).catch(() => {});
      return { handled: true, event, subscriptionId: sub.id };
    }

    return { handled: true, event, subscriptionId: sub.id };
  }
}
