'use strict';

import { Request, Response } from 'express';
import os from 'os';
import { CheckoutService, CouponService, GeoPricingService, WebhookDispatcherService, IdentityWalletService, RazorpaySubscriptionService, StripeSubscriptionService } from '@workspace/payment-provider';
import { developersPrisma as prisma } from '@workspace/db-180core';
import { bloomRegistry } from '../lib/bloom-registry';

function getLocalLanIp(): string | undefined {
  if (process.env.NODE_ENV === 'production') return undefined;
  try {
    const nets = os.networkInterfaces();
    const candidates: string[] = [];
    for (const ifaceList of Object.values(nets)) {
      if (!ifaceList) continue;
      for (const iface of ifaceList) {
        if (iface.family === 'IPv4' && !iface.internal && iface.address) {
          candidates.push(iface.address);
        }
      }
    }
    return (
      candidates.find((ip) => ip.startsWith('192.168.')) ||
      candidates.find((ip) => ip.startsWith('10.')) ||
      candidates[0]
    );
  } catch {
    return undefined;
  }
}

/**
 * Authorizes first-party 180 Core platform origins and hosted payment links.
 * Platform origins (localhost:3009/3008/3000, *.180.app, *.180core.cloud, etc.)
 * are internal platform surfaces and are ALWAYS whitelisted across all merchant applications.
 */
export function isAuthorizedPlatformOrigin(
  cleanOrigin: string,
  appName?: string,
  sessionMetadata?: any
): boolean {
  if (!cleanOrigin) return true;

  // 1. First-party hosted payment link checkouts are always authorized
  if (
    sessionMetadata?.paymentLinkId ||
    sessionMetadata?.paymentLinkSlug ||
    sessionMetadata?.isPaymentLink ||
    sessionMetadata?.source === 'PAYMENT_LINK'
  ) {
    return true;
  }

  // 2. Platform master application
  if (appName === '180 Core') return true;

  // 3. Local development origins for 180 Core ecosystem (Profile, Devs, Landing, API, and LAN IPs in non-prod)
  if (
    cleanOrigin.startsWith('http://localhost:') ||
    cleanOrigin.startsWith('https://localhost:') ||
    cleanOrigin.startsWith('http://127.0.0.1:') ||
    cleanOrigin.startsWith('https://127.0.0.1:') ||
    (process.env.NODE_ENV !== 'production' && /^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(cleanOrigin))
  ) {
    return true;
  }

  // 3b. Dynamic Admin-configured active payment domain
  const activePaymentDomain = CheckoutService.getCachedPaymentDomain();
  if (
    activePaymentDomain &&
    (cleanOrigin === `https://${activePaymentDomain}` || cleanOrigin === `http://${activePaymentDomain}`)
  ) {
    return true;
  }

  // 4. Configured platform origins in environment
  const envOrigins = (process.env.CORE_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().toLowerCase().replace(/\/$/, ''))
    .filter(Boolean);
  if (envOrigins.includes(cleanOrigin)) return true;

  // 5. Official production & staging ecosystem domains
  const platformSuffixes = [
    '180core.cloud',
    '180.app',
    '180profile.com',
    '180pay.com',
    '180developers.com',
    'vaishora.com',
    '.vercel.app',
  ];
  if (platformSuffixes.some((s) => cleanOrigin.endsWith(s) || cleanOrigin.includes(`.${s}`))) {
    return true;
  }

  return false;
}

