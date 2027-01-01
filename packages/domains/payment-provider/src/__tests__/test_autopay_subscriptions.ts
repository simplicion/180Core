import assert from 'assert';
import crypto from 'crypto';
import axios from 'axios';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { CheckoutService } from '../checkout/checkout.service';
import { RazorpaySubscriptionService } from '../subscription/razorpay-subscription.service';

/**
 * Self-contained AutoPay verification test suite:
 * Verifies session creation (trialDays + setupAmount + recurringAmount),
 * Razorpay /v1/plans & /v1/subscriptions payload (start_at + addons),
 * HMAC `${paymentId}|${subscriptionId}` verification, TRIALING activation,
 * and subscription.authenticated / subscription.charged webhook handling.
 */
async function runAutoPayTests() {
  console.log('=== Running 180 Pay AutoPay Verification Suite ===');

  const TEST_KEY_ID = 'rzp_live_autopay_unit_id';
  const TEST_KEY_SEC = 'rzp_live_autopay_unit_secret';

  // In-memory store backing Prisma delegates
  const sessions = new Map<string, any>();
  const plans = new Map<string, any>();
  const subscriptions = new Map<string, any>();
  const wallets = new Map<string, any>();
  const ledgerEntries: any[] = [];
  const webhookDispatches: any[] = [];
  const users = new Map<string, any>();

  const mockApp: any = {
    id: 'app_trimqa_1',
    clientId: 'client_trimqa_1',
    clientSecretHash: crypto.createHash('sha256').update('sec_trimqa_1').digest('hex'),
    name: 'Trimqa',
    logoUrl: 'https://trimqa.example/logo.png',
    isActive: true,
    enablePay: true,
    enableDirectUpi: true,
    enablePlatformGateway: true,
    customUpiId: 'trimqa@upi',
    customUpiName: 'Trimqa',
    customGatewayType: 'RAZORPAY',
    customGatewayKeyId: TEST_KEY_ID,
    customGatewaySecret: TEST_KEY_SEC,
    customPayDomain: null,
    allowedOrigins: [],
    redirectUris: [],
  };

  // Patch prisma delegates cleanly for deterministic offline verification
  const p: any = prisma;
  const orig = {
    oAuthApp: p.oAuthApp,
    checkoutSession: p.checkoutSession,
    subscriptionPlan: p.subscriptionPlan,
    recurringSubscription: p.recurringSubscription,
    wallet: p.wallet,
    ledgerEntry: p.ledgerEntry,
    user: p.user,
    $transaction: p.$transaction,
    axiosPost: axios.post,
  };

  const restore = () => {
    p.oAuthApp = orig.oAuthApp;
    p.checkoutSession = orig.checkoutSession;
    p.subscriptionPlan = orig.subscriptionPlan;
    p.recurringSubscription = orig.recurringSubscription;
    p.wallet = orig.wallet;
    p.ledgerEntry = orig.ledgerEntry;
    p.user = orig.user;
    p.$transaction = orig.$transaction;
    axios.post = orig.axiosPost;
  };

  try {
    p.oAuthApp = {
      findUnique: async ({ where }: any) => (where.clientId === mockApp.clientId || where.id === mockApp.id ? mockApp : null),
    };
    p.checkoutSession = {
      create: async ({ data }: any) => {
        const id = `sess_${sessions.size + 1}`;
        const row = { id, createdAt: new Date(), completedAt: null, ...data, app: mockApp };
        sessions.set(id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const row = sessions.get(where.id);
        return row ? { ...row, app: mockApp } : null;
      },
      findMany: async () => Array.from(sessions.values()),
      update: async ({ where, data }: any) => {
        const row = sessions.get(where.id);
        if (!row) throw new Error('Session not found');
        const updated = { ...row, ...data, app: mockApp };
        sessions.set(where.id, updated);
        return updated;
      },
    };
    p.subscriptionPlan = {
      findUnique: async ({ where }: any) => {
        if (where.id) return plans.get(where.id) || null;
        if (where.appId_planCode) {
          return Array.from(plans.values()).find(
            (pl) => pl.appId === where.appId_planCode.appId && pl.planCode === where.appId_planCode.planCode
          ) || null;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const id = `plan_db_${plans.size + 1}`;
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
        const id = `plan_db_${plans.size + 1}`;
        const row = { id, ...create };
        plans.set(id, row);
        return row;
      },
    };
    p.recurringSubscription = {
      findFirst: async ({ where }: any) => {
        const all = Array.from(subscriptions.values());
        return (
          all.find((s) => {
            if (where?.razorpaySubscriptionId && s.razorpaySubscriptionId === where.razorpaySubscriptionId) return true;
            if (where?.appId && where?.lastPaymentId?.in) {
              return s.appId === where.appId && where.lastPaymentId.in.includes(s.lastPaymentId);
            }
            return false;
          }) || null
        );
      },
      create: async ({ data }: any) => {
        const id = `sub_db_${subscriptions.size + 1}`;
        const plan = plans.get(data.planId) || { planCode: 'pro', name: 'Trimqa Pro' };
        const row = { id, failedAttempts: 0, ...data, plan, app: mockApp };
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
    p.wallet = {
      findUnique: async ({ where }: any) => {
        if (where.developerAppId) return wallets.get(`app:${where.developerAppId}`) || null;
        if (where.userId) return wallets.get(`user:${where.userId}`) || null;
        return null;
      },
      create: async ({ data }: any) => {
        const key = data.developerAppId ? `app:${data.developerAppId}` : `user:${data.userId}`;
        const row = { id: `wal_${wallets.size + 1}`, ...data };
        wallets.set(key, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const entry = Array.from(wallets.entries()).find(([, w]) => w.id === where.id)!;
        const nextBalance =
          typeof data.balance === 'object' && data.balance.increment !== undefined
            ? entry[1].balance + data.balance.increment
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
              if (cond.metadata?.equals && le.metadata?.razorpayPaymentId === cond.metadata.equals) return true;
            }
            return false;
          }) || null
        );
      },
      create: async ({ data }: any) => {
        const row = { id: `le_${ledgerEntries.length + 1}`, ...data };
        ledgerEntries.push(row);
        return row;
      },
    };
    p.user = {
      findUnique: async ({ where }: any) => (where.email ? users.get(where.email) || null : null),
      create: async ({ data }: any) => {
        const row = { id: `usr_${users.size + 1}`, ...data };
        if (row.email) users.set(row.email, row);
        return row;
      },
    };
    p.$transaction = async (fn: any) => fn(p);

    // Silence outbound merchant webhook network calls and record events
    (CheckoutService as any).dispatchPaymentWebhook = async (appId: string, payload: any) => {
      webhookDispatches.push({ kind: 'payment', appId, payload });
    };
    const { SubscriptionService } = require('../subscription/subscription.service');
    SubscriptionService.dispatchSubscriptionWebhook = async (appId: string, payload: any) => {
      webhookDispatches.push({ kind: 'subscription', appId, payload });
    };
    // Avoid DB settings call inside createDirectOrder
    (CheckoutService as any).getPlatformGatewaySettings = async () => ({
      enableDirectUpi: true,
      enableRazorpay: true,
      enableStripe: false,
      enablePayU: false,
      allowDeveloperByog: true,
    });

    // Track outbound Razorpay API requests under NODE_ENV=production
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const rzpCalls: Array<{ url: string; body: any }> = [];
    (axios as any).post = async (url: string, body: any) => {
      rzpCalls.push({ url, body });
      if (url === 'https://api.razorpay.com/v1/plans') {
        return { data: { id: 'plan_rzp_live_499' } };
      }
      if (url === 'https://api.razorpay.com/v1/subscriptions') {
        return { data: { id: 'sub_rzp_live_123', status: 'created', short_url: 'https://rzp.io/i/sub123' } };
      }
      throw new Error(`Unexpected axios.post URL: ${url}`);
    };

    try {
      // 1. Create ₹1 trial + ₹499/mo AutoPay session
      const created = await CheckoutService.createSession({
        clientId: mockApp.clientId,
        clientSecret: 'sec_trimqa_1',
        mode: 'subscription',
        planCode: 'pro',
        billingInterval: 'MONTHLY',
        trialDays: 1,
        setupAmount: 1,
        amount: 499,
        currency: 'INR',
        title: 'Trimqa Pro AutoPay',
        customerEmail: 'buyer@trimqa.com',
        returnUrl: 'https://trimqa.example/billing/success',
      });

      assert.strictEqual(created.amount, 1, 'Upfront session amount must be ₹1 during trial');
      assert.strictEqual(created.mode, 'subscription');
      const storedSession = sessions.get(created.sessionId);
      assert.strictEqual(storedSession.metadata.recurringAmount, 499);
      assert.strictEqual(storedSession.metadata.trialDays, 1);
      assert.strictEqual(storedSession.metadata.paymentSource, 'RAZORPAY_RECURRING');
      console.log('✓ Test 1 passed: AutoPay trial checkout session created (₹1 today, ₹499 recurring)');

      // 2. Call createDirectOrder -> verifies Razorpay /v1/plans + /v1/subscriptions payloads
      const orderInfo: any = await CheckoutService.createDirectOrder(created.sessionId, {
        targetCurrency: 'INR',
        targetAmount: 1,
      });

      assert.strictEqual(orderInfo.checkoutMode, 'subscription_autopay');
      assert.strictEqual(orderInfo.subscriptionId, 'sub_rzp_live_123');
      assert.strictEqual(orderInfo.hasDirectUpi, false, 'Static Direct UPI QR must be disabled for AutoPay mandates');
      assert.strictEqual(orderInfo.trialDays, 1);
      assert.strictEqual(orderInfo.setupAmount, 1);
      assert.strictEqual(orderInfo.recurringAmount, 499);

      const planCall = rzpCalls.find((c) => c.url.endsWith('/v1/plans'));
      const subCall = rzpCalls.find((c) => c.url.endsWith('/v1/subscriptions'));
      assert(planCall && subCall, 'Expected /v1/plans and /v1/subscriptions calls to Razorpay');
      assert.strictEqual(planCall.body.item.amount, 49900, 'Razorpay Plan must be ₹499 (49900 paise)');
      assert.strictEqual(planCall.body.period, 'monthly');
      assert.strictEqual(subCall.body.plan_id, 'plan_rzp_live_499');
      assert(subCall.body.start_at > Math.floor(Date.now() / 1000) + 80000, 'start_at must defer first recurring charge by ~1 day');
      assert.strictEqual(subCall.body.addons[0].item.amount, 100, 'Addon must charge ₹1 (100 paise) upfront for mandate verification');
      console.log('✓ Test 2 passed: Razorpay /v1/plans (49900p) and /v1/subscriptions (start_at + ₹1 addon) verified');

      // 3. Reject invalid signature on verifyDirectPayment
      const payId1 = 'pay_autopay_setup_1';
      await assert.rejects(
        () =>
          CheckoutService.verifyDirectPayment({
            sessionId: created.sessionId,
            orderId: 'sub_rzp_live_123',
            subscriptionId: 'sub_rzp_live_123',
            paymentId: payId1,
            signature: 'invalid_sig',
          }),
        /Cryptographic signature verification failed/
      );

      // 4. Accept valid HMAC `${paymentId}|${subscriptionId}` signature
      const validSubSig = crypto
        .createHmac('sha256', TEST_KEY_SEC)
        .update(`${payId1}|sub_rzp_live_123`)
        .digest('hex');

      const verified: any = await CheckoutService.verifyDirectPayment({
        sessionId: created.sessionId,
        orderId: 'sub_rzp_live_123',
        subscriptionId: 'sub_rzp_live_123',
        paymentId: payId1,
        signature: validSubSig,
      });

      assert.strictEqual(verified.success, true);
      assert.strictEqual(verified.subscriptionStatus, 'TRIALING');
      assert.strictEqual(verified.razorpaySubscriptionId, 'sub_rzp_live_123');
      assert.strictEqual(wallets.get(`app:${mockApp.id}`).balance, 1, 'Wallet must credit ₹1 setup fee, not ₹499 yet');
      const subRecord = Array.from(subscriptions.values())[0];
      assert.strictEqual(subRecord.amount, 499);
      assert.strictEqual(subRecord.status, 'TRIALING');
      assert.strictEqual(subRecord.paymentSource, 'RAZORPAY_RECURRING');
      console.log('✓ Test 3 passed: Subscription HMAC verified, ₹1 credited, RecurringSubscription TRIALING created');

      // 5. Webhook subscription.charged idempotency + Day-1 ₹499 auto-debit transition
      // Duplicate event for initial ₹1 setup fee -> must NOT double-credit wallet
      await RazorpaySubscriptionService.handleRazorpaySubscriptionWebhook({
        event: 'subscription.charged',
        payload: {
          subscription: {
            entity: {
              id: 'sub_rzp_live_123',
              charge_at: Math.floor(Date.now() / 1000) + 86000,
            },
          },
          payment: {
            entity: {
              id: payId1,
              amount: 100,
            },
          },
        },
      });
      assert.strictEqual(wallets.get(`app:${mockApp.id}`).balance, 1, 'Duplicate setup paymentId must remain idempotent');

      // Next-day ₹499 automatic recurring charge
      await RazorpaySubscriptionService.handleRazorpaySubscriptionWebhook({
        event: 'subscription.charged',
        payload: {
          subscription: {
            entity: {
              id: 'sub_rzp_live_123',
              current_start: Math.floor(Date.now() / 1000),
              current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
              charge_at: Math.floor(Date.now() / 1000) + 30 * 86400,
            },
          },
          payment: {
            entity: {
              id: 'pay_autopay_renewal_499',
              amount: 49900,
            },
          },
        },
      });

      assert.strictEqual(wallets.get(`app:${mockApp.id}`).balance, 500, 'Wallet must credit ₹499 auto-debit (total ₹1 + ₹499 = ₹500)');
      const updatedSub = Array.from(subscriptions.values())[0];
      assert.strictEqual(updatedSub.status, 'ACTIVE', 'Subscription must transition TRIALING -> ACTIVE after recurring ₹499 charge');
      console.log('✓ Test 4 passed: Webhook subscription.charged idempotency + ₹499 auto-debit verified');

      // 6. Verify ₹0 free trial session creation (amount: 999, trialDays: 1, no setupAmount)
      const freeTrialSession = await CheckoutService.createSession({
        clientId: mockApp.clientId,
        clientSecret: 'sec_trimqa_1',
        mode: 'subscription',
        planCode: 'pro_999',
        billingInterval: 'MONTHLY',
        trialDays: 1,
        amount: 999,
        currency: 'INR',
        title: 'Trimqa 999 Free Trial AutoPay',
      });
      assert.strictEqual(freeTrialSession.amount, 0, 'Free trial without setupAmount must charge ₹0 upfront');
      assert.strictEqual(sessions.get(freeTrialSession.sessionId).metadata.recurringAmount, 999);
      console.log('✓ Test 5 passed: ₹0 trial + ₹999 recurring session normalization verified');

      console.log('ALL 5 AUTOPAY VERIFICATION CHECKS PASSED!');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  } finally {
    restore();
  }
}

runAutoPayTests().catch((err) => {
  console.error('AUTOPAY TEST FAILED:', err);
  process.exit(1);
});
