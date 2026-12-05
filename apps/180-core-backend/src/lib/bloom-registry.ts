import { prisma } from '@workspace/db-180core';
import { BloomFilter } from './bloom-filter';

/**
 * Centralized Platform Bloom Filter Registry.
 *
 * Provides O(1) sub-microsecond negative lookups before hitting PostgreSQL on hot paths:
 * - OAuth `clientId` existence checks
 * - Coupon `appId:CODE` existence checks
 * - PaymentLink `slug` existence checks
 * - Revoked `OAuthToken.accessToken` blacklist checks
 *
 * Fail-open guarantee: If a filter is not yet warmed up (e.g. cold boot),
 * `mightContain*()` returns `true` so requests fall through safely to PostgreSQL.
 */
class PlatformBloomRegistry {
  private clientIds = new BloomFilter(10_000, 0.001);
  private couponCodes = new BloomFilter(25_000, 0.001);
  private paymentLinks = new BloomFilter(25_000, 0.001);
  private revokedTokens = new BloomFilter(50_000, 0.001);

  private warmed = false;
  private warmingPromise: Promise<void> | null = null;
  private refreshTimer: NodeJS.Timeout | null = null;

  /**
   * Loads minimal indexed keys from PostgreSQL in parallel and builds fresh Bloom Filters.
   */
  async warmup(): Promise<void> {
    if (this.warmingPromise) return this.warmingPromise;

    this.warmingPromise = (async () => {
      try {
        const [apps, coupons, links, revoked] = await Promise.all([
          prisma.oAuthApp.findMany({
            where: { isActive: true },
            select: { clientId: true },
          }),
          prisma.coupon.findMany({
            where: { isActive: true },
            select: { appId: true, code: true },
          }),
          prisma.paymentLink.findMany({
            where: { isActive: true },
            select: { slug: true },
          }),
          prisma.oAuthToken.findMany({
            where: {
              revokedAt: { not: null },
              expiresAt: { gt: new Date() },
            },
            select: { accessToken: true },
            take: 50_000,
          }),
        ]);

        const nextClientIds = new BloomFilter(Math.max(10_000, apps.length * 2), 0.001);
        for (const a of apps) nextClientIds.add(a.clientId);

        const nextCoupons = new BloomFilter(Math.max(25_000, coupons.length * 2), 0.001);
        for (const c of coupons) nextCoupons.add(`${c.appId}:${c.code.toUpperCase()}`);

        const nextLinks = new BloomFilter(Math.max(25_000, links.length * 2), 0.001);
        for (const l of links) nextLinks.add(l.slug);

        const nextRevoked = new BloomFilter(Math.max(50_000, revoked.length * 2), 0.001);
        for (const r of revoked) nextRevoked.add(r.accessToken);

        this.clientIds = nextClientIds;
        this.couponCodes = nextCoupons;
        this.paymentLinks = nextLinks;
        this.revokedTokens = nextRevoked;
        this.warmed = true;
      } catch (err) {
        console.warn('[BloomRegistry] Warmup failed (fail-open to DB):', (err as Error).message);
      } finally {
        this.warmingPromise = null;
      }
    })();

    return this.warmingPromise;
  }

  startBackgroundRefresh(intervalMs = 5 * 60 * 1000): void {
    void this.warmup();
    if (this.refreshTimer) return;
    this.refreshTimer = setInterval(() => {
      void this.warmup();
    }, intervalMs);
    this.refreshTimer.unref();
  }

  // ── Pre-lookup checks (return false ONLY when guaranteed absent) ───────────
  mightContainClientId(clientId: string): boolean {
    if (!this.warmed) return true;
    return this.clientIds.mightContain(clientId);
  }

  mightContainCoupon(appId: string, code: string): boolean {
    if (!this.warmed) return true;
    return this.couponCodes.mightContain(`${appId}:${code.toUpperCase()}`);
  }

  mightContainPaymentLink(slug: string): boolean {
    if (!this.warmed) return true;
    return this.paymentLinks.mightContain(slug);
  }

  mightBeRevokedToken(accessToken: string): boolean {
    if (!this.warmed) return true;
    return this.revokedTokens.mightContain(accessToken);
  }

  // ── Write-through mutations ────────────────────────────────────────────────
  addClientId(clientId: string): void {
    this.clientIds.add(clientId);
  }

  addCoupon(appId: string, code: string): void {
    this.couponCodes.add(`${appId}:${code.toUpperCase()}`);
  }

  addPaymentLink(slug: string): void {
    this.paymentLinks.add(slug);
  }

  addRevokedToken(accessToken: string): void {
    this.revokedTokens.add(accessToken);
  }

  getStats() {
    return {
      warmed: this.warmed,
      clientIds: this.clientIds.getStats(),
      couponCodes: this.couponCodes.getStats(),
      paymentLinks: this.paymentLinks.getStats(),
      revokedTokens: this.revokedTokens.getStats(),
    };
  }
}

export const bloomRegistry = new PlatformBloomRegistry();
