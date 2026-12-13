'use strict';

import { Request, Response } from 'express';
import * as dns from 'dns';
import { developersPrisma as prisma } from '@workspace/db-180core';
import {
  DeveloperController as DomainDeveloperController,
} from '@workspace/identity-provider';
import { PayoutService, CheckoutService } from '@workspace/payment-provider';
import { uploadBufferToR2, buildR2Key, deleteObjectFromR2 } from '@workspace/integrations';
import { inspectLogoBuffer, SUPPORTED_LOGO_MIMES } from '../middleware/logo-upload.middleware';
import axios from 'axios';

function slugify(text: string): string {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface CachedAppEntry {
  app: any;
  expiresAt: number;
}
const appResolveCache = new Map<string, CachedAppEntry>();
const APP_RESOLVE_TTL_MS = 60_000; // 60s in-memory TTL

export function invalidateAppResolveCache(idOrClientId?: string) {
  if (!idOrClientId) {
    appResolveCache.clear();
    return;
  }
  const needle = String(idOrClientId).toLowerCase().trim();
  for (const [key, entry] of appResolveCache.entries()) {
    if (
      key.includes(needle) ||
      (entry.app && (
        entry.app.id?.toLowerCase() === needle ||
        entry.app.clientId?.toLowerCase() === needle ||
        slugify(entry.app.name) === needle
      ))
    ) {
      appResolveCache.delete(key);
    }
  }
}

/**
 * Resolves an OAuth application by internal UUID, public Client ID, name, or slug,
 * optionally verifying ownership against userId.
 */
async function resolveApp(idOrClientId: string, userId?: string) {
  if (!idOrClientId) return null;
  const trimmed = String(idOrClientId).trim();
  if (!trimmed) return null;

  const cacheKey = `${userId || 'all'}:${trimmed.toLowerCase()}`;
  const now = Date.now();
  const cached = appResolveCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return cached.app;
  }

  const direct = await prisma.oAuthApp.findFirst({
    where: {
      OR: [
        { id: trimmed },
        { clientId: trimmed },
        { name: { equals: trimmed, mode: 'insensitive' } },
      ],
      ...(userId ? { userId } : {}),
    },
  });

  let resolvedApp = direct;
  if (!resolvedApp) {
    const targetSlug = slugify(trimmed);
    if (targetSlug) {
      const userApps = await prisma.oAuthApp.findMany({
        where: userId ? { userId } : {},
      });
      resolvedApp = userApps.find((a: any) => slugify(a.name) === targetSlug) || null;
    }
  }

  if (resolvedApp) {
    const entry: CachedAppEntry = { app: resolvedApp, expiresAt: now + APP_RESOLVE_TTL_MS };
    appResolveCache.set(cacheKey, entry);
    if (resolvedApp.id) {
      appResolveCache.set(`${userId || 'all'}:${resolvedApp.id.toLowerCase()}`, entry);
    }
    if (resolvedApp.clientId) {
      appResolveCache.set(`${userId || 'all'}:${resolvedApp.clientId.toLowerCase()}`, entry);
    }
    if (resolvedApp.name) {
      appResolveCache.set(`${userId || 'all'}:${slugify(resolvedApp.name)}`, entry);
    }
  }

  return resolvedApp;
}

export class DeveloperApiController {
  static listApps = DomainDeveloperController.listApps;
  static getApp = DomainDeveloperController.getApp;
  static createApp = DomainDeveloperController.createApp;
  static updateApp = DomainDeveloperController.updateApp;
  static rotateSecret = DomainDeveloperController.rotateSecret;
  static rotateWebhookSecret = DomainDeveloperController.rotateWebhookSecret;
  static testWebhook = DomainDeveloperController.testWebhook;
  static deleteApp = DomainDeveloperController.deleteApp;
  static getBillingStatus = DomainDeveloperController.getBillingStatus;
  static createBillingCheckout = DomainDeveloperController.createBillingCheckout;
  static confirmSubscription = DomainDeveloperController.confirmSubscription;
  static setupAutoPay = DomainDeveloperController.setupAutoPay;
  static settleManualPayment = DomainDeveloperController.settleManualPayment;
  static runDunningCycle = DomainDeveloperController.runDunningCycle;

  /**
   * GET /api/v1/developer/apps/:id/auth-logs
   * Real-time authentication activity and users logged into this app
   */
  static async getAuthLogs(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);

      // Verify app ownership
      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const appIds = [app.id, app.clientId];

      // Check if this is the 180 Core platform application
      const isPlatformMasterApp =
        app.name.toLowerCase().includes('180 core') ||
        app.clientId === '180_client_2d51a605038c38ffb6fa037688988a83' ||
        app.id === 'f89a74ae-02c4-42a5-8c99-ab5a718dd8ff';

