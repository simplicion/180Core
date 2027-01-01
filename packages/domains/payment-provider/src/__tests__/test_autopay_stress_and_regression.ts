import assert from 'assert';
import crypto from 'crypto';
import axios from 'axios';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { CheckoutService } from '../checkout/checkout.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { RazorpaySubscriptionService } from '../subscription/razorpay-subscription.service';

/**
 * Principal QA Stress, Security, Concurrency, BYOG, and Regression Test Suite
 * for 180 Pay AutoPay (Razorpay Recurring + Trial + Setup Fee + Developer SDKs).
 */
async function runStressAndRegressionSuite() {
  console.log('=== Running Principal QA AutoPay Stress & Regression Suite ===');

  const BYOG_KEY_ID = 'rzp_live_byog_999';
  const BYOG_KEY_SEC = 'rzp_live_byog_secret_999';
  const BYOG_WEBHOOK_SEC = 'whsec_byog_only_999';

  const sessions = new Map<string, any>();
  const plans = new Map<string, any>();
  const subscriptions = new Map<string, any>();
  const wallets = new Map<string, any>();
  const ledgerEntries: any[] = [];
  const users = new Map<string, any>();

  const mockApp: any = {
    id: 'app_qa_stress',
    clientId: 'client_qa_stress',
    clientSecretHash: crypto.createHash('sha256').update('sec_qa_stress').digest('hex'),
    name: 'Trimqa QA',
    logoUrl: '',
    isActive: true,
    enablePay: true,
    enableDirectUpi: true,
    enablePlatformGateway: true,
    customUpiId: 'trimqa@upi',
    customUpiName: 'Trimqa',
    customGatewayType: 'RAZORPAY',
    customGatewayKeyId: BYOG_KEY_ID,
    customGatewaySecret: BYOG_KEY_SEC,
    customGatewayWebhookSecret: BYOG_WEBHOOK_SEC,
    allowedOrigins: [],
    redirectUris: [],
  };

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
  };

  try {
    p.oAuthApp = {
      findUnique: async ({ where }: any) =>
        where?.clientId === mockApp.clientId || where?.id === mockApp.id ? mockApp : null,
      findFirst: async ({ where }: any) => {
        for (const cond of where?.OR || []) {
          if (cond.id === mockApp.id || cond.clientId === mockApp.clientId) return mockApp;
        }
        return null;
      },
      findMany: async () => [mockApp],
    };

    p.checkoutSession = {
      create: async ({ data }: any) => {
        const id = data.id || `sess_qa_${sessions.size + 1}`;
        const row = { id, createdAt: new Date(), completedAt: null, ...data, app: mockApp };
        sessions.set(id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const row = sessions.get(where.id);
        return row ? { ...row, app: mockApp } : null;
      },
      findFirst: async ({ where }: any) => {
        const all = Array.from(sessions.values());
        return (
          all.find((s) => {
            if (where?.metadata?.path?.[0] === 'razorpayOrderId') {
              return s.metadata?.razorpayOrderId === where.metadata.equals;
            }
            return true;
          }) || null
        );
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
        if (where?.id) return plans.get(where.id) || null;
        if (where?.appId_planCode) {
          return (
            Array.from(plans.values()).find(
              (pl) =>
                pl.appId === where.appId_planCode.appId &&
                pl.planCode === where.appId_planCode.planCode
            ) || null
          );
        }
        return null;
      },
      create: async ({ data }: any) => {
        const id = `plan_qa_${plans.size + 1}`;
        const row = { id, ...data };
        plans.set(id, row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(plans.values()).find(
          (pl) =>
            pl.appId === where.appId_planCode.appId &&
            pl.planCode === where.appId_planCode.planCode
        );
        if (existing) {
          const updated = { ...existing, ...update };
          plans.set(existing.id, updated);
          return updated;
        }
        const id = `plan_qa_${plans.size + 1}`;
        const row = { id, ...create };
        plans.set(id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = plans.get(where.id);
        const updated = { ...existing, ...data };
        plans.set(where.id, updated);
        return updated;
      },
    };

    p.paymentLink = {
      findFirst: async () => null,
    };

    p.recurringSubscription = {
      findFirst: async ({ where }: any) => {
        const all = Array.from(subscriptions.values());
        return (
          all.find((s) => {
            if (where?.id && s.id !== where.id) return false;
            if (where?.appId && s.appId !== where.appId) return false;
            if (where?.razorpaySubscriptionId && s.razorpaySubscriptionId !== where.razorpaySubscriptionId) return false;
            if (where?.lastPaymentId?.in && !where.lastPaymentId.in.includes(s.lastPaymentId)) return false;
            return true;
          }) || null
        );
      },
      create: async ({ data }: any) => {
        const id = `sub_qa_${subscriptions.size + 1}`;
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
        const row = { id: `wal_qa_${wallets.size + 1}`, ...data };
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
        const row = { id: `le_qa_${ledgerEntries.length + 1}`, ...data };
        ledgerEntries.push(row);
        return row;
      },
    };

    p.user = {
      findUnique: async ({ where }: any) => {
        if (where.id) {
          return Array.from(users.values()).find((u: any) => u.id === where.id) || null;
        }
        if (where.googleId) {
          return Array.from(users.values()).find((u: any) => u.googleId === where.googleId) || null;
        }
        return where.email ? users.get(where.email) || null : null;
      },
      create: async ({ data }: any) => {
        const row = { id: `usr_qa_${users.size + 1}`, ...data };
        users.set(row.id, row);
        if (row.email) users.set(row.email, row);
        return row;
      },
    };

    // Simulate serialized DB transaction queue for concurrent test stress
    let txChain = Promise.resolve();
    p.$transaction = async (fn: any) => {
      const run = txChain.then(() => fn(p));
      txChain = run.catch(() => {});
      return run;
    };

    (CheckoutService as any).dispatchPaymentWebhook = async () => {};
    SubscriptionService.dispatchSubscriptionWebhook = async () => {};
    (CheckoutService as any).getPlatformGatewaySettings = async () => ({
      enableDirectUpi: true,
      enableRazorpay: true,
      enableStripe: false,
      enablePayU: false,
      allowDeveloperByog: true,
    });

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const rzpPosts: Array<{ url: string; body: any; auth?: string }> = [];
    let forceUsdPlanFail = false;

    (axios as any).post = async (url: string, body: any, config: any) => {
      rzpPosts.push({ url, body, auth: config?.headers?.Authorization });
      if (url === 'https://api.razorpay.com/v1/plans') {
        if (forceUsdPlanFail && body?.item?.currency === 'USD') {
          const err: any = new Error('USD plan unsupported');
          err.response = { data: { error: { description: 'Currency USD not supported for subscriptions' } } };
          throw err;
        }
        return { data: { id: `plan_rzp_${body?.item?.currency}_${rzpPosts.length}` } };
      }
      if (url === 'https://api.razorpay.com/v1/subscriptions') {
        return { data: { id: `sub_rzp_qa_${rzpPosts.length}`, status: 'created', short_url: 'https://rzp.io/i/qa' } };
      }
      if (url.endsWith('/cancel')) {
        return { data: { status: 'cancelled' } };
      }
      throw new Error(`Unexpected URL ${url}`);
    };

    try {
      // ── 1. Input Fuzzing & Validation ────────────────────────────────────────
      for (const badInput of [
        { trialDays: -1, amount: 499 },
        { setupAmount: -5, amount: 499 },
        { recurringAmount: -499, amount: 1 },
        { trialDays: Number.NaN, amount: 499 },
        { amount: 0, recurringAmount: 0 },
        { amount: 499, setupAmount: 0.5, trialDays: 1, currency: 'INR' },
      ]) {
        assert.throws(
          () =>
            CheckoutService.normalizeSubscriptionSessionConfig({
              mode: 'subscription',
              currency: 'INR',
              ...badInput,
            }),
          /Invalid|greater than zero|Minimum non-zero/
        );
      }
      console.log('✓ QA 1: Fuzzing rejected negative, NaN, zero, and sub-₹1 INR setup inputs');

      // ── 2. Parameter Normalization Matrix (All Tiers & Intervals) ────────────
      const annual = CheckoutService.normalizeSubscriptionSessionConfig({
        mode: 'subscription',
        planCode: 'enterprise_yr',
        amount: 1499,
        billingInterval: 'YEARLY',
        currency: 'INR',
      });
      assert.strictEqual(annual.upfrontAmount, 1499);
      assert.strictEqual(annual.recurringAmount, 1499);
      assert.strictEqual(annual.totalCount, 10);

      const styleB = CheckoutService.normalizeSubscriptionSessionConfig({
        mode: 'subscription',
        planCode: 'pro',
        amount: 1,
        recurringAmount: 999,
        trialDays: 1,
        billingInterval: 'monthly',
        currency: 'INR',
      });
      assert.strictEqual(styleB.upfrontAmount, 1);
      assert.strictEqual(styleB.recurringAmount, 999);

      const zeroTrialWithSetupZero = CheckoutService.normalizeSubscriptionSessionConfig({
        mode: 'subscription',
        planCode: 'starter',
        amount: 0,
        setupAmount: 0,
        recurringAmount: 499,
        trialDays: 0,
        billingInterval: 'MONTHLY',
        currency: 'INR',
      });
      assert.strictEqual(zeroTrialWithSetupZero.upfrontAmount, 499);
      assert.strictEqual(zeroTrialWithSetupZero.recurringAmount, 499);
      console.log('✓ QA 2: Parameter normalization passed across YEARLY, MONTHLY, trial aliases, and non-trial setupAmount=0');

      // ── 3. DirectOrder Caching & USD -> INR Fallback ─────────────────────────
      forceUsdPlanFail = true;
      const usdSession = await CheckoutService.createSession({
        clientId: mockApp.clientId,
        clientSecret: 'sec_qa_stress',
        mode: 'subscription',
        planCode: 'global_pro',
        billingInterval: 'MONTHLY',
        trialDays: 3,
        setupAmount: 1,
        recurringAmount: 10,
        currency: 'USD',
        title: 'Global Pro',
      });
      const firstDirectOrder: any = await CheckoutService.createDirectOrder(usdSession.sessionId, {
        targetCurrency: 'USD',
        targetAmount: 1,
      });
      assert.strictEqual(firstDirectOrder.currency, 'INR', 'Must fallback USD plan failure cleanly to INR');
      assert.strictEqual(firstDirectOrder.checkoutMode, 'subscription_autopay');

      const postsBeforeCache = rzpPosts.length;
      const secondDirectOrder: any = await CheckoutService.createDirectOrder(usdSession.sessionId, {
        targetCurrency: 'INR',
        targetAmount: firstDirectOrder.setupAmount,
      });
      assert.strictEqual(secondDirectOrder.subscriptionId, firstDirectOrder.subscriptionId);
      assert.strictEqual(rzpPosts.length, postsBeforeCache, 'Cache hit must not create duplicate Razorpay subscriptions');
      forceUsdPlanFail = false;
      console.log('✓ QA 3: USD -> INR subscription plan fallback + idempotent prewarm caching verified');

      // ── 4. Dynamic URL Auto-Heal (Browser SDK Subscription Params) ───────────
      const healed = await CheckoutService.getSession(
        `sess_sandbox_autopay_${Date.now()}`,
        {
          appId: mockApp.id,
          mode: 'subscription',
          planCode: 'trimqa_pro',
          billingInterval: 'MONTHLY',
          trialDays: 1,
          setupAmount: 1,
          recurringAmount: 499,
          amount: 499,
          currency: 'INR',
          title: 'Trimqa Pro SDK Checkout',
        },
        { skipReconcile: true }
      );
      assert.strictEqual(healed.mode, 'subscription');
      assert.strictEqual(healed.amount, 1);
      assert.strictEqual((healed.metadata as any).recurringAmount, 499);
      assert.strictEqual((healed.metadata as any).paymentSource, 'RAZORPAY_RECURRING');
      console.log('✓ QA 4: Browser SDK URL dynamic auto-heal preserved AutoPay trial & recurring fields');

      // ── 5. Concurrency Stress: 10x Parallel verifyDirectPayment ────────────────
      const raceSess = await CheckoutService.createSession({
        clientId: mockApp.clientId,
        clientSecret: 'sec_qa_stress',
        mode: 'subscription',
        planCode: 'pro_499',
        billingInterval: 'MONTHLY',
        trialDays: 1,
        setupAmount: 1,
        amount: 499,
        currency: 'INR',
        title: 'Race Test Plan',
        customerEmail: 'race@trimqa.com',
      });
      const raceOrder: any = await CheckoutService.createDirectOrder(raceSess.sessionId, {
        targetCurrency: 'INR',
        targetAmount: 1,
      });
      const racePayId = 'pay_race_setup_1';
      const raceSig = crypto
        .createHmac('sha256', BYOG_KEY_SEC)
        .update(`${racePayId}|${raceOrder.subscriptionId}`)
        .digest('hex');

      const raceResults = await Promise.all(
        Array.from({ length: 10 }, () =>
          CheckoutService.verifyDirectPayment({
            sessionId: raceSess.sessionId,
            orderId: raceOrder.subscriptionId,
            subscriptionId: raceOrder.subscriptionId,
            paymentId: racePayId,
            signature: raceSig,
          })
        )
      );
      assert(raceResults.every((r) => r.success === true));
      assert.strictEqual(
        wallets.get(`app:${mockApp.id}`).balance,
        1,
        '10 concurrent verifications must credit ₹1 ONCE'
      );
      assert.strictEqual(
        subscriptions.size,
        1,
        '10 concurrent verifications must create ONE RecurringSubscription'
      );
      console.log('✓ QA 5: 10x concurrent verification stress produced zero double-credits or duplicate subscriptions');

      // ── 6. ₹0 Free Trial `subscription.authenticated` Webhook Flow ─────────────
      const zeroSess = await CheckoutService.createSession({
        clientId: mockApp.clientId,
        clientSecret: 'sec_qa_stress',
        mode: 'subscription',
        planCode: 'free_trial_499',
        billingInterval: 'MONTHLY',
        trialDays: 1,
        amount: 499,
        currency: 'INR',
        title: '₹0 Free Trial AutoPay',
        customerEmail: 'freetrial@trimqa.com',
      });
      const zeroOrder: any = await CheckoutService.createDirectOrder(zeroSess.sessionId, {
        targetCurrency: 'INR',
        targetAmount: 0,
      });
      assert.strictEqual(zeroOrder.amountPaise, 0);

      await RazorpaySubscriptionService.handleRazorpaySubscriptionWebhook({
        event: 'subscription.authenticated',
        payload: {
          subscription: {
            entity: {
              id: zeroOrder.subscriptionId,
              customer_id: 'cust_rzp_free_1',
              charge_at: Math.floor(Date.now() / 1000) + 86400,
              notes: { sessionId: zeroSess.sessionId, appId: mockApp.id },
            },
          },
        },
      });

      assert.strictEqual(sessions.get(zeroSess.sessionId).status, 'CAPTURED', '₹0 trial auth webhook must capture CheckoutSession');
      const freeSub = Array.from(subscriptions.values()).find((s) => s.razorpaySubscriptionId === zeroOrder.subscriptionId);
      assert(freeSub && freeSub.status === 'TRIALING' && freeSub.amount === 499);
      console.log('✓ QA 6: ₹0 free-trial subscription.authenticated webhook captured session & created TRIALING sub');

      // ── 7. 100% Off Promo Checkout & External Google userId FK Safety ───────
      const promoSess = await CheckoutService.createSession({
        clientId: mockApp.clientId,
        clientSecret: 'sec_qa_stress',
        mode: 'subscription',
        planCode: 'promo_plan',
        billingInterval: 'MONTHLY',
        amount: 499,
        currency: 'INR',
        title: 'Promo Subscription',
        metadata: { userId: 'google_109691615820913846657', userEmail: 'promo_guest@trimqa.com' },
      });
      // Apply 100% discount directly onto session
      sessions.get(promoSess.sessionId).amount = 0;
      const promoResult = await CheckoutService.executeDirectPayment({
        sessionId: promoSess.sessionId,
        paymentMethod: 'PROMO_FREE',
        customerEmail: 'promo_guest@trimqa.com',
      });
      assert.strictEqual(promoResult.success, true);
      assert.strictEqual(subscriptions.size, 3, 'PROMO_FREE guest checkout must activate RecurringSubscription');
      const promoSub = Array.from(subscriptions.values()).find((s) => s.lastPaymentId === promoResult.transactionId || s.metadata?.checkoutSessionId === promoSess.sessionId);
      assert(promoSub && promoSub.userId.startsWith('usr_qa_'), 'External google_... userId must resolve to valid internal User.id');
      console.log('✓ QA 7: PROMO_FREE guest subscription checkout resolved external google_ userId without FK errors');

      // ── 8. BYOG Webhook Signature + Tampering Rejection + Cancel BYOG Auth ──
      // Also test pending reconciliation filter includes razorpaySubscriptionId
      const pendingBefore = await CheckoutService.reconcilePendingSessions(50);
      assert(pendingBefore.scanned >= 1, 'reconcilePendingSessions must detect stranded AutoPay sessions');

      // Test BYOG Cancel uses BYOG keyId:keySecret Basic Auth!
      const expectedByogBasic = 'Basic ' + Buffer.from(`${BYOG_KEY_ID}:${BYOG_KEY_SEC}`).toString('base64');
      await SubscriptionService.cancelSubscription(freeSub.id, mockApp.id, 'QA cancellation');
      const cancelReq = rzpPosts.find((c) => c.url.includes(`/v1/subscriptions/${zeroOrder.subscriptionId}/cancel`));
      assert(cancelReq && cancelReq.auth === expectedByogBasic, 'cancelSubscription must authenticate with merchant BYOG credentials');
      assert.strictEqual(subscriptions.get(freeSub.id).status, 'CANCELLED');

      // Test Webhook Controller signature verification using BYOG webhook secret (with fake req/res)
      const webhookBody = {
        event: 'subscription.charged',
        payload: {
          subscription: {
            entity: {
              id: raceOrder.subscriptionId,
              current_start: Math.floor(Date.now() / 1000),
              current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
              charge_at: Math.floor(Date.now() / 1000) + 30 * 86400,
              notes: { sessionId: raceSess.sessionId, appId: mockApp.id },
            },
          },
          payment: {
            entity: {
              id: 'pay_byog_renewal_499',
              amount: 49900,
            },
          },
        },
      };
      const rawWebhookBuf = Buffer.from(JSON.stringify(webhookBody), 'utf8');
      const validByogWhSig = crypto.createHmac('sha256', BYOG_WEBHOOK_SEC).update(rawWebhookBuf).digest('hex');

      const mockRes = () => {
        const res: any = { statusCode: 200, body: null };
        res.status = (code: number) => { res.statusCode = code; return res; };
        res.json = (data: any) => { res.body = data; return res; };
        return res;
      };

      // Verify BYOG Webhook HMAC + BOTH 3rd-party and internal controller paths via CheckoutApiController
      const { CheckoutApiController } = require('../../../../../apps/180-core-backend/src/controllers/checkout.controller');
      const badWhRes = mockRes();
      await CheckoutApiController.handleWebhook(
        { headers: { 'x-razorpay-signature': 'tampered_sig' }, body: webhookBody, rawBody: rawWebhookBuf } as any,
        badWhRes
      );
      assert.strictEqual(badWhRes.statusCode, 400, 'Tampered Razorpay webhook signature must return 400');

      const okWhRes = mockRes();
      await CheckoutApiController.handleWebhook(
        { headers: { 'x-razorpay-signature': validByogWhSig }, body: webhookBody, rawBody: rawWebhookBuf } as any,
        okWhRes
      );
      assert.strictEqual(okWhRes.statusCode, 200);
      assert.strictEqual(wallets.get(`app:${mockApp.id}`).balance, 500, 'BYOG webhook must credit ₹499 renewal (total ₹500)');

      // Verify BOTH 3rd-party clientId/clientSecret AND internal cookie/session paths + checkSessionStatus via real CheckoutApiController
      const thirdPartyCtrlRes = mockRes();
      await CheckoutApiController.createCheckoutSession(
        {
          headers: { origin: 'https://trimqa.example', host: 'api.180core.cloud' },
          body: {
            client_id: mockApp.clientId,
            client_secret: 'sec_qa_stress',
            mode: 'subscription',
            planId: 'trimqa_pro_ctrl',
            billingInterval: 'MONTHLY',
            trialDays: 1,
            setupAmount: 1,
            recurringAmount: 499,
            currency: 'INR',
            title: 'Trimqa 3rd-Party Pro',
          },
        } as any,
        thirdPartyCtrlRes
      );
      assert.strictEqual(thirdPartyCtrlRes.statusCode, 200, '3rd-party controller session create must return 200');
      assert.strictEqual(thirdPartyCtrlRes.body.session.amount, 1);
      assert.strictEqual(thirdPartyCtrlRes.body.session.mode, 'subscription');

      const ctrlDirectOrder = mockRes();
      await CheckoutApiController.createDirectOrder(
        { params: { id: thirdPartyCtrlRes.body.sessionId }, body: { currency: 'INR', amount: 1 }, headers: {} } as any,
        ctrlDirectOrder
      );
      assert.strictEqual(ctrlDirectOrder.statusCode, 200);
      assert.strictEqual(ctrlDirectOrder.body.data.checkoutMode, 'subscription_autopay');

      const ctrlSubSig = crypto
        .createHmac('sha256', BYOG_KEY_SEC)
        .update(`pay_ctrl_1|${ctrlDirectOrder.body.data.subscriptionId}`)
        .digest('hex');
      const ctrlVerifyRes = mockRes();
      await CheckoutApiController.verifyDirectPayment(
        {
          params: { id: thirdPartyCtrlRes.body.sessionId },
          body: {
            razorpay_subscription_id: ctrlDirectOrder.body.data.subscriptionId,
            razorpay_payment_id: 'pay_ctrl_1',
            razorpay_signature: ctrlSubSig,
          },
        } as any,
        ctrlVerifyRes
      );
      assert.strictEqual(ctrlVerifyRes.statusCode, 200);
      assert.strictEqual(ctrlVerifyRes.body.data.subscriptionStatus, 'TRIALING');

      const internalRes = mockRes();
      await CheckoutApiController.createCheckoutSession(
        {
          user: { id: 'usr_internal_1' },
          headers: { origin: 'https://180core.cloud', host: 'api.180core.cloud' },
          socket: { remoteAddress: '127.0.0.1' },
          body: {
            appId: mockApp.id,
            mode: 'subscription',
            planId: 'trimqa_internal_pro',
            billingInterval: 'MONTHLY',
            trialDays: 1,
            setupAmount: 1,
            recurringAmount: 499,
            currency: 'INR',
            title: 'Trimqa Internal Pro',
          },
        } as any,
        internalRes
      );
      assert.strictEqual(internalRes.statusCode, 200);
      assert.strictEqual(internalRes.body.session.amount, 1, 'Internal cookie path must create ₹1 trial session');
      assert.strictEqual(internalRes.body.session.mode, 'subscription');
      const statusRes = mockRes();
      await CheckoutApiController.checkSessionStatus(
        { params: { id: raceSess.sessionId } } as any,
        statusRes
      );
      assert.strictEqual(statusRes.statusCode, 200);
      assert.strictEqual(statusRes.body.mode, 'subscription');
      assert.strictEqual(statusRes.body.razorpaySubscriptionId, raceOrder.subscriptionId);
      assert.strictEqual(statusRes.body.subscriptionStatus, 'ACTIVE');
      console.log('✓ QA 8: BYOG webhook HMAC, tamper rejection (400), internal path, status endpoint & BYOG cancel auth verified');

      // ── 9. Developer SDK Client Verification (Sovereign180PayClient) ─────────
      const { Sovereign180PayClient } = require('../../../../identity-sdk/src/pay-server');
      const sdkCalls: Array<{ url: string; body: any }> = [];
      const origFetch = global.fetch;
      (global as any).fetch = async (url: string, init: any) => {
        sdkCalls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
        return { json: async () => ({ success: true, sessionId: 'sess_sdk_1', checkoutUrl: 'https://pay.vaishora.com/checkout/sess_sdk_1' }) };
      };
      try {
        const sdk = new Sovereign180PayClient({
          clientId: 'client_dev_1',
          clientSecret: 'sec_dev_1',
          baseUrl: 'https://api.180core.cloud',
        });
        await sdk.checkout.createSession({
          mode: 'subscription',
          planId: 'pro',
          billingInterval: 'MONTHLY',
          trialDays: 1,
          setupAmount: 1,
          recurringAmount: 499,
          currency: 'INR',
          title: 'Trimqa Pro',
        });
        await sdk.subscriptions.createOrUpdatePlan({
          planCode: 'pro',
          name: 'Pro Plan',
          amount: 499,
          currency: 'INR',
          interval: 'MONTHLY',
          trialDays: 1,
        });
        await sdk.subscriptions.cancel('sub_123', 'Customer requested');
        assert.strictEqual(sdkCalls[0].url, 'https://api.180core.cloud/api/v1/checkout/sessions');
        assert.strictEqual(sdkCalls[0].body.setupAmount, 1);
        assert.strictEqual(sdkCalls[0].body.recurringAmount, 499);
        assert.strictEqual(sdkCalls[0].body.trialDays, 1);
        assert.strictEqual(sdkCalls[1].url, 'https://api.180core.cloud/api/v1/subscriptions/plans');
        assert.strictEqual(sdkCalls[2].url, 'https://api.180core.cloud/api/v1/subscriptions/sub_123/cancel');
      } finally {
        (global as any).fetch = origFetch;
      }
      console.log('✓ QA 9: Sovereign180PayClient server SDK checkout & subscription helpers verified');

      console.log('ALL 9 PRINCIPAL QA STRESS & REGRESSION CHECKS PASSED!');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  } finally {
    restore();
  }
}

runStressAndRegressionSuite().catch((err) => {
  console.error('STRESS/REGRESSION TEST FAILED:', err);
  process.exit(1);
});