export class CheckoutApiController {
  /**
   * GET /api/v1/checkout/platform-domain
   * Public endpoint returning the active Admin-configured payment domain for Payment Links & Checkout URLs.
   */
  static async getPlatformDomain(_req: Request, res: Response) {
    try {
      const publicBase = await CheckoutService.resolvePaymentPublicBase();
      const paymentDomain = CheckoutService.getCachedPaymentDomain() || publicBase.replace(/^https?:\/\//i, '');
      return res.status(200).json({
        success: true,
        paymentDomain,
        publicBase,
      });
    } catch (err: any) {
      const envPublic = (
        process.env.PAY_PUBLIC_URL ||
        process.env.PAY_FRONTEND_URL ||
        process.env.NEXT_PUBLIC_PAY_URL ||
        process.env.PUBLIC_URL ||
        'https://pay.vaishora.com'
      ).replace(/\/+$/, '');
      return res.status(200).json({
        success: true,
        paymentDomain: envPublic.replace(/^https?:\/\//i, ''),
        publicBase: envPublic,
      });
    }
  }

  /**
   * POST /api/v1/checkout/sessions
   * 3rd-Party Developer API or Authenticated User checkout initiation
   */
  static async createCheckoutSession(req: Request, res: Response) {
    try {
      const {
        amount,
        currency = 'INR',
        title,
        description,
        returnUrl,
        cancelUrl,
        metadata,
        couponCode,
        displayMode,
      } = req.body;

      const requestedMode = req.body.mode === 'subscription' ? 'subscription' : 'payment';
      const requestedPlanCode =
        req.body.planCode ||
        req.body.plan_code ||
        req.body.planId ||
        req.body.plan_id ||
        metadata?.planCode ||
        metadata?.planId;
      const requestedInterval =
        req.body.billingInterval ||
        req.body.billing_interval ||
        req.body.interval ||
        metadata?.billingInterval ||
        metadata?.interval;
      const requestedIntervalCount =
        req.body.intervalCount ??
        req.body.interval_count ??
        metadata?.intervalCount;
      const requestedQuantity =
        req.body.quantity ??
        req.body.seats ??
        metadata?.quantity;
      const requestedTrialDays =
        req.body.trialDays ??
        req.body.trial_days ??
        req.body.trialPeriodDays ??
        metadata?.trialDays;
      const requestedSetupAmount =
        req.body.setupAmount ??
        req.body.setup_amount ??
        req.body.authAmount ??
        req.body.auth_amount ??
        req.body.trialAmount ??
        req.body.initialAmount ??
        metadata?.setupAmount;
      const requestedRecurringAmount =
        req.body.recurringAmount ??
        req.body.recurring_amount ??
        req.body.planAmount ??
        metadata?.recurringAmount;
      const requestedTotalCount =
        req.body.totalCount ??
        req.body.total_count ??
        metadata?.totalCount;
      const requestedCustomerEmail =
        req.body.customerEmail ||
        req.body.customer_email ||
        metadata?.customerEmail;
      const requestedPaymentSource =
        req.body.paymentSource ||
        req.body.payment_source;

      const headerAuth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      const clientId =
        req.body.clientId ||
        req.body.client_id ||
        (req.headers['x-client-id'] as string) ||
        (req.headers['x-180-client-id'] as string);
      let clientSecret =
        req.body.clientSecret ||
        req.body.client_secret ||
        (req.headers['x-client-secret'] as string) ||
        (req.headers['x-180-client-secret'] as string);

      if (!clientSecret && headerAuth && headerAuth.startsWith('180_sec_')) {
        clientSecret = headerAuth;
      }

      const smallestUnit =
        req.body.amountInCents ||
        req.body.amount_in_cents ||
        req.body.amountInPaise ||
        req.body.amount_in_paise;

      const normalizedConfig = CheckoutService.normalizeSubscriptionSessionConfig({
        mode: requestedMode,
        amount: smallestUnit && (!amount || Number(amount) <= 0) ? Number(smallestUnit) / 100 : Number(amount ?? 0),
        currency: currency || 'INR',
        planCode: requestedPlanCode ? String(requestedPlanCode) : undefined,
        billingInterval: requestedInterval ? String(requestedInterval) : undefined,
        intervalCount: requestedIntervalCount,
        trialDays: requestedTrialDays,
        setupAmount: requestedSetupAmount,
        recurringAmount: requestedRecurringAmount,
        totalCount: requestedTotalCount,
        quantity: requestedQuantity,
        customerEmail: requestedCustomerEmail,
        paymentSource: requestedPaymentSource,
        metadata,
      });

      const parsedAmount = normalizedConfig.upfrontAmount;
      const parsedRecurringNum = normalizedConfig.recurringAmount;
      const parsedSetupNum = normalizedConfig.upfrontAmount;

      const effectiveReturnUrl = returnUrl || req.body.return_url || req.body.redirectUrl || req.body.redirect_uri;
      const effectiveCancelUrl = cancelUrl || req.body.cancel_url;
      const effectiveTitle = title || req.body.productName || req.body.name || '180 Pay Sovereign Checkout';
      const effectiveMetadata = {
        ...(metadata || {}),
        orderId: req.body.orderId || req.body.order_id || metadata?.orderId || metadata?.order_id,
      };

      // If client credentials provided, use standard 3rd-party developer flow
      if (clientId && clientSecret) {
        const session = await CheckoutService.createSession({
          clientId,
          clientSecret,
          amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
          currency,
          title: effectiveTitle,
          description,
          returnUrl: effectiveReturnUrl,
          cancelUrl: effectiveCancelUrl,
          metadata: effectiveMetadata,
          mode: requestedMode,
          planCode: requestedPlanCode ? String(requestedPlanCode) : undefined,
          billingInterval: requestedInterval ? String(requestedInterval) : undefined,
          intervalCount: normalizedConfig.intervalCount,
          trialDays: requestedTrialDays !== undefined ? Number(requestedTrialDays) : undefined,
          setupAmount: !Number.isNaN(parsedSetupNum) ? parsedSetupNum : undefined,
          recurringAmount: parsedRecurringNum > 0 ? parsedRecurringNum : undefined,
          totalCount: requestedTotalCount !== undefined ? Number(requestedTotalCount) : undefined,
          quantity: normalizedConfig.quantity,
          customerEmail: requestedCustomerEmail ? String(requestedCustomerEmail) : undefined,
          paymentSource: requestedPaymentSource,
        });

        // If couponCode was passed, attempt application (with O(1) Bloom Filter negative-lookup fast path)
        if (couponCode && normalizedConfig.upfrontAmount > 0) {
          try {
            const rawOrigin = req.headers.origin || req.headers.referer || '';
            const app = bloomRegistry.mightContainClientId(clientId)
              ? await prisma.oAuthApp.findUnique({ where: { clientId }, select: { id: true } })
              : null;
            if (app && bloomRegistry.mightContainCoupon(app.id, String(couponCode))) {
              const validation = await CouponService.validateCoupon({
                appId: app.id,
                code: String(couponCode),
                orderAmount: normalizedConfig.upfrontAmount,
                orderCurrency: normalizedConfig.currency,
                origin: typeof rawOrigin === 'string' ? rawOrigin : '',
              });
              if (validation.valid) {
                await prisma.checkoutSession.update({
                  where: { id: session.sessionId },
                  data: {
                    originalAmount: normalizedConfig.upfrontAmount,
                    amount: validation.finalAmount,
                    couponId: validation.couponId || null,
                    couponCode: validation.code,
                    discountAmount: validation.discountAmount,
                    displayMode: displayMode || 'bottom_sheet',
                  },
                });
                session.amount = validation.finalAmount;
              }
            }
          } catch (couponErr: any) {
            console.warn('[createCheckoutSession] Coupon validation warning:', couponErr.message);
          }
        }

        return res.status(200).json({
          success: true,
          sessionId: session.sessionId,
          session: {
            id: session.sessionId,
            amount: session.amount,
            currency: session.currency,
            mode: session.mode,
            planId: session.planId,
            expiresAt: session.expiresAt,
          },
          data: session,
          checkoutUrl: session.checkoutUrl,
        });
      }

      // If clientId was provided but clientSecret is missing, reject immediately
      if (clientId && !clientSecret) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: client_secret (or Authorization: Bearer <secret>) is required to create a checkout session.',
        });
      }

      // Otherwise, create session under first-party / authenticated app context or custom domain host
      const userId = (req as any).user?.id || null;
      const reqHost = (req.headers.host || '').toLowerCase().split(':')[0];
      
      let app = null;
      if (reqHost && !reqHost.includes('180core.cloud') && !reqHost.includes('localhost') && !reqHost.includes('127.0.0.1')) {
        app = await prisma.oAuthApp.findFirst({
          where: { customPayDomain: reqHost, isActive: true },
        });
      }

      const requestedAppId = req.body.appId || req.body.clientId;
      const isInternalOrigin = req.headers.origin && (
        String(req.headers.origin).includes('180core.cloud')
      );
      if (!app && requestedAppId && (userId || isInternalOrigin)) {
        app = await prisma.oAuthApp.findFirst({
          where: {
            OR: [
              { id: String(requestedAppId) },
              { clientId: String(requestedAppId) },
            ],
            isActive: true,
          },
        });
      }

      if (!app && (userId || isInternalOrigin)) {
        const targetClientId = process.env.CORE_CLIENT_ID || process.env.NEXT_PUBLIC_180_CLIENT_ID || '';
        if (targetClientId) {
          app = await prisma.oAuthApp.findFirst({
            where: {
              OR: [
                { clientId: targetClientId },
                { id: targetClientId },
              ],
              isActive: true,
            },
          });
        }
      }

      if (!app) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized: Valid API credentials (client_id and client_secret) are required to create a checkout session.',
        });
      }

      // Security Validation: Check Allowed Web Origins (CORS)
      const rawOrigin = (req.headers.origin as string) || (req.headers.referer ? (() => {
        try { return new URL(req.headers.referer as string).origin; } catch (_) { return ''; }
      })() : '');
      const cleanOrigin = rawOrigin ? rawOrigin.toLowerCase().replace(/\/$/, '') : '';

      if (cleanOrigin && app.allowedOrigins && app.allowedOrigins.length > 0) {
        const isOriginAllowed = app.allowedOrigins.some((ao: string) => {
          const cleanAo = ao.trim().toLowerCase().replace(/\/$/, '');
          return cleanAo === '*' || cleanAo === cleanOrigin;
        }) || (app.redirectUris && app.redirectUris.some((ru: string) => {
          try {
            return new URL(ru).origin.toLowerCase() === cleanOrigin;
          } catch (_) {
            return false;
          }
        }));
        const isPlatform = isAuthorizedPlatformOrigin(cleanOrigin, app.name, metadata);

        if (!isOriginAllowed && !isPlatform) {
          return res.status(403).json({
            success: false,
            error: 'forbidden_origin',
            message: `Origin '${rawOrigin}' is not authorized to create checkout sessions for application '${app.name}'.`,
            details: {
              type: 'ORIGIN_NOT_ALLOWED',
              origin: rawOrigin,
              appName: app.name,
              clientId: app.clientId,
              allowedOrigins: app.allowedOrigins,
              registeredUris: app.redirectUris || [],
              hint: `Add '${rawOrigin}' to Allowed Web Origins (CORS) in Project Settings.`,
            },
          });
        }
      }

      // Security Validation: Check effectiveReturnUrl against OAuth 2.0 Redirect URIs
      if (effectiveReturnUrl && app.redirectUris && app.redirectUris.length > 0) {
        const targetUrl = String(effectiveReturnUrl).trim();
        const isReturnUrlAllowed = app.redirectUris.some((ru: string) => {
          const registered = ru.trim();
          if (registered === '*') return true;
          if (registered.toLowerCase() === targetUrl.toLowerCase()) return true;
          try {
            const regParsed = new URL(registered);
            const targetParsed = new URL(targetUrl);
            return regParsed.origin.toLowerCase() === targetParsed.origin.toLowerCase() &&
                   regParsed.pathname === targetParsed.pathname;
          } catch (_) {
            // Support custom app URI schemes like socialstudio://oauth-callback or ayuhand://payment/callback
            if (registered.includes('://') && targetUrl.includes('://')) {
              const regScheme = registered.split('://')[0].toLowerCase();
              const targetScheme = targetUrl.split('://')[0].toLowerCase();
              return regScheme === targetScheme;
            }
            return false;
          }
        });

        if (!isReturnUrlAllowed) {
          return res.status(400).json({
            success: false,
            error: 'invalid_redirect_uri',
            message: `The returnUrl '${effectiveReturnUrl}' is not in the allowed redirect URIs for application '${app.name}'.`,
            details: {
              type: 'REDIRECT_URI_MISMATCH',
              returnUrl: effectiveReturnUrl,
              registeredUris: app.redirectUris,
              hint: `Add '${effectiveReturnUrl}' to OAuth 2.0 Redirect URIs in Project Settings.`,
            },
          });
        }
      }

      let finalAmount = normalizedConfig.upfrontAmount;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;
      let discountAmount = 0;

      if (couponCode) {
        const rawOrigin = req.headers.origin || req.headers.referer || '';
        const validation = await CouponService.validateCoupon({
          appId: app.id,
          code: String(couponCode),
          orderAmount: normalizedConfig.upfrontAmount,
          orderCurrency: normalizedConfig.currency,
          origin: typeof rawOrigin === 'string' ? rawOrigin : '',
        });
        if (validation.valid) {
          finalAmount = validation.finalAmount;
          appliedCouponId = validation.couponId || null;
          appliedCouponCode = validation.code;
          discountAmount = validation.discountAmount;
        }
      }

      let internalPlanId: string | null = null;
      if (normalizedConfig.mode === 'subscription' && normalizedConfig.planCode) {
        const foundPlan = await (prisma as any).subscriptionPlan
          .findUnique({
            where: {
              appId_planCode: {
                appId: app.id,
                planCode: normalizedConfig.planCode,
              },
            },
          })
          .catch(() => null);
        if (foundPlan) {
          internalPlanId = foundPlan.id;
        } else if (normalizedConfig.recurringAmount > 0) {
          const createdPlan = await (prisma as any).subscriptionPlan
            .create({
              data: {
                appId: app.id,
                planCode: normalizedConfig.planCode,
                name: effectiveTitle,
                description: description || '',
                amount: normalizedConfig.recurringAmount,
                currency: normalizedConfig.currency,
                interval: normalizedConfig.billingInterval,
                trialDays: normalizedConfig.trialDays,
                isActive: true,
              },
            })
            .catch(() => null);
          if (createdPlan) internalPlanId = createdPlan.id;
        }
      }

      const internalSubMeta =
        normalizedConfig.mode === 'subscription'
          ? {
              isSubscription: true,
              autopay: normalizedConfig.paymentSource !== 'WALLET',
              planCode: normalizedConfig.planCode || undefined,
              planId: internalPlanId || undefined,
              interval: normalizedConfig.billingInterval,
              intervalCount: normalizedConfig.intervalCount,
              intervalLabel: normalizedConfig.intervalLabel,
              quantity: normalizedConfig.quantity,
              unitAmount: normalizedConfig.unitRecurringAmount,
              trialDays: normalizedConfig.trialDays,
              setupAmount: normalizedConfig.upfrontAmount,
              upfrontAmount: normalizedConfig.upfrontAmount,
              recurringAmount: normalizedConfig.recurringAmount,
              planAmount: normalizedConfig.recurringAmount,
              totalCount: normalizedConfig.totalCount,
              nextChargeAt:
                normalizedConfig.trialDays > 0
                  ? new Date(Date.now() + normalizedConfig.trialDays * 24 * 60 * 60 * 1000).toISOString()
                  : undefined,
              customerEmail: normalizedConfig.customerEmail,
              paymentSource: normalizedConfig.paymentSource,
            }
          : {};

      // Extract client network and device fingerprint for session deduplication
      const rawIp =
        req.headers['x-forwarded-for'] ||
        req.headers['x-real-ip'] ||
        req.socket?.remoteAddress ||
        req.ip ||
        '127.0.0.1';
      const ip = Array.isArray(rawIp) ? rawIp[0] : String(rawIp).split(',')[0].trim();
      const userAgent = (req.headers['user-agent'] as string) || '';
      const clientSessionId = metadata?.clientSessionId || (req.headers['x-client-session-id'] as string) || null;

      // Look up recent active PENDING sessions for this app (last 30 minutes)
      const recentPendingSessions = await prisma.checkoutSession.findMany({
        where: {
          appId: app.id,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
          createdAt: { gt: new Date(Date.now() - 30 * 60 * 1000) },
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
        orderBy: { createdAt: 'desc' },
        take: 25,
      });

      let existingCheckoutSession = null;
      if (clientSessionId) {
        existingCheckoutSession = recentPendingSessions.find((s) => {
          const m = (s.metadata as any) || {};
          return m.clientSessionId === clientSessionId;
        });
      }

      // If no explicit clientSessionId match, check rapid duplicate (< 60s) for same amount and IP
      if (!existingCheckoutSession) {
        existingCheckoutSession = recentPendingSessions.find((s) => {
          const m = (s.metadata as any) || {};
          const isRecent = Date.now() - new Date(s.createdAt).getTime() < 60 * 1000;
          const sameAmount = Math.abs(s.amount - finalAmount) < 0.01;
          const sameIp = !ip || !m.ip || m.ip === ip;
          return isRecent && sameAmount && sameIp;
        });
      }

      let checkoutSession;
      if (existingCheckoutSession) {
        const existingMeta = (existingCheckoutSession.metadata as any) || {};
        const mergedMeta = {
          ...existingMeta,
          ...(metadata || {}),
          ...internalSubMeta,
          ip: ip || existingMeta.ip,
          userAgent: userAgent || existingMeta.userAgent,
          clientSessionId: clientSessionId || existingMeta.clientSessionId,
          lastReopenedAt: new Date().toISOString(),
        };

        checkoutSession = await prisma.checkoutSession.update({
          where: { id: existingCheckoutSession.id },
          data: {
            amount: finalAmount,
            originalAmount: normalizedConfig.upfrontAmount,
            discountAmount,
            couponId: appliedCouponId,
            couponCode: appliedCouponCode,
            mode: normalizedConfig.mode,
            planId: internalPlanId,
            billingInterval: normalizedConfig.mode === 'subscription' ? normalizedConfig.billingInterval : null,
            title: title || existingCheckoutSession.title,
            description: description !== undefined ? description : existingCheckoutSession.description,
            metadata: mergedMeta,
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
      } else {
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
        const mergedMeta = {
          ...(metadata || {}),
          ...internalSubMeta,
          ip,
          userAgent,
          clientSessionId: clientSessionId || undefined,
        };

        checkoutSession = await prisma.checkoutSession.create({
          data: {
            appId: app.id,
            amount: finalAmount,
            originalAmount: normalizedConfig.upfrontAmount,
            discountAmount,
            couponId: appliedCouponId,
            couponCode: appliedCouponCode,
            displayMode: displayMode || (app as any).payDesktopDefault || 'bottom_sheet',
            currency: normalizedConfig.currency,
            status: 'PENDING',
            mode: normalizedConfig.mode,
            planId: internalPlanId,
            billingInterval: normalizedConfig.mode === 'subscription' ? normalizedConfig.billingInterval : null,
            title: title || '180 Pay Sovereign Checkout',
            description: description || '',
            returnUrl: effectiveReturnUrl || '',
            cancelUrl: effectiveCancelUrl || '',
            metadata: mergedMeta,
            expiresAt,
            userId,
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
      }

      const checkoutBase = await CheckoutService.resolvePaymentPublicBase();
      const sessionData = {
        success: true,
        sessionId: checkoutSession.id,
        amount: checkoutSession.amount,
        originalAmount: checkoutSession.originalAmount,
        discountAmount: checkoutSession.discountAmount,
        couponCode: checkoutSession.couponCode,
        currency: checkoutSession.currency,
        expiresAt: checkoutSession.expiresAt,
        checkoutUrl: `${checkoutBase}/checkout/${checkoutSession.id}`,
      };

      return res.status(200).json({
        success: true,
        sessionId: checkoutSession.id,
        session: checkoutSession,
        data: sessionData,
        checkoutUrl: sessionData.checkoutUrl,
      });
    } catch (err: any) {
      console.error('[CheckoutApiController:createCheckoutSession] Error:', err);
      const isAuthError =
        err.message?.toLowerCase().includes('secret') ||
        err.message?.toLowerCase().includes('credentials') ||
        err.message?.toLowerCase().includes('unauthorized');
      const statusCode = isAuthError ? 401 : 400;
      return res.status(statusCode).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/checkout/sessions/:id
   * Public endpoint for the popup checkout UI
   */
  static async getCheckoutSession(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const clientSessionId = (req.query.clientSessionId as string) || (req.headers['x-client-session-id'] as string) || (req.headers['x-180-client-session-id'] as string);
      const rawOrigin = (req.headers.origin as string) || (req.headers.referer ? (() => {
        try { return new URL(req.headers.referer as string).origin; } catch (_) { return ''; }
      })() : '');
      const fallbackData = {
        amount: req.query.amount !== undefined ? Number(req.query.amount) : undefined,
        currency: (req.query.currency as string) || undefined,
        mode: (req.query.mode as string) || undefined,
        planCode: (req.query.planCode as string) || (req.query.plan as string) || (req.query.planId as string) || undefined,
        billingInterval: (req.query.billingInterval as string) || (req.query.interval as string) || undefined,
        intervalCount: req.query.intervalCount !== undefined ? Number(req.query.intervalCount) : undefined,
        quantity: req.query.quantity !== undefined ? Number(req.query.quantity) : undefined,
        trialDays: req.query.trialDays !== undefined ? Number(req.query.trialDays) : undefined,
        setupAmount: req.query.setupAmount !== undefined ? Number(req.query.setupAmount) : undefined,
        recurringAmount: req.query.recurringAmount !== undefined ? Number(req.query.recurringAmount) : undefined,
        totalCount: req.query.totalCount !== undefined ? Number(req.query.totalCount) : undefined,
        paymentSource: (req.query.paymentSource as string) || undefined,
        customerEmail: (req.query.customerEmail as string) || undefined,
        title: (req.query.title as string) || undefined,
        description: (req.query.description as string) || undefined,
        appId: (req.query.appId as string) || (req.query.app_id as string) || (req.query.clientId as string) || (req.query.client_id as string) || undefined,
        returnUrl: (req.query.returnUrl as string) || (req.query.return_url as string) || undefined,
        cancelUrl: (req.query.cancelUrl as string) || (req.query.cancel_url as string) || undefined,
        metadata: req.query.metadata ? (typeof req.query.metadata === 'string' ? (() => { try { return JSON.parse(req.query.metadata as string); } catch (_) { return {}; } })() : req.query.metadata) : undefined,
        origin: rawOrigin || undefined,
      };
      const session = await CheckoutService.getSession(id, fallbackData, { clientSessionId, skipReconcile: true });
      if (!session) {
        return res.status(404).json({ success: false, error: 'Checkout session not found or expired.' });
      }

      // Security Validation: Strict Domain Whitelisting for 180 Pay
      const cleanOrigin = rawOrigin ? rawOrigin.toLowerCase().replace(/\/$/, '') : '';

      if (cleanOrigin && session.appId) {
        const app = (session.app && session.app.allowedOrigins !== undefined) ? session.app : await prisma.oAuthApp.findUnique({
          where: { id: session.appId },
          select: {
            id: true,
            name: true,
            clientId: true,
            allowedOrigins: true,
            redirectUris: true,
          },
        });

        if (app && app.allowedOrigins && app.allowedOrigins.length > 0) {
          const isAllowed = app.allowedOrigins.some((ao: string) => {
            const cleanAo = ao.trim().toLowerCase().replace(/\/$/, '');
            return cleanAo === '*' || cleanAo === cleanOrigin;
          }) || (app.redirectUris && app.redirectUris.some((ru: string) => {
            try {
              return new URL(ru).origin.toLowerCase() === cleanOrigin;
            } catch (_) {
              return false;
            }
          }));

          const isPlatform = isAuthorizedPlatformOrigin(cleanOrigin, app.name, (session as any)?.metadata);
          if (!isAllowed && !isPlatform) {
            return res.status(403).json({
              success: false,
              error: 'forbidden_origin',
              message: `Origin '${rawOrigin}' is not authorized to load 180 Pay for application '${app.name}'.`,
              details: {
                type: 'ORIGIN_NOT_ALLOWED',
                origin: rawOrigin,
                appName: app.name,
                clientId: app.clientId,
                allowedOrigins: app.allowedOrigins,
                registeredUris: app.redirectUris || [],
                hint: `Add '${rawOrigin}' to Allowed Web Origins in Project Settings of '${app.name}'.`,
              },
            });
          }
        }
      }

      const lanIp = getLocalLanIp();
      return res.json({ success: true, session: { ...session, ...(lanIp ? { lanIp } : {}) }, data: { ...session, ...(lanIp ? { lanIp } : {}) } });
    } catch (err: any) {
      console.error('[CheckoutApiController:getCheckoutSession] Error:', err);
      return res.status(404).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/apply-coupon
   * Public endpoint called by 180 Pay modal to apply a coupon code
   */
  static async applyCoupon(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const rawCode = req.body.code || req.body.couponCode;
      const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
      const customerEmail = req.body.customerEmail || req.body.email;

      if (!code) {
        return res.status(400).json({ success: false, error: 'Coupon code is required' });
      }

      const session = await CheckoutService.getSession(id);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Checkout session not found' });
      }

      if (session.status !== 'PENDING') {
        return res.status(400).json({ success: false, error: 'Checkout session is not active' });
      }

      if (session.expiresAt < new Date()) {
        return res.status(400).json({ success: false, error: 'Checkout session has expired' });
      }

      const rawOrigin = req.headers.origin || req.headers.referer || '';
      const origin = typeof rawOrigin === 'string' ? rawOrigin : '';

      // Platform canonical base currency is ALWAYS strictly USD
      const sessionCurrency = String(session.currency || 'USD').toUpperCase();
      let sessionBaseAmount = session.originalAmount && session.originalAmount > 0 ? session.originalAmount : session.amount;

      // Auto-heal Developer sessions if corrupted or compounded
      if (session.id.startsWith('sess_dev_')) {
        const isPro = session.id.includes('_pro_');
        sessionBaseAmount = isPro ? 5.0 : 2.0;
      }

      const clientRequestedCurrency = req.body.currency ? String(req.body.currency).toUpperCase() : sessionCurrency;
      const clientOrderAmount = typeof req.body.orderAmount === 'number' && req.body.orderAmount > 0 ? req.body.orderAmount : null;

      if (sessionBaseAmount <= 0) {
        return res.status(200).json({
          success: false,
          error: 'Coupons cannot be applied to a ₹0 free-trial AutoPay authorization.',
        });
      }

      // 1. ALWAYS validate the coupon against the REAL platform base currency and REAL base amount server-side!
      const sessionMeta = (session.metadata as any) || {};
      const validation = await CouponService.validateCoupon({
        appId: session.appId,
        linkId: sessionMeta.paymentLinkId || (req.body as any).linkId || undefined,
        linkSlug: sessionMeta.paymentLinkSlug || (req.body as any).linkSlug || undefined,
        code: String(code),
        orderAmount: sessionBaseAmount,
        orderCurrency: sessionCurrency,
        customerEmail: customerEmail ? String(customerEmail) : undefined,
        origin,
        planId: session.planId || undefined,
      });

      if (!validation.valid) {
        return res.status(200).json({
          success: false,
          error: validation.error,
          reasonCode: validation.reasonCode,
        });
      }

      // 2. Canonical base discount and final amounts strictly in session currency (USD)
      const is100PercentOff = validation.discountType === 'PERCENTAGE' && validation.discountValue >= 100;
      const baseDiscountAmount = is100PercentOff ? sessionBaseAmount : validation.discountAmount;
      const baseFinalAmount = is100PercentOff ? 0 : Math.max(0, Math.round((sessionBaseAmount - baseDiscountAmount) * 100) / 100);

      // 3. Display amounts converted for client active view
      let displayDiscountAmount = baseDiscountAmount;
      let displayFinalAmount = baseFinalAmount;

      if (is100PercentOff) {
        const clientBaseTotal = clientOrderAmount && clientOrderAmount > 0
          ? clientOrderAmount
          : GeoPricingService.convertCurrency(sessionBaseAmount, sessionCurrency, clientRequestedCurrency);
        displayDiscountAmount = clientBaseTotal;
        displayFinalAmount = 0;
      } else if (clientRequestedCurrency !== sessionCurrency) {
        if (clientOrderAmount && clientOrderAmount > 0 && sessionBaseAmount > 0) {
          const discountRatio = Math.min(1, baseDiscountAmount / sessionBaseAmount);
          displayDiscountAmount = Math.round(clientOrderAmount * discountRatio * 100) / 100;
          displayFinalAmount = Math.max(0, Math.round((clientOrderAmount - displayDiscountAmount) * 100) / 100);
        } else {
          displayDiscountAmount = GeoPricingService.convertCurrency(baseDiscountAmount, sessionCurrency, clientRequestedCurrency);
          displayFinalAmount = GeoPricingService.convertCurrency(baseFinalAmount, sessionCurrency, clientRequestedCurrency);
        }
      }

      const updated = await prisma.checkoutSession.update({
        where: { id: session.id },
        data: {
          originalAmount: sessionBaseAmount,
          amount: baseFinalAmount,
          currency: sessionCurrency,
          couponId: validation.couponId || null,
          couponCode: validation.code,
          discountAmount: baseDiscountAmount,
          metadata: {
            ...((session.metadata as any) || {}),
            appliedCurrency: clientRequestedCurrency,
            couponOrderCurrency: clientRequestedCurrency,
            couponDiscountInOrderCurrency: displayDiscountAmount,
            couponFinalInOrderCurrency: displayFinalAmount,
            couponDiscountBaseUSD: baseDiscountAmount,
            couponFinalBaseUSD: baseFinalAmount,
            razorpayOrderId: null,
            razorpayAmountPaise: null,
            razorpayCurrency: null,
          },
        },
        include: { app: true },
      });

      return res.status(200).json({
        success: true,
        session: updated,
        discountAmount: displayDiscountAmount,
        finalAmount: displayFinalAmount,
        discountAmountUSD: baseDiscountAmount,
        finalAmountUSD: baseFinalAmount,
        currency: clientRequestedCurrency,
        code: validation.code,
      });
    } catch (err: any) {
      console.error('[CheckoutApiController:applyCoupon] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/remove-coupon
   * Remove any applied coupon from session
   */
  static async removeCoupon(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const session = await CheckoutService.getSession(id);

      if (!session) {
        return res.status(404).json({ success: false, error: 'Checkout session not found' });
      }

      if (session.status !== 'PENDING') {
        return res.status(400).json({ success: false, error: 'Checkout session is not active' });
      }

      let revertedAmount = session.originalAmount && session.originalAmount > 0 ? session.originalAmount : session.amount;
      const sessionCurrency = String(session.currency || 'USD').toUpperCase();

      if (session.id.startsWith('sess_dev_')) {
        const isPro = session.id.includes('_pro_');
        revertedAmount = isPro ? 5.0 : 2.0;
      }

      const updated = await prisma.checkoutSession.update({
        where: { id: session.id },
        data: {
          originalAmount: revertedAmount,
          amount: revertedAmount,
          currency: sessionCurrency,
          couponId: null,
          couponCode: null,
          discountAmount: 0,
          metadata: {
            ...((session.metadata as any) || {}),
            appliedCurrency: null,
            couponOrderCurrency: null,
            couponDiscountInOrderCurrency: 0,
            couponFinalInOrderCurrency: revertedAmount,
            couponDiscountBaseUSD: 0,
            couponFinalBaseUSD: revertedAmount,
            razorpayOrderId: null,
            razorpayAmountPaise: null,
            razorpayCurrency: null,
          },
        },
        include: { app: true },
      });

      return res.status(200).json({
        success: true,
        session: updated,
      });
    } catch (err: any) {
      console.error('[CheckoutApiController:removeCoupon] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/pay
   * Authenticated user authorizes and completes 1-click payment
   */
  static async payCheckoutSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, error: 'Authentication required' });
      }

      const id = String(req.params.id);
      const result = await CheckoutService.processPayment(id, userId);

      // Redeem coupon if attached
      const session = await prisma.checkoutSession.findUnique({ where: { id } });
      if (session && session.couponId) {
        try {
          const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
          await CouponService.redeemCouponAtomic({
            couponId: session.couponId,
            sessionId: session.id,
            customerEmail: user?.email || userId,
            discountApplied: session.discountAmount || 0,
          });

          WebhookDispatcherService.dispatchEvent(session.appId, {
            event: 'coupon.redeemed',
            data: {
              couponId: session.couponId,
              code: session.couponCode,
              discountAmount: session.discountAmount,
              sessionId: session.id,
              customerEmail: user?.email || userId,
            },
          }).catch((err) => console.warn('[CheckoutApiController] Webhook dispatch error:', err.message));
        } catch (couponErr: any) {
          console.warn('[CheckoutApiController:payCheckoutSession] Coupon redemption warning:', couponErr.message);
        }
      }

      return res.json({ success: true, data: result });
    } catch (err: any) {
      console.error('[CheckoutApiController:payCheckoutSession] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/direct-order
   * Generate gateway order for direct guest/card/UPI checkout without requiring wallet login
   */
  static async createDirectOrder(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const { currency, amount, title, description, appId, metadata, returnUrl, cancelUrl } = req.body || {};
      const rawOrigin = (req.headers.origin as string) || (req.headers.referer ? (() => {
        try { return new URL(req.headers.referer as string).origin; } catch (_) { return ''; }
      })() : '');
      const order = await CheckoutService.createDirectOrder(id, {
        targetCurrency: currency,
        targetAmount: typeof amount === 'number' ? amount : undefined,
        title,
        description,
        appId,
        metadata,
        returnUrl,
        cancelUrl,
        origin: rawOrigin || undefined,
      });
      const lanIp = getLocalLanIp();
      const orderWithLan = lanIp ? { ...order, lanIp } : order;
      return res.json({ success: true, ...orderWithLan, data: orderWithLan });
    } catch (err: any) {
      console.error('[CheckoutApiController:createDirectOrder] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/direct-verify
   * Cryptographically verify gateway signature and capture payment
   */
  static async verifyDirectPayment(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const orderId = req.body.orderId || req.body.order_id || req.body.razorpay_order_id;
      const subscriptionId =
        req.body.subscriptionId ||
        req.body.subscription_id ||
        req.body.razorpay_subscription_id;
      const paymentId = req.body.paymentId || req.body.payment_id || req.body.razorpay_payment_id;
      const signature = req.body.signature || req.body.razorpay_signature;

      if ((!orderId && !subscriptionId) || !paymentId || !signature) {
        return res.status(400).json({
          success: false,
          error: 'Missing payment verification credentials (orderId or subscriptionId, paymentId, signature)',
        });
      }

      const result = await CheckoutService.verifyDirectPayment({
        sessionId: id,
        orderId: orderId || subscriptionId,
        subscriptionId,
        paymentId,
        signature,
      });

      // Redeem coupon if attached
      const session = result.session || (await prisma.checkoutSession.findUnique({ where: { id } })) || (await CheckoutService.getSession(id).catch(() => null));
      if (session && session.couponId) {
        try {
          const customerEmail = (session.metadata as any)?.customerEmail || (session.metadata as any)?.email || session.id;
          await CouponService.redeemCouponAtomic({
            couponId: session.couponId,
            sessionId: session.id,
            customerEmail: String(customerEmail),
            discountApplied: session.discountAmount || 0,
          });

          WebhookDispatcherService.dispatchEvent(session.appId, {
            event: 'coupon.redeemed',
            data: {
              couponId: session.couponId,
              code: session.couponCode,
              discountAmount: session.discountAmount,
              sessionId: session.id,
              customerEmail: String(customerEmail),
            },
          }).catch((err) => console.warn('[CheckoutApiController] Webhook dispatch error:', err.message));
        } catch (couponErr: any) {
          console.warn('[CheckoutApiController:verifyDirectPayment] Coupon redemption warning:', couponErr.message);
        }
      }

      return res.json({ success: true, ...result, data: result });
    } catch (err: any) {
      console.error('[CheckoutApiController:verifyDirectPayment] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/auto-verify
   * Automatically captures and verifies direct native UPI payment without manual customer typing
   */
  static async autoVerifyDirectUpi(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const { approvalRefNo, responseCode, status, txnRef, payerVpa, rawPayload } = req.body || {};

      const result = await CheckoutService.autoVerifyDirectUpiPayment({
        sessionId: id,
        approvalRefNo,
        responseCode,
        status,
        txnRef,
        payerVpa,
        rawPayload,
      });

      return res.json({ success: true, ...result, data: result });
    } catch (err: any) {
      console.error('[CheckoutApiController:autoVerifyDirectUpi] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/upi-bank-webhook
   * Unified Bank Credit Alert Ingestion (Method A: Bank Email Forwarder, Method B: Android Notification Listener).
   */
  static async ingestUpiBankWebhook(req: Request, res: Response) {
    try {
      const secret = String(
        req.headers['x-180-bank-secret'] ||
        req.body?.secret ||
        req.query?.secret ||
        ''
      ).trim();

      const appId = String(
        req.body?.appId ||
        req.body?.clientId ||
        req.query?.appId ||
        ''
      ).trim();

      const { amount, utr, note, rawText, text, body, message, payerVpa } = req.body || {};
      const combinedRawText = rawText || text || body || message || undefined;

      const result = await CheckoutService.ingestBankCreditWebhook({
        appId,
        secret,
        amount: typeof amount === 'number' ? amount : amount ? Number(amount) : undefined,
        utr: utr ? String(utr) : undefined,
        note: note ? String(note) : undefined,
        rawText: combinedRawText ? String(combinedRawText) : undefined,
        payerVpa: payerVpa ? String(payerVpa) : undefined,
      });

      return res.json({ ...result, data: result });
    } catch (err: any) {
      const statusCode = err.message?.startsWith('Unauthorized') ? 401 : 400;
      console.warn('[CheckoutApiController:ingestUpiBankWebhook] Rejected:', err.message);
      return res.status(statusCode).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/direct-pay
   * POST /api/oauth/checkout/sessions/:id/direct-pay
   * Directly executes and captures payment inside the 180 Pay pop-up/bottom sheet
   * without launching secondary Razorpay popup dialogs.
   */
  static async executeDirectPayment(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const { paymentMethod, customerEmail, customerPhone, upiId } = req.body || {};
      const userId = (req as any).user?.id || undefined;

      const result = await CheckoutService.executeDirectPayment({
        sessionId: id,
        paymentMethod: paymentMethod || '180_PAY',
        customerEmail,
        customerPhone,
        upiId,
        userId,
      });

      // Redeem coupon if attached
      const session = await prisma.checkoutSession.findUnique({ where: { id } });
      if (session && session.couponId) {
        try {
          const email = customerEmail || (session.metadata as any)?.customerEmail || (session.metadata as any)?.email || session.id;
          await CouponService.redeemCouponAtomic({
            couponId: session.couponId,
            sessionId: session.id,
            customerEmail: String(email),
            discountApplied: session.discountAmount || 0,
          });

          WebhookDispatcherService.dispatchEvent(session.appId, {
            event: 'coupon.redeemed',
            data: {
              couponId: session.couponId,
              code: session.couponCode,
              discountAmount: session.discountAmount,
              sessionId: session.id,
              customerEmail: String(email),
            },
          }).catch((err) => console.warn('[CheckoutApiController] Webhook dispatch error:', err.message));
        } catch (couponErr: any) {
          console.warn('[CheckoutApiController:executeDirectPayment] Coupon redemption warning:', couponErr.message);
        }
      }

      return res.json({ success: true, ...result, data: result });
    } catch (err: any) {
      console.error('[CheckoutApiController:executeDirectPayment] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/sessions/:id/track-event
   * Track checkout behavioral events (e.g. DRAWER_OPENED, GATEWAY_OPENED, GATEWAY_DISMISSED)
   */
  static async trackEvent(req: Request, res: Response) {
    try {
      const id = String(req.params.id);
      const { event, language, userAgent, screen, clientSessionId } = req.body || {};

      const rawIp =
        req.headers['x-forwarded-for'] ||
        req.headers['x-real-ip'] ||
        req.socket?.remoteAddress ||
        req.ip ||
        '127.0.0.1';
      const ip = Array.isArray(rawIp) ? rawIp[0] : String(rawIp).split(',')[0].trim();

      const session = await prisma.checkoutSession.findUnique({ where: { id } });
      if (!session) {
        return res.status(200).json({ success: true, ignored: true });
      }

      const existingMeta = (session.metadata as any) || {};
      const updatedMeta = {
        ...existingMeta,
        ip: existingMeta.ip || ip,
        userAgent: userAgent || req.headers['user-agent'] || existingMeta.userAgent,
        language: language || (typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'].split(',')[0] : 'en-US') || existingMeta.language,
        screen: screen || existingMeta.screen,
      };

      if (clientSessionId) {
        updatedMeta.clientSessionId = clientSessionId;
      }

      if (event === 'GATEWAY_DISMISSED') {
        updatedMeta.gatewayDismissed = true;
        updatedMeta.gatewayDismissedAt = new Date().toISOString();
        updatedMeta.lifecycleStage = 'GATEWAY_ABANDONED';
      } else if (event === 'GATEWAY_OPENED') {
        updatedMeta.gatewayInvoked = true;
        updatedMeta.gatewayInvokedAt = new Date().toISOString();
        updatedMeta.lifecycleStage = 'GATEWAY_ATTEMPTED';
      } else if (event === 'DRAWER_OPENED') {
        updatedMeta.drawerOpenedAt = updatedMeta.drawerOpenedAt || new Date().toISOString();
      }

      await prisma.checkoutSession.update({
        where: { id: session.id },
        data: {
          metadata: updatedMeta,
          updatedAt: new Date(),
        },
      });

      return res.json({ success: true, metadata: updatedMeta });
    } catch (err: any) {
      console.warn('[CheckoutApiController:trackEvent] Error:', err.message);
      return res.status(200).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/checkout/methods
   * GET /api/v1/checkout/sessions/:id/methods
   * Fetches supported gateway payment methods and live banks dynamically from Razorpay/Stripe
   */
  static async getPaymentMethods(req: Request, res: Response) {
    try {
      const sessionId = req.params.id ? String(req.params.id) : undefined;
      let app: any = null;
      let currency = (req.query.currency as string) || 'INR';

      if (sessionId && sessionId !== 'default') {
        const session = await prisma.checkoutSession.findUnique({
          where: { id: sessionId },
          include: { app: true },
        });
        if (session) {
          app = session.app;
          currency = session.currency || currency;
        }
      }

      const country = (req.query.country as string) || (req.headers['cf-ipcountry'] as string) || undefined;
      const methods = await CheckoutService.getPaymentMethods(app, currency, country);

      return res.json({ success: true, data: methods });
    } catch (err: any) {
      console.error('[CheckoutApiController:getPaymentMethods] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/checkout/webhook
   * Server-to-server Razorpay asynchronous webhook for checkout sessions
   */
  static async handleWebhook(req: Request, res: Response) {
    try {
      // Branch 0: Stripe webhooks (when Stripe-Signature header is present)
      const stripeSig = req.headers['stripe-signature'] as string;
      if (stripeSig) {
        const stripeObj = req.body?.data?.object;
        const rawBody = (req as any).rawBody || JSON.stringify(req.body);
        const stripeAppId = stripeObj?.metadata?.appId;
        let stripeApp: any = null;
        if (stripeAppId) {
          stripeApp = await prisma.oAuthApp.findUnique({ where: { id: String(stripeAppId) } }).catch(() => null);
        }
        const stripeSecrets = [
          stripeApp?.customGatewayWebhookSecret,
          process.env.STRIPE_WEBHOOK_SECRET,
        ].filter(Boolean) as string[];

        if (stripeSecrets.length > 0 && !stripeSecrets.some((s) => StripeSubscriptionService.verifyStripeWebhookSignature(rawBody, stripeSig, s))) {
          return res.status(400).json({ error: 'Invalid Stripe webhook signature' });
        }

        const stripeResult = await StripeSubscriptionService.handleStripeSubscriptionWebhook(req.body);
        return res.json({ status: 'ok', event: req.body?.type, success: true, stripeResult });
      }

      const crypto = require('crypto');
      const signature = req.headers['x-razorpay-signature'] as string;
      if (!signature) {
        console.warn('[CheckoutWebhook] Webhook rejected: missing x-razorpay-signature header');
        return res.status(401).json({ error: 'Missing x-razorpay-signature header' });
      }

      const paymentNotes = req.body?.payload?.payment?.entity?.notes || {};
      const subNotes = req.body?.payload?.subscription?.entity?.notes || {};
      const orderNotes = req.body?.payload?.order?.entity?.notes || {};
      const candidateAppId = paymentNotes.appId || subNotes.appId || orderNotes.appId;
      const candidateSessionId =
        paymentNotes.sessionId || paymentNotes.session_id ||
        subNotes.sessionId || subNotes.session_id ||
        orderNotes.sessionId || orderNotes.session_id;
      const candidateSubId =
        req.body?.payload?.subscription?.entity?.id ||
        req.body?.payload?.payment?.entity?.subscription_id;

      let matchedApp: any = null;
      if (candidateAppId) {
        matchedApp = await prisma.oAuthApp.findUnique({ where: { id: String(candidateAppId) } }).catch(() => null);
      } else if (candidateSessionId) {
        const s = await prisma.checkoutSession.findUnique({
          where: { id: String(candidateSessionId) },
          include: { app: true },
        }).catch(() => null);
        matchedApp = s?.app || null;
      } else if (candidateSubId) {
        const rs = await (prisma as any).recurringSubscription.findFirst({
          where: { razorpaySubscriptionId: String(candidateSubId) },
          include: { app: true },
        }).catch(() => null);
        matchedApp = rs?.app || null;
      }

      const candidateSecrets = [
        matchedApp?.customGatewayWebhookSecret,
        matchedApp?.customGatewaySecret,
        process.env.RAZORPAY_WEBHOOK_SECRET,
        process.env.CORE_WEBHOOK_SECRET,
        process.env.RAZORPAY_KEY_SECRET,
      ].filter(Boolean) as string[];

      if (candidateSecrets.length === 0) {
        console.warn('[CheckoutWebhook] Webhook rejected: no webhook secret configured on platform');
        return res.status(500).json({ error: 'Webhook secret not configured' });
      }

      const rawBody = (req as any).rawBody;
      let isValid = false;

      for (const secret of candidateSecrets) {
        if (rawBody && Buffer.isBuffer(rawBody)) {
          const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
          const expectedBuf = Buffer.from(expected, 'utf-8');
          const signatureBuf = Buffer.from(signature, 'utf-8');
          if (expectedBuf.length === signatureBuf.length && crypto.timingSafeEqual(expectedBuf, signatureBuf)) {
            isValid = true;
            break;
          }
        }
        const bodyStr = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
        const expectedStr = crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');
        const expectedBuf = Buffer.from(expectedStr, 'utf-8');
        const signatureBuf = Buffer.from(signature, 'utf-8');
        if (expectedBuf.length === signatureBuf.length && crypto.timingSafeEqual(expectedBuf, signatureBuf)) {
          isValid = true;
          break;
        }
      }

      if (!isValid) {
        console.warn('[CheckoutWebhook] Invalid signature received from Razorpay. Checked secrets count:', candidateSecrets.length);
        return res.status(400).json({ error: 'Invalid webhook signature' });
      }

      const event = req.body.event;
      console.log(`[CheckoutWebhook] Received Razorpay event: ${event}`);

      if (
        event === 'payment.captured' ||
        event === 'payment.authorized' ||
        event === 'order.paid'
      ) {
        let payment = req.body.payload?.payment?.entity;
        let order = req.body.payload?.order?.entity;
        let orderId = payment?.order_id || order?.id;
        let paymentId = payment?.id;
        const notes = payment?.notes || order?.notes || {};
        let sessionId = notes.sessionId || notes.session_id;

        // If order.paid event came without payment entity, fetch order payments from Razorpay
        if (orderId && !paymentId) {
          try {
            const { keyId, keySecret } = CheckoutService.resolveGatewayConfig(matchedApp);
            if (keyId && keySecret) {
              const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
              const axios = require('axios');
              const rzpRes = await axios.get(`https://api.razorpay.com/v1/orders/${orderId}/payments`, {
                headers: { Authorization: `Basic ${auth}` },
                timeout: 5000,
              });
              const items = rzpRes.data?.items || [];
              const captured = items.find((p: any) => p.status === 'captured' || p.status === 'authorized');
              if (captured) {
                paymentId = captured.id;
                payment = captured;
              }
            }
          } catch (fetchErr: any) {
            console.warn('[CheckoutWebhook] Could not fetch payments for order:', fetchErr.message);
          }
        }

        // If sessionId was not in notes, locate session from database by razorpayOrderId or receipt
        if (!sessionId && orderId) {
          const matchingSession = await prisma.checkoutSession.findFirst({
            where: {
              status: { in: ['PENDING', 'EXPIRED'] },
              metadata: {
                path: ['razorpayOrderId'],
                equals: orderId,
              },
            },
          });
          if (matchingSession) {
            sessionId = matchingSession.id;
          } else {
            const receipt = order?.receipt;
            if (receipt && receipt.startsWith('cs_')) {
              const rawHex = receipt.replace('cs_', '');
              const receiptSession = await prisma.checkoutSession.findFirst({
                where: {
                  OR: [
                    { id: rawHex },
                    { id: { startsWith: rawHex.slice(0, 8) } },
                  ],
                },
              });
              if (receiptSession) {
                sessionId = receiptSession.id;
              }
            }
          }
        }

        if (sessionId && paymentId) {
          console.log(`[CheckoutWebhook] Capturing session ${sessionId} for payment ${paymentId}`);
          await CheckoutService.captureFromVerifiedWebhook({
            sessionId,
            orderId: orderId || payment?.subscription_id || `ord_${Date.now()}`,
            subscriptionId: payment?.subscription_id || undefined,
            paymentId,
          }).catch((e: any) => console.log('[CheckoutWebhook] captureFromVerifiedWebhook warning:', e.message));

          // Run full reconciliation to guarantee link views, purchases count, and wallet credits are persisted
          await CheckoutService.reconcileSession(sessionId)
            .catch((e: any) => console.log('[CheckoutWebhook] reconcileSession warning:', e.message));
        }

        // Also handle wallet topups if routed to this webhook
        const userId = notes.userId;
        const amountInr = (payment?.amount || 0) / 100;
        if (userId && paymentId && amountInr > 0 && !sessionId) {
          await IdentityWalletService.verifyAndCreditTopup(
            userId,
            orderId || `ord_${Date.now()}`,
            paymentId,
            signature || '',
            amountInr,
            true
          ).catch((e: any) => console.log('[CheckoutWebhook] Processed wallet topup:', e.message));
        }
      } else if (event === 'payment.failed') {
        const payment = req.body.payload?.payment?.entity;
        const notes = payment?.notes || {};
        const sessionId = notes.sessionId || notes.session_id;
        if (sessionId) {
          console.log(`[CheckoutWebhook] Payment failed for session ${sessionId}:`, payment?.error_description);
          const current = await prisma.checkoutSession.findUnique({ where: { id: sessionId } });
          if (current && current.status === 'PENDING') {
            await prisma.checkoutSession.update({
              where: { id: sessionId },
              data: {
                metadata: {
                  ...((current.metadata as any) || {}),
                  lastPaymentError: payment?.error_description || payment?.error_reason || 'Payment failed',
                  failedAt: new Date().toISOString(),
                },
              },
            }).catch(() => {});
          }
        }
      } else if (event && typeof event === 'string' && event.startsWith('subscription.')) {
        const subscriptionResult = await RazorpaySubscriptionService.handleRazorpaySubscriptionWebhook(req.body);
        return res.json({ status: 'ok', event, success: true, subscriptionResult });
      }

      return res.json({ status: 'ok', event, success: true });
    } catch (err: any) {
      console.error('[CheckoutApiController:handleWebhook] Error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * GET /api/v1/checkout/sessions/:id/status
   * Live status check of payment capture (polls Razorpay API directly)
   */
  static async checkSessionStatus(req: Request, res: Response) {
    try {
      const id = String(req.params.id);

      // Actively reconcile from Razorpay / Stripe gateway if session is not already CAPTURED
      try {
        await CheckoutService.reconcileSession(id);
      } catch (recErr: any) {
        // Non-blocking log: session might not yet have a payment attempt
      }

      const session = await CheckoutService.getSession(id);
      const isPaid = session.status === 'CAPTURED';
      const meta = (session.metadata as any) || {};
      let subscriptionId = meta.subscriptionId || undefined;
      let subscriptionStatus = meta.subscriptionStatus || undefined;
      const razorpaySubscriptionId = meta.razorpaySubscriptionId || undefined;

      if (session.mode === 'subscription' && razorpaySubscriptionId && !subscriptionId) {
        const sub = await (prisma as any).recurringSubscription
          .findFirst({
            where: { razorpaySubscriptionId },
            select: { id: true, status: true },
          })
          .catch(() => null);
        if (sub) {
          subscriptionId = sub.id;
          subscriptionStatus = sub.status;
        }
      }

      return res.json({
        success: true,
        status: session.status,
        isPaid,
        mode: session.mode,
        subscriptionId,
        razorpaySubscriptionId,
        subscriptionStatus,
        transactionId: meta.paymentId || meta.transactionId,
        fulfillment: meta.fulfillment,
        returnUrl: session.returnUrl,
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }
}

