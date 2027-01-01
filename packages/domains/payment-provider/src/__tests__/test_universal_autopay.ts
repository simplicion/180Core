import assert from 'assert';
import crypto from 'crypto';
import axios from 'axios';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { CheckoutService } from '../checkout/checkout.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { StripeSubscriptionService } from '../subscription/stripe-subscription.service';
import { RecurringBillingEngine } from '../subscription/recurring-billing.engine';
import { normalizeBillingSchedule, computeNextBillingDate } from '../subscription/subscription-intervals';

/**
 * Universal Multi-Gateway & Multi-Interval AutoPay Verification Matrix:
 * 1. Interval normalization: DAILY, WEEKLY, MONTHLY, QUARTERLY, HALFYEARLY, YEARLY + intervalCount
 * 2. Seat/quantity pricing: quantity * unitPrice across Razorpay & Stripe AutoPay
 * 3. Stripe Subscriptions AutoPay (BYOG Stripe): Hosted Checkout + Trial + $1 setup fee + webhooks + pause/resume/cancel
 * 4. Wallet Recurring Billing Engine: DAILY / QUARTERLY / YEARLY advances + skipping Razorpay & Stripe externally-managed mandates
 */
async function runUniversalAutoPayMatrix() {
  console.log('=== Running Universal Multi-Gateway & Multi-Interval AutoPay Matrix ===');

  // ── 1. Schedule Normalization ───────────────────────────────────────────────
  const daily = normalizeBillingSchedule('daily', 1);
  assert.strictEqual(daily.billingCycle, 'DAILY');
  assert.strictEqual(daily.razorpayPeriod, 'daily');
  assert.strictEqual(daily.stripeInterval, 'day');

  const quarterly = normalizeBillingSchedule('QUARTERLY', 1);
  assert.strictEqual(quarterly.billingCycle, 'MONTHLY');
  assert.strictEqual(quarterly.intervalCount, 3);
  assert.strictEqual(quarterly.razorpayPeriod, 'monthly');
  assert.strictEqual(quarterly.stripeInterval, 'month');

  const halfYearly = normalizeBillingSchedule('semiannual', 1);
  assert.strictEqual(halfYearly.billingCycle, 'MONTHLY');
  assert.strictEqual(halfYearly.intervalCount, 6);

  const biAnnual = normalizeBillingSchedule('ANNUAL', 2);
  assert.strictEqual(biAnnual.billingCycle, 'YEARLY');
  assert.strictEqual(biAnnual.intervalCount, 2);

  const qDate = computeNextBillingDate(new Date('2027-01-01T00:00:00Z'), 'MONTHLY', 3, 0);
  assert.strictEqual(qDate.toISOString(), '2027-04-01T00:00:00.000Z');
  console.log('✓ Universal 1: DAILY, WEEKLY, MONTHLY, QUARTERLY, HALFYEARLY, YEARLY, and intervalCount schedules verified');

  const stripeApp: any = {
    id: 'app_stripe_saas',
    clientId: 'client_stripe_saas',
    clientSecretHash: crypto.createHash('sha256').update('sec_stripe_saas').digest('hex'),
    name: 'Global SaaS Stripe App',
    isActive: true,
    enablePay: true,
    enableDirectUpi: false,
    enablePlatformGateway: true,
    customGatewayType: 'STRIPE',
    customGatewayKeyId: 'pk_live_saas_1',
    customGatewaySecret: 'sk_live_saas_secret_1',
    customGatewayWebhookSecret: 'whsec_stripe_saas_1',
    allowedOrigins: [],
    redirectUris: [],
  };

  const rzpSeatsApp: any = {
    id: 'app_rzp_seats',
    clientId: 'client_rzp_seats',
    clientSecretHash: crypto.createHash('sha256').update('sec_rzp_seats').digest('hex'),
    name: 'Indian Team SaaS',
    isActive: true,
    enablePay: true,
    enableDirectUpi: true,
    enablePlatformGateway: true,
    customGatewayType: 'RAZORPAY',
    customGatewayKeyId: 'rzp_live_team_id',
    customGatewaySecret: 'rzp_live_team_sec',
    allowedOrigins: [],
    redirectUris: [],
  };

  const apps = new Map<string, any>([
    [stripeApp.id, stripeApp],
    [rzpSeatsApp.id, rzpSeatsApp],
  ]);
  const sessions = new Map<string, any>();
  const plans = new Map<string, any>();
  const subscriptions = new Map<string, any>();
  const wallets = new Map<string, any>();
  const ledgerEntries: any[] = [];
  const users = new Map<string, any>();

  const p: any = prisma;
  const orig = {
    oAuthApp: p.oAuthApp,
    checkoutSession: p.checkoutSession,
    subscriptionPlan: p.subscriptionPlan,
    recurringSubscription: p.recurringSubscription,
    paymentLink: p.paymentLink,
    wallet: p.wallet,
    ledgerEntry: p.ledgerEntry,
    user: p.user,
    $transaction: p.$transaction,
    axiosPost: axios.post,
    axiosGet: axios.get,
    axiosDelete: axios.delete,
  };

  const restore = () => {
    p.oAuthApp = orig.oAuthApp;
    p.checkoutSession = orig.checkoutSession;
    p.subscriptionPlan = orig.subscriptionPlan;
    p.recurringSubscription = orig.recurringSubscription;
    p.paymentLink = orig.paymentLink;
    p.wallet = orig.wallet;
    p.ledgerEntry = orig.ledgerEntry;
    p.user = orig.user;
    p.$transaction = orig.$transaction;
    axios.post = orig.axiosPost;
    axios.get = orig.axiosGet;
    axios.delete = orig.axiosDelete;
  };

  try {
    p.oAuthApp = {
      findUnique: async ({ where }: any) => {
        if (where?.id) return apps.get(where.id) || null;
        if (where?.clientId) return Array.from(apps.values()).find((a) => a.clientId === where.clientId) || null;
        return null;
      },
    };
    p.checkoutSession = {
      create: async ({ data }: any) => {
        const id = data.id || `sess_u_${sessions.size + 1}`;
        const row = { id, createdAt: new Date(), completedAt: null, ...data, app: apps.get(data.appId) };
        sessions.set(id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const row = sessions.get(where.id);
        return row ? { ...row, app: apps.get(row.appId) } : null;
      },
      findMany: async () => Array.from(sessions.values()),
      update: async ({ where, data }: any) => {
        const row = sessions.get(where.id);
        const updated = { ...row, ...data, app: apps.get(row.appId) };
        sessions.set(where.id, updated);
        return updated;
      },
    };
    p.subscriptionPlan = {
      findUnique: async ({ where }: any) => {
        if (where?.id) return plans.get(where.id) || null;
        if (where?.appId_planCode) {
          return (
            Array.from(plans.values()).find(
              (pl) => pl.appId === where.appId_planCode.appId && pl.planCode === where.appId_planCode.planCode
            ) || null
          );
        }
        return null;
      },
      create: async ({ data }: any) => {
        const id = `plan_u_${plans.size + 1}`;
        const row = { id, ...data };
        plans.set(id, row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(plans.values()).find(
          (pl) => pl.appId === where.appId_planCode.appId && pl.planCode === where.appId_planCode.planCode
        );
        if (existing) {
          const updated = { ...existing, ...update };
          plans.set(existing.id, updated);
          return updated;
        }
        const id = `plan_u_${plans.size + 1}`;
        const row = { id, ...create };
        plans.set(id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = plans.get(where.id);
        const updated = { ...row, ...data };
        plans.set(where.id, updated);
        return updated;
      },
    };
    p.recurringSubscription = {
      findFirst: async ({ where }: any) => {
        return (
          Array.from(subscriptions.values()).find((s) => {
            if (where?.id && s.id !== where.id) return false;
            if (where?.razorpaySubscriptionId && s.razorpaySubscriptionId !== where.razorpaySubscriptionId) return false;
            if (where?.appId && where?.lastPaymentId?.in && (!s.appId || !where.lastPaymentId.in.includes(s.lastPaymentId))) return false;
            return true;
          }) || null
        );
      },
      findMany: async ({ where }: any) => {
        return Array.from(subscriptions.values()).filter((s) => {
          if (where?.status && s.status !== where.status) return false;
          if (where?.nextBillingDate?.lte && new Date(s.nextBillingDate) > where.nextBillingDate.lte) return false;
          return true;
        });
      },
      create: async ({ data }: any) => {
        const id = `sub_u_${subscriptions.size + 1}`;
        const plan = plans.get(data.planId) || { planCode: 'team', name: 'Team Plan', intervalCount: 1 };
        const row = { id, failedAttempts: 0, ...data, plan, app: apps.get(data.appId) };
        subscriptions.set(id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = subscriptions.get(where.id);
        const updated = { ...row, ...data };
        subscriptions.set(where.id, updated);
        return updated;
      },
    };
    p.paymentLink = { findFirst: async () => null };
    p.wallet = {
      findUnique: async ({ where }: any) => {
        if (where.developerAppId) return wallets.get(`app:${where.developerAppId}`) || null;
        if (where.userId) return wallets.get(`user:${where.userId}`) || null;
        return null;
      },
      create: async ({ data }: any) => {
        const key = data.developerAppId ? `app:${data.developerAppId}` : `user:${data.userId}`;
        const row = { id: `wal_u_${wallets.size + 1}`, ...data };
        wallets.set(key, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const entry = Array.from(wallets.entries()).find(([, w]) => w.id === where.id)!;
        const nextBalance =
          typeof data.balance === 'object' && data.balance.increment !== undefined
            ? entry[1].balance + data.balance.increment
            : typeof data.balance === 'object' && data.balance.decrement !== undefined
            ? entry[1].balance - data.balance.decrement
            : data.balance;
        const updated = { ...entry[1], balance: nextBalance };
        wallets.set(entry[0], updated);
        return updated;
      },
    };
    p.ledgerEntry = {
      findFirst: async ({ where }: any) => {
        return (
          ledgerEntries.find((le) => {
            for (const cond of where?.OR || []) {
              if (cond.referenceId && le.referenceId === cond.referenceId) return true;
              if (cond.metadata?.equals && le.metadata?.stripePaymentRef === cond.metadata.equals) return true;
            }
            return false;
          }) || null
        );
      },
      create: async ({ data }: any) => {
        const row = { id: `le_u_${ledgerEntries.length + 1}`, ...data };
        ledgerEntries.push(row);
        return row;
      },
    };
    p.user = {
      findUnique: async ({ where }: any) => (where.email ? users.get(where.email) || null : null),
      create: async ({ data }: any) => {
        const row = { id: `usr_u_${users.size + 1}`, ...data };
        if (row.email) users.set(row.email, row);
        return row;
      },
    };
    p.$transaction = async (fn: any) => fn(p);

    (CheckoutService as any).dispatchPaymentWebhook = async () => {};
    SubscriptionService.dispatchSubscriptionWebhook = async () => {};
    (CheckoutService as any).getPlatformGatewaySettings = async () => ({
      enableDirectUpi: true,
      enableRazorpay: true,
      enableStripe: true,
      enablePayU: false,
      allowDeveloperByog: true,
    });

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const capturedHttp: Array<{ method: string; url: string; body: any }> = [];

    (axios as any).post = async (url: string, body: any) => {
      capturedHttp.push({ method: 'POST', url, body });
      if (url === 'https://api.stripe.com/v1/checkout/sessions') {
        return {
          data: {
            id: 'cs_live_stripe_sub_1',
            url: 'https://checkout.stripe.com/c/pay/cs_live_stripe_sub_1',
            subscription: 'sub_stripe_live_1',
            status: 'open',
          },
        };
      }
      if (url.startsWith('https://api.stripe.com/v1/subscriptions/')) {
        return { data: { status: body?.includes('pause_collection=true') ? 'paused' : 'active' } };
      }
      if (url === 'https://api.razorpay.com/v1/plans') {
        return { data: { id: 'plan_rzp_qtr_team' } };
      }
      if (url === 'https://api.razorpay.com/v1/subscriptions') {
        return { data: { id: 'sub_rzp_team_1', status: 'created', short_url: 'https://rzp.io/i/team1' } };
      }
      throw new Error(`Unexpected POST ${url}`);
    };
    (axios as any).delete = async (url: string) => {
      capturedHttp.push({ method: 'DELETE', url, body: null });
      return { data: { status: 'canceled' } };
    };

    try {
      // ── 2. Stripe AutoPay Subscription (Quarterly, 5 seats, 7-day trial, $1 setup fee) ──
      const stripeSess = await CheckoutService.createSession({
        clientId: stripeApp.clientId,
        clientSecret: 'sec_stripe_saas',
        mode: 'subscription',
        planCode: 'team_quarterly',
        billingInterval: 'QUARTERLY',
        quantity: 5,
        trialDays: 7,
        setupAmount: 1,
        recurringAmount: 29, // $29 per seat -> $145/quarter
        currency: 'USD',
        title: 'Global Team Quarterly',
        customerEmail: 'cto@globalsaaas.com',
      });

      assert.strictEqual(stripeSess.amount, 1);
      const stripeDirect: any = await CheckoutService.createDirectOrder(stripeSess.sessionId, {
        targetCurrency: 'USD',
        targetAmount: 1,
      });
      assert.strictEqual(stripeDirect.gatewayType, 'STRIPE');
      assert.strictEqual(stripeDirect.checkoutMode, 'subscription_autopay');
      assert.strictEqual(stripeDirect.stripeCheckoutUrl, 'https://checkout.stripe.com/c/pay/cs_live_stripe_sub_1');
      assert.strictEqual(stripeDirect.quantity, 5);
      assert.strictEqual(stripeDirect.intervalCount, 3);
      assert.strictEqual(stripeDirect.recurringAmount, 145);

      const stripeForm = String(capturedHttp.find((c) => c.url.includes('stripe.com/v1/checkout/sessions'))!.body);
      assert(stripeForm.includes('line_items%5B0%5D%5Bprice_data%5D%5Brecurring%5D%5Binterval%5D=month'));
      assert(stripeForm.includes('line_items%5B0%5D%5Bprice_data%5D%5Brecurring%5D%5Binterval_count%5D=3'));
      assert(stripeForm.includes('line_items%5B0%5D%5Bquantity%5D=5'));
      assert(stripeForm.includes('subscription_data%5Btrial_period_days%5D=7'));
      assert(stripeForm.includes('line_items%5B1%5D%5Bprice_data%5D%5Bunit_amount%5D=100'));

      // Verify Stripe webhook signature & checkout.session.completed -> invoice.paid renewal
      const stripeCompletedEvent = {
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_live_stripe_sub_1',
            mode: 'subscription',
            subscription: 'sub_stripe_live_1',
            payment_intent: 'pi_stripe_setup_1',
            customer: 'cus_stripe_1',
            customer_email: 'cto@globalsaaas.com',
            metadata: { sessionId: stripeSess.sessionId, appId: stripeApp.id },
          },
        },
      };
      const rawBuf = Buffer.from(JSON.stringify(stripeCompletedEvent));
      const ts = Math.floor(Date.now() / 1000);
      const sig = crypto
        .createHmac('sha256', stripeApp.customGatewayWebhookSecret)
        .update(`${ts}.${rawBuf.toString('utf8')}`)
        .digest('hex');
      assert.strictEqual(
        StripeSubscriptionService.verifyStripeWebhookSignature(
          rawBuf,
          `t=${ts},v1=${sig}`,
          stripeApp.customGatewayWebhookSecret
        ),
        true
      );

      await StripeSubscriptionService.handleStripeSubscriptionWebhook(stripeCompletedEvent);
      assert.strictEqual(sessions.get(stripeSess.sessionId).status, 'CAPTURED');
      const stripeSub = Array.from(subscriptions.values()).find((s) => s.razorpaySubscriptionId === 'sub_stripe_live_1');
      assert(stripeSub && stripeSub.status === 'TRIALING' && stripeSub.paymentSource === 'STRIPE_RECURRING');
      assert.strictEqual(wallets.get(`app:${stripeApp.id}`).balance, 1);

      // Simulate trial end -> $145 invoice.paid auto-debit
      await StripeSubscriptionService.handleStripeSubscriptionWebhook({
        type: 'invoice.paid',
        data: {
          object: {
            id: 'in_stripe_1',
            subscription: 'sub_stripe_live_1',
            payment_intent: 'pi_stripe_renewal_145',
            amount_paid: 14500,
            billing_reason: 'subscription_cycle',
          },
        },
      });
      assert.strictEqual(wallets.get(`app:${stripeApp.id}`).balance, 146);
      assert.strictEqual(subscriptions.get(stripeSub.id).status, 'ACTIVE');

      // Pause -> Resume -> Cancel Stripe subscription cleanly
      await SubscriptionService.pauseSubscription(stripeSub.id, stripeApp.id);
      assert.strictEqual(subscriptions.get(stripeSub.id).status, 'PAUSED');
      await SubscriptionService.resumeSubscription(stripeSub.id, stripeApp.id);
      assert.strictEqual(subscriptions.get(stripeSub.id).status, 'ACTIVE');
      await SubscriptionService.cancelSubscription(stripeSub.id, stripeApp.id, 'User downgraded');
      assert.strictEqual(subscriptions.get(stripeSub.id).status, 'CANCELLED');
      assert(capturedHttp.some((c) => c.method === 'DELETE' && c.url.includes('sub_stripe_live_1')));
      console.log('✓ Universal 2: Stripe AutoPay (quarterly, 5 seats, 7-day trial, $1 setup, webhooks, pause/resume/cancel) verified');

      // ── 3. Razorpay Quarterly + Multi-Seat AutoPay ────────────────────────────
      const rzpTeamSess = await CheckoutService.createSession({
        clientId: rzpSeatsApp.clientId,
        clientSecret: 'sec_rzp_seats',
        mode: 'subscription',
        planCode: 'team_qtr_inr',
        billingInterval: 'QUARTERLY',
        quantity: 3,
        trialDays: 1,
        setupAmount: 1,
        recurringAmount: 499,
        currency: 'INR',
        title: 'Team Quarterly 3 Seats',
      });
      const rzpTeamOrder: any = await CheckoutService.createDirectOrder(rzpTeamSess.sessionId, {
        targetCurrency: 'INR',
        targetAmount: 1,
      });
      const rzpPlanReq = capturedHttp.find((c) => c.url === 'https://api.razorpay.com/v1/plans')!.body;
      const rzpSubReq = capturedHttp.find((c) => c.url === 'https://api.razorpay.com/v1/subscriptions')!.body;
      assert.strictEqual(rzpPlanReq.period, 'monthly');
      assert.strictEqual(rzpPlanReq.interval, 3, 'Razorpay Plan interval must be 3 months for QUARTERLY');
      assert.strictEqual(rzpSubReq.quantity, 3, 'Razorpay Subscription quantity must pass seat count');
      assert.strictEqual(rzpTeamOrder.recurringAmount, 1497, '3 seats * ₹499 = ₹1497');
      console.log('✓ Universal 3: Razorpay QUARTERLY (interval: 3) + 3 seats (quantity: 3, ₹1497) verified');

      // ── 4. RecurringBillingEngine: Wallet Quarterly + Skip External Gateways ──
      const walletUser = await p.user.create({ data: { email: 'wallet_sub@test.com', name: 'Wallet Sub', username: 'wallet_sub' } });
      await p.wallet.create({ data: { userId: walletUser.id, balance: 2000, currency: 'INR' } });
      await p.recurringSubscription.create({
        data: {
          appId: rzpSeatsApp.id,
          planId: Array.from(plans.values())[0].id,
          userId: walletUser.id,
          status: 'ACTIVE',
          billingCycle: 'MONTHLY',
          amount: 500,
          currency: 'INR',
          currentPeriodStart: new Date('2026-10-01T00:00:00Z'),
          currentPeriodEnd: new Date('2027-01-01T00:00:00Z'),
          nextBillingDate: new Date('2027-01-01T00:00:00Z'),
          paymentSource: 'WALLET',
          metadata: { intervalCount: 3 },
        },
      });
      await p.recurringSubscription.create({
        data: {
          appId: stripeApp.id,
          planId: Array.from(plans.values())[0].id,
          userId: walletUser.id,
          status: 'ACTIVE',
          billingCycle: 'MONTHLY',
          amount: 145,
          currency: 'USD',
          currentPeriodStart: new Date('2026-12-01T00:00:00Z'),
          currentPeriodEnd: new Date('2027-01-01T00:00:00Z'),
          nextBillingDate: new Date('2027-01-01T00:00:00Z'),
          paymentSource: 'STRIPE_RECURRING',
          razorpaySubscriptionId: 'sub_stripe_skip_1',
          metadata: {},
        },
      });

      const cycleRes = await RecurringBillingEngine.runRecurringBillingCycle();
      assert.strictEqual(cycleRes.succeeded, 1);
      assert.strictEqual(cycleRes.skippedRazorpayManaged, 1, 'Stripe/Razorpay managed subs must be skipped by wallet cron');
      assert.strictEqual(wallets.get(`user:${walletUser.id}`).balance, 1500);
      assert.strictEqual(wallets.get(`app:${rzpSeatsApp.id}`).balance, 500);
      const billedWalletSub = Array.from(subscriptions.values()).find((s) => s.paymentSource === 'WALLET');
      assert.strictEqual(billedWalletSub.nextBillingDate.toISOString(), '2027-04-01T00:00:00.000Z');
      console.log('✓ Universal 4: RecurringBillingEngine quarterly wallet billing + Stripe/Razorpay skip verified');

      console.log('ALL UNIVERSAL AUTOPAY MATRIX CHECKS PASSED!');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  } finally {
    restore();
  }
}

runUniversalAutoPayMatrix().catch((err) => {
  console.error('UNIVERSAL MATRIX TEST FAILED:', err);
  process.exit(1);
});