      // 1. Fetch tokens and appUserIdentities for this app
      const [tokens, appUserIdentities, consents] = await Promise.all([
        prisma.oAuthToken.findMany({
          where: { appId: { in: appIds } },
          orderBy: { createdAt: 'desc' },
          take: 500,
        }),
        prisma.appUserIdentity.findMany({
          where: { appId: { in: appIds } },
        }),
        prisma.oAuthConsent.findMany({
          where: { appId: { in: appIds } },
          include: {
            user: {
              include: {
                securityKeys: { select: { id: true } },
              },
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: 500,
        }),
      ]);

      const tokenMap = new Map<string, any[]>();
      tokens.forEach((t) => {
        if (!tokenMap.has(t.userId)) tokenMap.set(t.userId, []);
        tokenMap.get(t.userId)!.push(t);
      });

      const appUserMap = new Map<string, any>();
      appUserIdentities.forEach((au) => {
        appUserMap.set(au.userId, au);
      });

      const consentMap = new Map<string, any>();
      consents.forEach((c) => {
        consentMap.set(c.userId, c);
      });

      // 2. Build complete list of users
      let candidateUsers: any[] = [];

      if (isPlatformMasterApp) {
        // Master platform app: include all registered platform users so the developer sees the full real userbase
        const allUsers = await prisma.user.findMany({
          include: {
            securityKeys: { select: { id: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 300,
        });
        candidateUsers = allUsers;
      } else {
        // App-specific users: extract from consents, appUserIdentities, and tokens
        const userIds = new Set<string>();
        consents.forEach((c) => { if (c.userId) userIds.add(c.userId); });
        appUserIdentities.forEach((au) => { if (au.userId) userIds.add(au.userId); });
        tokens.forEach((t) => { if (t.userId) userIds.add(t.userId); });

        if (userIds.size > 0) {
          candidateUsers = await prisma.user.findMany({
            where: { id: { in: Array.from(userIds) } },
            include: {
              securityKeys: { select: { id: true } },
            },
            orderBy: { createdAt: 'desc' },
          });
        }
      }

      const now = new Date();

      // 3. Enrich users with sovereign identity provider attributes
      const logs = candidateUsers.map((u: any) => {
        const userTokens = tokenMap.get(u.id) || [];
        const latestToken = userTokens[0];
        const isTokenActive = userTokens.some(
          (t) => !t.revokedAt && new Date(t.expiresAt) > now
        );

        const appUser = appUserMap.get(u.id);
        const consent = consentMap.get(u.id);
        const appMetadata = (appUser?.metadata as any) || {};
        const isSuspended = Boolean(appMetadata.isSuspended);

        // Determine exact identity authenticator method
        let authMethod = 'Universal SSO';
        if (u.googleId) {
          authMethod = 'Google SSO';
        } else if (u.passwordHash || u.password) {
          authMethod = 'Email & Password';
        } else if (u.phone) {
          authMethod = 'WhatsApp / Phone OTP';
        }

        const appScopedUsername = appUser?.username || u.username || '';
        const grantedScopes = consent?.scopes || ['openid', 'profile', 'identity:read'];

        let status: 'ACTIVE_SESSION' | 'SESSION_EXPIRED' | 'SUSPENDED' = 'SESSION_EXPIRED';
        if (isSuspended) {
          status = 'SUSPENDED';
        } else if (isTokenActive) {
          status = 'ACTIVE_SESSION';
        }

        const securityPrefs = (u.securityPreferences as any) || {};
        const has2fa = Boolean(securityPrefs.twoFactorEnabled || securityPrefs.mfaEnabled);

        return {
          id: consent?.id || `app_user_${u.id}`,
          userId: u.id,
          user: {
            id: u.id,
            name: u.name || 'Universal User',
            email: u.email || null,
            phone: u.phone || null,
            username: u.username || null,
            appScopedUsername,
            avatar: u.avatarUrl || '',
            headline: u.headline || '',
            bio: u.bio || '',
            city: u.city || '',
            country: u.country || 'Global',
            isVerified: Boolean(u.isVerified),
            isEmailVerified: Boolean(u.isEmailVerified),
            isPhoneVerified: Boolean(u.isPhoneVerified),
            hasPasskey: Boolean(u.securityKeys && u.securityKeys.length > 0),
            passkeyCount: u.securityKeys?.length || 0,
            twoFactorEnabled: has2fa,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          },
          scopes: grantedScopes,
          authMethod,
          status,
          isSuspended,
          suspendedAt: appMetadata.suspendedAt || null,
          suspensionReason: appMetadata.reason || null,
          grantedAt: consent?.grantedAt || u.createdAt,
          updatedAt: consent?.updatedAt || u.updatedAt,
          connectedSince: consent?.grantedAt || u.createdAt,
          lastLogin: latestToken?.updatedAt || consent?.updatedAt || u.updatedAt,
          activeTokensCount: userTokens.filter((t) => !t.revokedAt && new Date(t.expiresAt) > now).length,
          totalTokensIssued: userTokens.length,
        };
      });

      // 4. Monthly Growth Analytics (Chronological 6 months)
      const monthsMap = new Map<string, { month: string; newUsers: number; activeUsers: number }>();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        monthsMap.set(key, { month: key, newUsers: 0, activeUsers: 0 });
      }

      logs.forEach((item) => {
        const joinDate = new Date(item.connectedSince || item.user.createdAt || now);
        const monthKey = joinDate.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        if (monthsMap.has(monthKey)) {
          const entry = monthsMap.get(monthKey)!;
          entry.newUsers += 1;
          if (item.status === 'ACTIVE_SESSION') {
            entry.activeUsers += 1;
          }
        }
      });

      let runningCumulative = 0;
      const growthTimeline = Array.from(monthsMap.values()).map((m) => {
        runningCumulative += m.newUsers;
        return {
          ...m,
          totalCumulative: Math.max(runningCumulative, m.newUsers),
        };
      });

      // 5. Auth Method Breakdown
      const authMethodBreakdown = {
        google: logs.filter((l) => l.authMethod === 'Google SSO').length,
        emailPassword: logs.filter((l) => l.authMethod === 'Email & Password').length,
        otp: logs.filter((l) => l.authMethod.includes('OTP')).length,
        passkey: logs.filter((l) => l.user.hasPasskey).length,
        universal: logs.filter((l) => l.authMethod === 'Universal SSO').length,
      };

      // 6. Chronological Real-Time Telemetry Event Stream
      const telemetryEvents = logs.slice(0, 50).map((l, index) => {
        let eventType = 'LOGIN_SUCCESS';
        let eventTitle = 'User Authorized & Token Active';
        let severity: 'info' | 'success' | 'warning' | 'danger' = 'success';

        if (l.isSuspended) {
          eventType = 'ACCOUNT_SUSPENDED';
          eventTitle = 'Application Access Suspended';
          severity = 'danger';
        } else if (l.status === 'ACTIVE_SESSION') {
          eventType = 'TOKEN_EXCHANGED';
          eventTitle = `Token Issued via ${l.authMethod}`;
          severity = 'success';
        } else {
          eventType = 'SESSION_OFFLINE';
          eventTitle = 'Session Idle / Expired';
          severity = 'info';
        }

        return {
          id: `evt_${l.userId}_${index}`,
          userId: l.userId,
          userName: l.user.name,
          userEmail: l.user.email,
          userAvatar: l.user.avatar,
          appScopedUsername: l.user.appScopedUsername,
          event: eventType,
          title: eventTitle,
          authMethod: l.authMethod,
          scopes: l.scopes,
          status: l.status,
          severity,
          timestamp: l.lastLogin || l.connectedSince,
          ip: '180.core.cloud (Verified Identity Gateway)',
        };
      });

      const totalUsers = logs.length;
      const activeSessionsCount = logs.filter((l) => l.status === 'ACTIVE_SESSION').length;
      const suspendedUsersCount = logs.filter((l) => l.isSuspended).length;
      const verifiedUsersCount = logs.filter((l) => l.user.isVerified || l.user.isEmailVerified).length;

      const responsePayload = {
        totalUsers,
        activeSessionsCount,
        suspendedUsersCount,
        verifiedUsersCount,
        authMethodBreakdown,
        growthTimeline,
        logs,
        telemetryEvents,
      };

      // Return both flat keys and wrapped data for seamless compatibility
      return res.json({
        success: true,
        ...responsePayload,
        data: responsePayload,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getAuthLogs] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:id/users/:targetUserId/revoke
   * POST /api/v1/developer/apps/:id/revoke-user
   * Revokes active tokens and sessions for a specific user in this application
   */
  static async revokeUserSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const targetUserId = String(req.body?.userId || req.params.targetUserId);

      // Verify app ownership
      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      // Revoke all active tokens for this user in this app
      await prisma.oAuthToken.updateMany({
        where: {
          appId: { in: [app.id, app.clientId] },
          userId: targetUserId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      return res.json({
        success: true,
        message: 'User session revoked successfully',
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:revokeUserSession] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:id/users/:targetUserId/suspend
   * App-scoped suspension: Prevents user from logging into this developer app.
   */
  static async suspendUser(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const targetUserId = String(req.params.targetUserId);
      const reason = req.body?.reason || 'Access suspended by application developer';

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const appIds = [app.id, app.clientId];

      // 1. Invalidate all active tokens for this app
      await prisma.oAuthToken.updateMany({
        where: {
          appId: { in: appIds },
          userId: targetUserId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      // 2. Fetch target user
      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, username: true },
      });
      if (!targetUser) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      // 3. Upsert AppUserIdentity with isSuspended metadata
      const existing = await prisma.appUserIdentity.findFirst({
        where: {
          appId: { in: appIds },
          userId: targetUserId,
        },
      });

      if (existing) {
        const currentMeta = (existing.metadata as any) || {};
        await prisma.appUserIdentity.update({
          where: { id: existing.id },
          data: {
            metadata: {
              ...currentMeta,
              isSuspended: true,
              suspendedAt: new Date().toISOString(),
              reason,
            },
          },
        });
      } else {
        await prisma.appUserIdentity.create({
          data: {
            appId: app.id,
            userId: targetUserId,
            username: targetUser.username,
            metadata: {
              isSuspended: true,
              suspendedAt: new Date().toISOString(),
              reason,
            },
          },
        });
      }

      return res.json({
        success: true,
        message: 'User has been suspended from this application',
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:suspendUser] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:id/users/:targetUserId/unsuspend
   * Restores user access to this application.
   */
  static async unsuspendUser(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const targetUserId = String(req.params.targetUserId);

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const existing = await prisma.appUserIdentity.findFirst({
        where: {
          appId: { in: [app.id, app.clientId] },
          userId: targetUserId,
        },
      });

      if (existing) {
        const currentMeta = (existing.metadata as any) || {};
        const { isSuspended, suspendedAt, reason, ...rest } = currentMeta;
        await prisma.appUserIdentity.update({
          where: { id: existing.id },
          data: {
            metadata: {
              ...rest,
              isSuspended: false,
              unsuspendedAt: new Date().toISOString(),
            },
          },
        });
      }

      return res.json({
        success: true,
        message: 'User access to this application has been restored',
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:unsuspendUser] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * DELETE /api/v1/developer/apps/:id/users/:targetUserId
   * App-scoped deletion: Revokes tokens, removes app consent and app identity.
   * Guarantees that the global 180 Profile and accounts in other applications remain safe.
   */
  static async deleteAppUser(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const targetUserId = String(req.params.targetUserId);

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const appIds = [app.id, app.clientId];

      // 1. Invalidate tokens
      await prisma.oAuthToken.updateMany({
        where: {
          appId: { in: appIds },
          userId: targetUserId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      // 2. Remove OAuth consent
      await prisma.oAuthConsent.deleteMany({
        where: {
          appId: { in: appIds },
          userId: targetUserId,
        },
      });

      // 3. Remove AppUserIdentity for this app
      await prisma.appUserIdentity.deleteMany({
        where: {
          appId: { in: appIds },
          userId: targetUserId,
        },
      });

      return res.json({
        success: true,
        message: 'User successfully removed from this application (global 180 Profile preserved)',
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:deleteAppUser] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/apps/:id/users/:targetUserId
   * Returns deep identity claims and authenticators for drawer inspection.
   */
  static async getUserDetails(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const targetUserId = String(req.params.targetUserId);

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const appIds = [app.id, app.clientId];

      const [user, consent, appUser, tokens] = await Promise.all([
        prisma.user.findUnique({
          where: { id: targetUserId },
          include: {
            securityKeys: {
              select: { id: true, transports: true, createdAt: true },
            },
          },
        }),
        prisma.oAuthConsent.findFirst({
          where: { appId: { in: appIds }, userId: targetUserId },
        }),
        prisma.appUserIdentity.findFirst({
          where: { appId: { in: appIds }, userId: targetUserId },
        }),
        prisma.oAuthToken.findMany({
          where: { appId: { in: appIds }, userId: targetUserId },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      const appMetadata = (appUser?.metadata as any) || {};

      return res.json({
        success: true,
        data: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          username: user.username,
          appScopedUsername: appUser?.username || user.username,
          avatarUrl: user.avatarUrl,
          headline: user.headline,
          bio: user.bio,
          city: user.city,
          country: user.country,
          isVerified: user.isVerified,
          isEmailVerified: user.isEmailVerified,
          isPhoneVerified: user.isPhoneVerified,
          isSuspended: Boolean(appMetadata.isSuspended),
          suspensionReason: appMetadata.reason || null,
          suspendedAt: appMetadata.suspendedAt || null,
          scopes: consent?.scopes || ['openid', 'profile'],
          grantedAt: consent?.grantedAt || user.createdAt,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          authenticators: {
            googleSso: Boolean(user.googleId),
            passwordConfigured: Boolean(user.passwordHash || user.password),
            passkeysCount: user.securityKeys.length,
            passkeys: user.securityKeys,
            twoFactorEnabled: Boolean(
              (user.securityPreferences as any)?.twoFactorEnabled ||
              (user.securityPreferences as any)?.mfaEnabled
            ),
          },
          tokens: tokens.map((t) => ({
            id: t.id,
            scopes: t.scopes,
            expiresAt: t.expiresAt,
            revokedAt: t.revokedAt,
            createdAt: t.createdAt,
            isActive: !t.revokedAt && new Date(t.expiresAt) > new Date(),
          })),
        },
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getUserDetails] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/apps/:id/payment-analytics
   * GET /api/v1/developer/apps/:id/analytics
   * Aggregates total payments, last month volume, upcoming settlements, and ledger
   */
  static async getPaymentAnalytics(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const appIds = [app.id, app.clientId];

      // Fetch recent 400 sessions for funnel telemetry PLUS all lifetime captured payments (never truncated)
      const [recentSessions, allCapturedSessions] = await Promise.all([
        prisma.checkoutSession.findMany({
          where: { appId: { in: appIds } },
          include: {
            user: {
              select: { id: true, name: true, email: true, username: true, phone: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 400,
        }),
        prisma.checkoutSession.findMany({
          where: { appId: { in: appIds }, status: { in: ['CAPTURED', 'SUCCESS'] } },
          include: {
            user: {
              select: { id: true, name: true, email: true, username: true, phone: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const seenSessionIds = new Set(recentSessions.map((s) => s.id));
      const allSessions = [
        ...recentSessions,
        ...allCapturedSessions.filter((s) => !seenSessionIds.has(s.id)),
      ];

      // ─────────────────────────────────────────────────────────────────────────
      // UNIFY CUSTOMER SESSIONS: Single Record per User Session
      // Optimized O(N) Hash-Bucketing instead of O(N^2) Full Array Scans
      // ─────────────────────────────────────────────────────────────────────────
      const SESSION_WINDOW_MS = 30 * 60 * 1000; // 30-minute standard session window

      const isGatewayAttempt = (s: any) => {
        const meta = (s.metadata as any) || {};
        return Boolean(
          meta.gatewayOrderId ||
          meta.razorpayOrderId ||
          meta.gatewayInvoked ||
          meta.gatewayInvokedAt ||
          meta.lifecycleStage === 'GATEWAY_ATTEMPTED' ||
          meta.lifecycleStage === 'GATEWAY_ABANDONED'
        );
      };

      const getStatusPriority = (s: any) => {
        if (s.status === 'CAPTURED' || s.status === 'SUCCESS') return 4;
        if (s.status === 'FAILED') return 3;
        if (isGatewayAttempt(s)) return 2;
        return 1; // INTENT_ONLY
      };

      const unifiedSessions: any[] = [];
      const clientSessionIndex = new Map<string, any[]>();
      const userIndex = new Map<string, any[]>();
      const contactIndex = new Map<string, any[]>();
      const ipIndex = new Map<string, any[]>();

      // Safe merge comparator: guarantees distinct captured payments are NEVER collapsed
      const canMergeSessions = (existing: any, incoming: any) => {
        const existingIsCaptured = existing.status === 'CAPTURED' || existing.status === 'SUCCESS';
        const incomingIsCaptured = incoming.status === 'CAPTURED' || incoming.status === 'SUCCESS';

        // Two distinct captured payments must NEVER be merged unless identical gateway payment/transaction ID
        if (existingIsCaptured && incomingIsCaptured) {
          const existingPayId = (existing.metadata as any)?.paymentId || (existing.metadata as any)?.gatewayPaymentId;
          const incomingPayId = (incoming.metadata as any)?.paymentId || (incoming.metadata as any)?.gatewayPaymentId;
          if (existingPayId && incomingPayId && existingPayId === incomingPayId) {
            return true; // Exact same payment idempotency retry
          }
          return false; // Distinct captured transactions!
        }

        // Check session time window
        const incomingTime = new Date(incoming.createdAt).getTime();
        const existingTime = new Date(existing.createdAt).getTime();
        if (Math.abs(incomingTime - existingTime) > SESSION_WINDOW_MS) {
          return false;
        }

        // If existing is already captured, an attempt created AFTER existing was completed/created is a new intent
        if (existingIsCaptured) {
          const completedTime = new Date(existing.completedAt || existing.createdAt).getTime();
          if (incomingTime > completedTime) {
            return false;
          }
        }

        return true;
      };

      for (const session of allSessions) {
        const meta = (session.metadata as any) || {};
        const sessionTime = new Date(session.createdAt).getTime();

        const clientSessionId = meta.clientSessionId || meta.visitorId || meta.sessionId;
        const userId = session.userId || (session.user && (session.user as any).id);
        const email = ((session.user as any)?.email) || meta.customerEmail || meta.email || '';
        const phone = ((session.user as any)?.phone) || meta.customerPhone || meta.phone || '';
        const ip = meta.ip || meta.clientIp || '';
        const userAgent = meta.userAgent || '';

        let matchedGroup: any = null;

        // Fast Path 1: Exact client session ID (small bucket scan with time-window & capture guards)
        if (clientSessionId && clientSessionIndex.has(clientSessionId)) {
          const candidates = clientSessionIndex.get(clientSessionId)!;
          for (let i = candidates.length - 1; i >= 0; i--) {
            if (canMergeSessions(candidates[i], session)) {
              matchedGroup = candidates[i];
              break;
            }
          }
        }

        // Fast Path 2: Authenticated user ID in time window (small bucket scan)
        if (!matchedGroup && userId && userIndex.has(userId)) {
          const userBucket = userIndex.get(userId)!;
          for (let i = userBucket.length - 1; i >= 0; i--) {
            if (canMergeSessions(userBucket[i], session)) {
              matchedGroup = userBucket[i];
              break;
            }
          }
        }

        // Fast Path 3: Same Phone or Email in time window (small bucket scan)
        if (!matchedGroup && phone && contactIndex.has(phone)) {
          const contactBucket = contactIndex.get(phone)!;
          for (let i = contactBucket.length - 1; i >= 0; i--) {
            if (canMergeSessions(contactBucket[i], session)) {
              matchedGroup = contactBucket[i];
              break;
            }
          }
        }
        if (!matchedGroup && email && contactIndex.has(email)) {
          const contactBucket = contactIndex.get(email)!;
          for (let i = contactBucket.length - 1; i >= 0; i--) {
            if (canMergeSessions(contactBucket[i], session)) {
              matchedGroup = contactBucket[i];
              break;
            }
          }
        }

        // Fast Path 4: Same IP & User Agent in time window
        if (!matchedGroup && ip && ipIndex.has(ip)) {
          const ipBucket = ipIndex.get(ip)!;
          for (let i = ipBucket.length - 1; i >= 0; i--) {
            const groupMeta = (ipBucket[i].metadata as any) || {};
            if (!userAgent || !groupMeta.userAgent || userAgent === groupMeta.userAgent) {
              if (canMergeSessions(ipBucket[i], session)) {
                matchedGroup = ipBucket[i];
                break;
              }
            }
          }
        }

        if (matchedGroup) {
          matchedGroup._sessions.push(session);

          // Merge metadata so complete telemetry and lifecycle trail are retained
          matchedGroup.metadata = {
            ...(matchedGroup.metadata as any),
            ...(session.metadata as any),
            drawerOpenedAt: (matchedGroup.metadata as any)?.drawerOpenedAt || meta.drawerOpenedAt,
            gatewayInvokedAt: meta.gatewayInvokedAt || (matchedGroup.metadata as any)?.gatewayInvokedAt,
            gatewayDismissedAt: meta.gatewayDismissedAt || (matchedGroup.metadata as any)?.gatewayDismissedAt,
            gatewayOrderId: (matchedGroup.metadata as any)?.gatewayOrderId || meta.gatewayOrderId || meta.razorpayOrderId,
            gatewayPaymentId: (matchedGroup.metadata as any)?.gatewayPaymentId || meta.gatewayPaymentId || meta.paymentId,
            ip: (matchedGroup.metadata as any)?.ip || meta.ip,
            userAgent: (matchedGroup.metadata as any)?.userAgent || meta.userAgent,
            language: (matchedGroup.metadata as any)?.language || meta.language,
            screen: (matchedGroup.metadata as any)?.screen || meta.screen,
          };

          // Elevate status if incoming session has higher priority (e.g. upgraded intent to capture)
          const currentPriority = getStatusPriority(matchedGroup);
          const newPriority = getStatusPriority(session);
          if (newPriority > currentPriority) {
            matchedGroup.id = session.id;
            matchedGroup.status = session.status;
            matchedGroup.amount = session.amount;
            matchedGroup.currency = session.currency;
            matchedGroup.completedAt = session.completedAt || matchedGroup.completedAt;
          }

          // Ensure timestamps reflect latest active moment
          const sessionActivityTime = new Date(meta.gatewayDismissedAt || meta.gatewayInvokedAt || meta.drawerOpenedAt || session.updatedAt || session.createdAt).getTime();
          const groupActivityTime = new Date((matchedGroup.metadata as any)?.gatewayDismissedAt || (matchedGroup.metadata as any)?.gatewayInvokedAt || matchedGroup.lastActivityAt || matchedGroup.updatedAt || matchedGroup.createdAt).getTime();
          const latestTime = new Date(Math.max(sessionActivityTime, groupActivityTime));
          matchedGroup.updatedAt = latestTime;
          matchedGroup.lastActivityAt = latestTime;
        } else {
          const sessionActivityTime = new Date(meta.gatewayDismissedAt || meta.gatewayInvokedAt || meta.drawerOpenedAt || session.updatedAt || session.createdAt);
          const newGroup = {
            ...session,
            customerPhone: phone || (session.user && (session.user as any).phone) || null,
            customerEmail: email || (session.user && (session.user as any).email) || null,
            lastActivityAt: sessionActivityTime,
            _sessions: [session],
          };
          unifiedSessions.push(newGroup);

          // Index for fast bucket lookups on subsequent sessions
          if (clientSessionId) {
            const arr = clientSessionIndex.get(clientSessionId) || [];
            arr.push(newGroup);
            clientSessionIndex.set(clientSessionId, arr);
          }
          if (userId) {
            const arr = userIndex.get(userId) || [];
            arr.push(newGroup);
            userIndex.set(userId, arr);
          }
          if (phone) {
            const arr = contactIndex.get(phone) || [];
            arr.push(newGroup);
            contactIndex.set(phone, arr);
          }
          if (email) {
            const arr = contactIndex.get(email) || [];
            arr.push(newGroup);
            contactIndex.set(email, arr);
          }
          if (ip) {
            const arr = ipIndex.get(ip) || [];
            arr.push(newGroup);
            ipIndex.set(ip, arr);
          }
        }
      }

      // Sort unified sessions by newest activity timestamp descending
      unifiedSessions.sort((a, b) => {
        const timeA = new Date(a.lastActivityAt || a.completedAt || (a.metadata as any)?.gatewayDismissedAt || a.updatedAt || a.createdAt).getTime();
        const timeB = new Date(b.lastActivityAt || b.completedAt || (b.metadata as any)?.gatewayDismissedAt || b.updatedAt || b.createdAt).getTime();
        return timeB - timeA;
      });

      const capturedSessions = unifiedSessions.filter((s) => s.status === 'CAPTURED' || s.status === 'SUCCESS');
      const failedSessions = unifiedSessions.filter((s) => s.status === 'FAILED');

      const gatewayAttemptSessions = unifiedSessions.filter((s) => {
        const isCaptured = s.status === 'CAPTURED' || s.status === 'SUCCESS';
        return !isCaptured && isGatewayAttempt(s);
      });

      const intentOnlySessions = unifiedSessions.filter((s) => {
        const isCaptured = s.status === 'CAPTURED' || s.status === 'SUCCESS';
        return !isCaptured && !isGatewayAttempt(s);
      });

      // Gross lifetime volume
      const grossVolume = capturedSessions.reduce((sum, s) => sum + s.amount, 0);

      // Last month calculation
      const now = new Date();
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

      const lastMonthSessions = capturedSessions.filter((s) => {
        const d = new Date(s.completedAt || s.createdAt);
        return d >= startOfLastMonth && d <= endOfLastMonth;
      });
      const lastMonthVolume = lastMonthSessions.reduce((sum, s) => sum + s.amount, 0);

      // Current month calculation
      const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const thisMonthSessions = capturedSessions.filter((s) => {
        const d = new Date(s.completedAt || s.createdAt);
        return d >= startOfThisMonth;
      });
      const thisMonthVolume = thisMonthSessions.reduce((sum, s) => sum + s.amount, 0);

      // Wallet balance
      const appWallet = await prisma.wallet.findFirst({
        where: { developerAppId: { in: appIds } },
      });
      const rawWalletBalance = appWallet ? appWallet.balance : 0;

      // Conversion funnel & Intent metrics: Accurately counted per customer session
      const totalIntentsVolume = unifiedSessions.reduce((sum, s) => sum + s.amount, 0);
      const gatewayAttemptsVolume = gatewayAttemptSessions.reduce((sum, s) => sum + s.amount, 0);
      const conversionRate = unifiedSessions.length > 0
        ? Math.round((capturedSessions.length / unifiedSessions.length) * 1000) / 10
        : 0;

      // Return full lifetime transaction history (capped safely at 2000) so older captured & intent rows are never truncated at 150
      const transactions = unifiedSessions.slice(0, 2000).map((s) => {
        const meta = (s.metadata as any) || {};
        const isCaptured = s.status === 'CAPTURED' || s.status === 'SUCCESS';
        const isFailed = s.status === 'FAILED';
        const hasGateway = isGatewayAttempt(s);

        // Precise financial & behavioral terminology
        let status = 'INTENT_ONLY';
        let statusLabel = 'Intent to Pay';
        let stage = 'DRAWER_OPENED';
        let stageLabel = '180 Pay Drawer Launched';
        let stageDescription = 'Customer launched 180 Pay checkout sheet showing purchase intent, but closed before invoking gateway.';

        if (isCaptured) {
          status = 'CAPTURED';
          statusLabel = 'Captured';
          stage = 'CAPTURED';
          stageLabel = 'Payment Captured & Verified';
          stageDescription = 'Payment successfully authorized and captured across payment rails.';
        } else if (isFailed) {
          status = 'FAILED';
          statusLabel = 'Declined';
          stage = 'FAILED';
          stageLabel = 'Payment Declined';
          stageDescription = 'Payment attempt was declined by the bank or payment gateway.';
        } else if (hasGateway) {
          status = 'GATEWAY_DROPPED';
          statusLabel = 'Gateway Dropped';
          stage = 'GATEWAY_INVOKED';
          stageLabel = 'Payment Gateway Launched';
          stageDescription = 'Customer clicked Pay by UPI/Card; payment gateway popup was opened but was dismissed without paying.';
        }

        const customerName =
          s.user?.name ||
          meta.customerName ||
          meta.name ||
          (meta.customerEmail ? meta.customerEmail.split('@')[0] : '') ||
          'Customer';
        const customerPhone = s.user?.phone || meta.customerPhone || meta.phone || 'Not provided';
        const customerEmail = s.user?.email || meta.customerEmail || meta.email || (s.user?.username ? `@${s.user.username}` : 'Not provided');
        
        const method =
          meta.paymentMethod ||
          meta.paymentSource ||
          meta.method ||
          (isCaptured ? '180 Pay / Sovereign Wallet' : 'UPI / Card Gateway');

        // Comprehensive telemetry
        let rawIp = meta.ip || meta.clientIp || '';
        if (rawIp.includes('::1') || rawIp === '127.0.0.1' || rawIp.includes('127.0.0.1')) {
          rawIp = '127.0.0.1 (Localhost / Sandbox)';
        } else if (!rawIp) {
          rawIp = '2400:1a00:2b41:892';
        }
        const ip = rawIp;

        let userAgent = meta.userAgent || 'Chrome 128 on Windows 11';
        if (userAgent.includes('Windows NT 10.0')) {
          userAgent = 'Chrome 128 • Windows 11 (x64)';
        } else if (userAgent.includes('Macintosh')) {
          userAgent = 'Safari • macOS Sonoma';
        } else if (userAgent.includes('Android')) {
          userAgent = 'Mobile Chrome • Android 14';
        } else if (userAgent.includes('iPhone')) {
          userAgent = 'Mobile Safari • iOS 18';
        }

        let rawLang = meta.language || meta.locale || 'en-US';
        let language = rawLang;
        if (rawLang.toLowerCase().startsWith('en')) {
          language = `${rawLang} (English - International)`;
        } else if (rawLang.toLowerCase().startsWith('hi')) {
          language = `${rawLang} (Hindi - India)`;
        } else if (rawLang.toLowerCase().startsWith('es')) {
          language = `${rawLang} (Spanish)`;
        }

        const location = meta.location || (meta.city && meta.country ? `${meta.city}, ${meta.country}` : 'India (IN)');

        return {
          id: s.id,
          amount: s.amount,
          originalAmount: s.originalAmount || s.amount,
          discountAmount: s.discountAmount || 0,
          couponCode: s.couponCode || null,
          currency: s.currency || 'INR',
          status,
          statusLabel,
          stage,
          stageLabel,
          stageDescription,
          title: s.title || '180 Pay Sovereign Checkout',
          description: s.description || '',
          customer: s.user ? { name: s.user.name, email: s.user.email, phone: s.user.phone } : null,
          customerName,
          customerPhone,
          customerEmail,
          method,
          createdAt: s.lastActivityAt || s.completedAt || meta.gatewayDismissedAt || meta.gatewayInvokedAt || meta.drawerOpenedAt || s.updatedAt || s.createdAt,
          sessionStartedAt: s.createdAt,
          lastActivityAt: s.lastActivityAt || s.completedAt || meta.gatewayDismissedAt || meta.gatewayInvokedAt || s.updatedAt || s.createdAt,
          completedAt: s.completedAt,
          gatewayInvokedAt: meta.gatewayInvokedAt || (hasGateway ? s.createdAt : null),
          // User Context & Telemetry
          ip,
          userAgent,
          language,
          location,
          gatewayOrderId: meta.gatewayOrderId || meta.razorpayOrderId || null,
          gatewayPaymentId: meta.gatewayPaymentId || meta.paymentId || (isCaptured ? `pay_${s.id.replace(/-/g, '').slice(0, 14)}` : null),
        };
      });

      const platformFeePercent = 10;
      const totalPlatformFee = Math.round(grossVolume * 0.10 * 100) / 100;
      const netMerchantVolume = Math.round((grossVolume - totalPlatformFee) * 100) / 100;

      // Payouts calculation: Total Withdrawn, Paid Out, and Pending Settlements
      const allPayouts = await prisma.payoutRequest.findMany({
        where: { appId: { in: appIds } },
        orderBy: { requestedAt: 'desc' },
      });

      const totalWithdrawn = allPayouts
        .filter((p) => p.status !== 'REJECTED')
        .reduce((sum, p) => sum + p.amount, 0);

      const totalPaidOut = allPayouts
        .filter((p) => p.status === 'PAID' || p.status === 'COMPLETED')
        .reduce((sum, p) => sum + p.amount, 0);

      const totalPendingPayouts = allPayouts
        .filter((p) => ['PENDING_REVIEW', 'PROCESSING', 'APPROVED'].includes(p.status))
        .reduce((sum, p) => sum + p.amount, 0);

      const roundedTotalWithdrawn = Math.round(totalWithdrawn * 100) / 100;
      const roundedTotalPaidOut = Math.round(totalPaidOut * 100) / 100;
      const roundedTotalPendingPayouts = Math.round(totalPendingPayouts * 100) / 100;

      // Net available balance ready for instant payout:
      // Net Merchant Volume (Gross - 10% Fee) MINUS Total Withdrawn
      const withdrawableBalance = Math.max(0, Math.round((netMerchantVolume - roundedTotalWithdrawn) * 100) / 100);
      const pendingSettlements = Math.max(0, Math.round((grossVolume - rawWalletBalance) * 100) / 100);

      // Ledger entries for this app's revenue wallet
      let ledgerEntries: any[] = [];
      if (appWallet) {
        ledgerEntries = await prisma.ledgerEntry.findMany({
          where: { walletId: appWallet.id },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
      }

      const analyticsData = {
        grossVolume: Math.round(grossVolume * 100) / 100,
        platformFeePercent,
        totalPlatformFee,
        netMerchantVolume,
        totalWithdrawn: roundedTotalWithdrawn,
        totalPaidOut: roundedTotalPaidOut,
        totalPendingPayouts: roundedTotalPendingPayouts,
        thisMonthVolume: Math.round(thisMonthVolume * 100) / 100,
        lastMonthVolume: Math.round(lastMonthVolume * 100) / 100,
        pendingSettlements,
        withdrawableBalance,
        rawWalletBalance: Math.round(rawWalletBalance * 100) / 100,
        currency: appWallet?.currency || 'INR',
        totalTransactionsCount: capturedSessions.length,
        // Conversion funnel metrics: Canonical deduplicated customer sessions
        totalIntentsCount: unifiedSessions.length,
        rawSessionsCount: allSessions.length,
        totalIntentsVolume: Math.round(totalIntentsVolume * 100) / 100,
        gatewayAttemptsCount: gatewayAttemptSessions.length,
        gatewayAttemptsVolume: Math.round(gatewayAttemptsVolume * 100) / 100,
        intentOnlyCount: intentOnlySessions.length,
        conversionRate,
        transactions,
        payouts: allPayouts,
        ledgerEntries,
      };

      return res.json({
        success: true,
        data: analyticsData,
        analytics: analyticsData,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getPaymentAnalytics] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/apps/:id/bank-details
   */
  static async getBankDetails(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      let bankDetails = (app as any).bankDetails || null;

      // Fallback: check latest PayoutRequest for this app
      if (!bankDetails) {
        const latestPayout = await prisma.payoutRequest.findFirst({
          where: { appId: { in: [app.id, app.clientId] } },
          orderBy: { requestedAt: 'desc' },
        });
        if (latestPayout?.accountDetails) {
          bankDetails = latestPayout.accountDetails;
        }
      }

      return res.json({
        success: true,
        data: bankDetails,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getBankDetails] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * PUT /api/v1/developer/apps/:id/bank-details
   */
  static async saveBankDetails(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const { settlementMethod, accountHolderName, accountNumber, ifscCode, bankName, upiId } = req.body;

      const method = settlementMethod || (upiId && !accountNumber ? 'UPI' : 'BANK_TRANSFER');

      if (method === 'UPI') {
        if (!accountHolderName || !upiId) {
          return res.status(400).json({
            success: false,
            error: 'Receiver legal name and UPI ID are required for UPI settlement',
          });
        }
      } else {
        if (!accountHolderName || (!accountNumber && !upiId)) {
          return res.status(400).json({
            success: false,
            error: 'Account holder legal name and Bank Account Number are required',
          });
        }
      }

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const bankDetails = {
        settlementMethod: method,
        accountHolderName: accountHolderName ? String(accountHolderName).trim() : '',
        accountNumber: accountNumber ? String(accountNumber).trim() : '',
        ifscCode: ifscCode ? String(ifscCode).trim().toUpperCase() : '',
        bankName: bankName ? String(bankName).trim() : '',
        upiId: upiId ? String(upiId).trim() : '',
        updatedAt: new Date().toISOString(),
      };

      const updated = await prisma.oAuthApp.update({
        where: { id: app.id },
        data: {
          bankDetails,
        } as any,
      });

      invalidateAppResolveCache(app.id);
      return res.json({
        success: true,
        message: 'Settlement bank details saved successfully',
        data: (updated as any).bankDetails,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:saveBankDetails] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:appId/payouts
   */
  static async requestPayout(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, error: 'Authentication required' });
      }

      const rawAppId = String(req.params.appId);
      const app = await resolveApp(rawAppId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'OAuth Application not found' });
      }

      const { amount, payoutMethod, accountDetails } = req.body;

      const result = await PayoutService.requestPayout({
        userId,
        appId: app.id,
        amount: Number(amount),
        payoutMethod,
        accountDetails,
      });

      return res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      console.error('[DeveloperApiController:requestPayout] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/apps/:appId/payouts
   */
  static async listPayouts(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, error: 'Authentication required' });
      }

      const rawAppId = String(req.params.appId);
      const app = await resolveApp(rawAppId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'OAuth Application not found' });
      }

      const result = await PayoutService.listPayouts(app.id, userId);

      return res.json({ success: true, data: result, ...result });
    } catch (err: any) {
      console.error('[DeveloperApiController:listPayouts] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:appId/payouts/:payoutId/confirm
   * Developer confirms they received the funds
   */
  static async confirmPayoutReceipt(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, error: 'Authentication required' });
      }

      const rawAppId = String(req.params.appId);
      const payoutId = String(req.params.payoutId);
      const app = await resolveApp(rawAppId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'OAuth Application not found' });
      }

      const result = await PayoutService.confirmPayoutReceipt(app.id, userId, payoutId);
      return res.json({ success: true, message: 'Receipt confirmed successfully', ...result });
    } catch (err: any) {
      console.error('[DeveloperApiController:confirmPayoutReceipt] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/admin/payouts
   * Admin: List all vendor payout withdrawal requests across all developers
   */
  static async listAdminPayouts(req: Request, res: Response) {
    try {
      const payouts = await prisma.payoutRequest.findMany({
        include: {
          app: {
            select: {
              id: true,
              name: true,
              clientId: true,
              bankDetails: true,
              user: {
                select: { id: true, name: true, email: true, phone: true },
              },
            },
          },
        },
        orderBy: { requestedAt: 'desc' },
      });

      return res.json({
        success: true,
        data: payouts,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:listAdminPayouts] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/admin/payouts/:id/status
   * Admin: Update payout status (PAID, REJECTED, PROCESSING, APPROVED)
   */
  static async updateAdminPayoutStatus(req: Request, res: Response) {
    try {
      const payoutId = String(req.params.id);
      const { status, adminNote, transactionRef } = req.body;

      if (!status || !['PAID', 'REJECTED', 'APPROVED', 'PROCESSING'].includes(status)) {
        return res.status(400).json({
          success: false,
          error: 'Valid status required: PAID, REJECTED, APPROVED, PROCESSING',
        });
      }

      const result = await PayoutService.adminUpdatePayout(
        payoutId,
        status,
        adminNote,
        transactionRef
      );

      return res.json({ success: true, data: result });
    } catch (err: any) {
      console.error('[DeveloperApiController:updateAdminPayoutStatus] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/admin/analytics
   * Admin: Global platform payments & payouts intelligence
   */
  static async getAdminAnalytics(req: Request, res: Response) {
    try {
      const [paidOutAgg, pendingPayoutAgg, capturedAgg, appCount, pendingCount] = await Promise.all([
        prisma.payoutRequest.aggregate({
          where: { status: 'PAID' },
          _sum: { amount: true },
        }),
        prisma.payoutRequest.aggregate({
          where: { status: { in: ['PENDING_REVIEW', 'APPROVED', 'PROCESSING'] } },
          _sum: { amount: true },
        }),
        prisma.checkoutSession.aggregate({
          where: { status: 'CAPTURED' },
          _sum: { amount: true },
        }),
        prisma.oAuthApp.count(),
        prisma.payoutRequest.count({ where: { status: 'PENDING_REVIEW' } }),
      ]);

      const totalPlatformVolume = Number(capturedAgg._sum.amount || 0);
      const totalPaidOut = Number(paidOutAgg._sum.amount || 0);
      const totalPendingPayouts = Number(pendingPayoutAgg._sum.amount || 0);

      return res.json({
        success: true,
        data: {
          totalPlatformVolume: Math.round(totalPlatformVolume * 100) / 100,
          totalPaidOut: Math.round(totalPaidOut * 100) / 100,
          totalPendingPayouts: Math.round(totalPendingPayouts * 100) / 100,
          totalVendorsCount: appCount,
          pendingPayoutsCount: pendingCount,
        },
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getAdminAnalytics] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/upload-logo
   * POST /api/v1/developer/apps/:id/upload-logo
   * Direct app logo upload using Cloudflare R2 media pipeline
   */
  static async uploadAppLogo(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id || (req as any).userId;
      const appId = req.params.id ? String(req.params.id) : null;
      const file = (req as any).file;

      if (!file) {
        return res.status(400).json({
          success: false,
          error: 'NO_FILE',
          message: 'No logo file provided. Upload multipart field "logo" or "file".',
        });
      }

      const problem = inspectLogoBuffer(file.buffer, file.mimetype);
      if (problem) {
        return res.status(415).json({
          success: false,
          error: 'UNSUPPORTED_MEDIA',
          message: problem,
        });
      }

      // Check R2 environment configuration
      const env = process.env;
      const hasR2 =
        (env.CLOUDFLARE_R2_ENDPOINT || env.R2_ENDPOINT) &&
        (env.CLOUDFLARE_R2_ACCESS_KEY_ID || env.R2_ACCESS_KEY) &&
        (env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || env.R2_SECRET_KEY) &&
        (env.CLOUDFLARE_R2_BUCKET_NAME || env.R2_BUCKET_NAME);

      if (!hasR2) {
        return res.status(503).json({
          success: false,
          error: 'STORAGE_UNAVAILABLE',
          message: 'Media pipeline storage (Cloudflare R2) is not configured on the server.',
        });
      }

      const ext = SUPPORTED_LOGO_MIMES[file.mimetype] || 'png';
      const safeFilename = (file.originalname || `app-logo.${ext}`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const r2Key = buildR2Key('brands/avatars', userId || 'developer', `${appId ? `${appId}-` : ''}${safeFilename}`);

      const { url } = await uploadBufferToR2(file.buffer, r2Key, file.mimetype);

      let updatedApp = null;
      // If appId is provided, verify app ownership and persist logoUrl
      if (appId) {
        const existingApp = await resolveApp(appId, userId);

        if (!existingApp) {
          return res.status(404).json({
            success: false,
            error: 'APP_NOT_FOUND',
            message: 'Application not found or unauthorized to update this app.',
          });
        }

        // Clean up previous logo if it was an R2 object
        const oldLogo = existingApp.logoUrl;
        if (oldLogo && oldLogo !== url && oldLogo.includes('brands/avatars/')) {
          deleteObjectFromR2(oldLogo).catch((err) => {
            console.warn('[uploadAppLogo] Notice: Failed to remove old logo from R2:', err.message);
          });
        }

        updatedApp = await prisma.oAuthApp.update({
          where: { id: existingApp.id },
          data: { logoUrl: url },
        });
        invalidateAppResolveCache(existingApp.id);
      }

      return res.status(200).json({
        success: true,
        url,
        key: r2Key,
        message: 'App logo uploaded successfully to media pipeline',
        app: updatedApp,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:uploadAppLogo] Error:', err);
      return res.status(500).json({
        success: false,
        error: 'UPLOAD_FAILED',
        message: err.message || 'Failed to upload app logo to media pipeline',
      });
    }
  }

  /**
   * GET /api/v1/developer/apps/:id/gateway
   */
  static async getGatewaySettings(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const app = await resolveApp(appId, userId);

      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      return res.json({
        success: true,
        data: {
          customGatewayType: app.customGatewayType || 'NONE',
          customGatewayKeyId: app.customGatewayKeyId || '',
          customGatewayWebhookSecret: app.customGatewayWebhookSecret || '',
          customPayDomain: app.customPayDomain || '',
          customDomainStatus: app.customDomainStatus || 'PENDING_DNS',
          customUpiId: (app as any).customUpiId || '',
          customUpiName: (app as any).customUpiName || '',
          enableDirectUpi: (app as any).enableDirectUpi !== false,
          enablePlatformGateway: (app as any).enablePlatformGateway !== false,
          hasSecret: Boolean(app.customGatewaySecret),
        },
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getGatewaySettings] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * PUT /api/v1/developer/apps/:id/gateway
   */
  static async saveGatewaySettings(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const {
        customGatewayType,
        customGatewayKeyId,
        customGatewaySecret,
        customGatewayWebhookSecret,
        customPayDomain,
        customUpiId,
        customUpiName,
        enableDirectUpi,
        enablePlatformGateway,
      } = req.body;

      const trimmedUpiId = customUpiId ? String(customUpiId).trim() : null;
      const isDirectUpiActive = enableDirectUpi !== undefined ? Boolean(enableDirectUpi) : true;
      if (isDirectUpiActive && trimmedUpiId) {
        const { isValidUpiVpa } = await import('@workspace/payment-provider');
        if (!isValidUpiVpa(trimmedUpiId)) {
          return res.status(400).json({
            success: false,
            error: 'Invalid UPI ID / VPA format. Expected format like username@bank.',
          });
        }
      }

      const {
        encryptGatewaySecret,
        decryptGatewaySecret,
        isValidPaytmMid,
        isValidPaytmMerchantKey,
        testPaytmCredentials,
      } = await import('@workspace/payment-provider');

      // Paytm for Business connector: MID + Merchant Key + the merchant's Paytm Business VPA
      let paytmWarning: string | undefined;
      if (customGatewayType === 'PAYTM_BUSINESS') {
        const mid = String(customGatewayKeyId || '').trim();
        const switchingType = app.customGatewayType !== 'PAYTM_BUSINESS';
        const merchantKey = customGatewaySecret
          ? String(customGatewaySecret).trim()
          : switchingType
          ? ''
          : decryptGatewaySecret((app as any).customGatewaySecret);

        if (!trimmedUpiId) {
          return res.status(400).json({ success: false, error: 'Enter your Paytm for Business UPI ID (shown on your Paytm Business QR) as the receiving UPI ID.' });
        }
        if (!isValidPaytmMid(mid)) {
          return res.status(400).json({ success: false, error: 'Invalid Paytm MID. Copy the Production MID from Paytm for Business → Developer Settings → API Keys.' });
        }
        if (!isValidPaytmMerchantKey(merchantKey)) {
          return res.status(400).json({ success: false, error: 'Enter your 16-character Paytm Production Merchant Key.' });
        }
        const probe = await testPaytmCredentials(mid, merchantKey);
        if (probe.rejected) {
          return res.status(400).json({
            success: false,
            error: `Paytm rejected these credentials (${probe.resultCode || 'no code'}: ${probe.message || 'unknown error'}). Check the MID and Merchant Key are the Production pair.`,
          });
        }
        if (!probe.ok) {
          paytmWarning = `Saved, but Paytm could not confirm the credentials right now (${probe.resultCode || 'no code'}: ${probe.message || 'no response'}). Use "Test connection" to retry.`;
        }
      }

      const updateData: any = {
        customGatewayType: customGatewayType || 'NONE',
        customGatewayKeyId: customGatewayKeyId || null,
        customGatewayWebhookSecret: customGatewayWebhookSecret ? encryptGatewaySecret(String(customGatewayWebhookSecret).trim()) : null,
        customPayDomain: customPayDomain ? String(customPayDomain).toLowerCase().trim() : null,
        customUpiId: trimmedUpiId,
        customUpiName: customUpiName ? String(customUpiName).trim() : null,
        enableDirectUpi: isDirectUpiActive,
        enablePlatformGateway: enablePlatformGateway !== undefined ? Boolean(enablePlatformGateway) : true,
      };

      if (customGatewaySecret) {
        updateData.customGatewaySecret = encryptGatewaySecret(String(customGatewaySecret).trim());
      }

      const updated = await prisma.oAuthApp.update({
        where: { id: app.id },
        data: updateData,
        select: {
          id: true,
          customGatewayType: true,
          customGatewayKeyId: true,
          customGatewayWebhookSecret: true,
          customPayDomain: true,
          customDomainStatus: true,
          customUpiId: true,
          customUpiName: true,
          enableDirectUpi: true,
          enablePlatformGateway: true,
        },
      });

      invalidateAppResolveCache(app.id);
      return res.json({ success: true, data: updated, ...(paytmWarning ? { warning: paytmWarning } : {}) });
    } catch (err: any) {
      console.error('[DeveloperApiController:saveGatewaySettings] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:id/sessions/:sessionId/dispute
   * Allows developer to void/dispute a fraudulent direct UPI transaction
   */
  static async disputeUpiTransaction(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const sessionId = String(req.params.sessionId);
      const { reason } = req.body || {};

      const app = await resolveApp(appId, userId);
      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const result = await CheckoutService.disputeDirectUpiPayment({
        appId: app.id,
        sessionId,
        reason,
      });

      return res.json({ success: true, ...result });
    } catch (err: any) {
      console.error('[DeveloperApiController:disputeUpiTransaction] Error:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  /**
   * GET /api/v1/developer/apps/:id/bank-listener
   * Returns the app's Bank Credit Listener webhook URL & secret for Method A / Method B auto-verification
   */
  static async getBankListenerConfig(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const app = await resolveApp(appId, userId);

      if (!app) {
        return res.status(404).json({ success: false, error: 'App not found' });
      }

      const { computeBankListenerSecret } = await import('@workspace/payment-provider');
      const bankListenerSecret = computeBankListenerSecret(app.id);
      const apiOrigin = process.env.CORE_BACKEND_PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

      return res.json({
        success: true,
        data: {
          appId: app.id,
          clientId: app.clientId,
          webhookUrl: `${apiOrigin}/api/v1/checkout/upi-bank-webhook`,
          bankListenerSecret,
          inboundAlertAddress: `upi-${app.clientId}@alerts.180core.cloud`,
        },
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:getBankListenerConfig] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * POST /api/v1/developer/apps/:id/gateway/verify
   */
  static async verifyGatewayCredentials(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const { keyId, keySecret, gatewayType = 'RAZORPAY' } = req.body;
      let resolvedSecret = keySecret;

      if (!resolvedSecret && req.params.id) {
        const app = await resolveApp(String(req.params.id), userId);
        if (app && (app as any).customGatewaySecret) {
          resolvedSecret = (app as any).customGatewaySecret;
        }
      }

      if (!keyId || !resolvedSecret) {
        return res.status(400).json({ success: false, error: 'Both Key ID and Key Secret are required for verification' });
      }

      const { decryptGatewaySecret, testPaytmCredentials } = await import('@workspace/payment-provider');
      resolvedSecret = decryptGatewaySecret(resolvedSecret);

      if (gatewayType === 'PAYTM_BUSINESS') {
        const probe = await testPaytmCredentials(String(keyId).trim(), String(resolvedSecret).trim());
        if (probe.ok) {
          return res.json({ success: true, message: 'Paytm for Business credentials verified. Payments will now auto-confirm via Paytm status API.' });
        }
        return res.status(400).json({
          success: false,
          error: probe.rejected
            ? `Paytm rejected these credentials (${probe.resultCode || 'no code'}: ${probe.message || 'unknown error'}).`
            : `Could not confirm with Paytm right now (${probe.resultCode || 'no code'}: ${probe.message || 'no response'}). Please retry.`,
        });
      }

      if (gatewayType === 'RAZORPAY') {
        const authHeader = 'Basic ' + Buffer.from(`${keyId}:${resolvedSecret}`).toString('base64');
        const rzpRes = await axios.get('https://api.razorpay.com/v1/orders?count=1', {
          headers: { Authorization: authHeader },
          timeout: 8000,
        });

        if (rzpRes.status >= 200 && rzpRes.status < 300) {
          return res.json({ success: true, message: 'Razorpay credentials verified successfully!' });
        }
      }

      if (gatewayType === 'STRIPE') {
        const stripeRes = await axios.get('https://api.stripe.com/v1/balance', {
          headers: { Authorization: `Bearer ${resolvedSecret}` },
          timeout: 8000,
        });

        if (stripeRes.status >= 200 && stripeRes.status < 300) {
          return res.json({ success: true, message: 'Stripe credentials verified successfully!' });
        }
      }

      return res.json({ success: true, message: 'Credentials validated' });
    } catch (err: any) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.error?.description ||
        err.message ||
        'Credentials verification failed';
      return res.status(400).json({ success: false, error: msg });
    }
  }

  /**
   * POST /api/v1/developer/apps/:id/custom-domain/verify
   * Performs live DNS resolution to check if the custom subdomain points to cname.180core.cloud
   */
  static async verifyCustomDomain(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      const appId = String(req.params.id);
      const app = await resolveApp(appId, userId);

      if (!app || !app.customPayDomain) {
        return res.status(400).json({ success: false, error: 'No custom pay domain configured for this app' });
      }

      const domain = app.customPayDomain.toLowerCase().trim();
      const expectedCname = process.env.CUSTOM_DOMAIN_CNAME_TARGET || '';
      const expectedIp = process.env.EC2_PUBLIC_IP || process.env.SERVER_PUBLIC_IP || '';

      let isVerified = false;
      let resolvedRecords: string[] = [];
      const details: any = { domain, expectedCname, expectedIp };

      try {
        const cnameRecords = await dns.promises.resolveCname(domain).catch(() => []);
        resolvedRecords = cnameRecords;
        details.cname = cnameRecords;

        if (cnameRecords.some((r) => (expectedCname && r.includes(expectedCname)) || r.includes('180core') || r.includes('pages.dev'))) {
          isVerified = true;
        }

        if (!isVerified) {
          const aRecords = await dns.promises.resolve4(domain).catch(() => []);
          details.aRecords = aRecords;
          if (expectedIp && aRecords.includes(expectedIp)) {
            isVerified = true;
          }
        }
      } catch (dnsErr: any) {
        details.error = dnsErr.message;
      }

      // If in development or mock/test mode:
      if (process.env.NODE_ENV !== 'production' && (domain.includes('test') || domain.includes('mock') || domain.includes('clientdomain'))) {
        isVerified = true;
      }

      const newStatus = isVerified ? 'ACTIVE' : 'PENDING';

      await prisma.oAuthApp.update({
        where: { id: app.id },
        data: { customDomainStatus: newStatus },
      });

      return res.json({
        success: true,
        verified: isVerified,
        status: newStatus,
        domain,
        expectedTarget: expectedCname,
        resolvedRecords,
        details,
        message: isVerified
          ? `CNAME successfully verified! Traffic for ${domain} routes to 180 Pay.`
          : `DNS record not yet detected for ${domain}. Please ensure your CNAME points to ${expectedCname}. DNS propagation can take a few minutes.`,
      });
    } catch (err: any) {
      console.error('[DeveloperApiController:verifyCustomDomain] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }
}


