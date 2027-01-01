'use strict';

export type CanonicalBillingCycle = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface NormalizedBillingSchedule {
  billingCycle: CanonicalBillingCycle;
  intervalCount: number;
  razorpayPeriod: 'daily' | 'weekly' | 'monthly' | 'yearly';
  stripeInterval: 'day' | 'week' | 'month' | 'year';
  label: string;
}

/**
 * Normalizes any billing interval alias (DAILY, WEEKLY, MONTHLY, QUARTERLY,
 * HALFYEARLY/SEMIANNUAL/BIANNUAL, YEARLY/ANNUAL) plus optional intervalCount
 * into canonical gateway-safe schedule values.
 */
export function normalizeBillingSchedule(
  rawInterval?: string | null,
  rawIntervalCount?: number | string | null
): NormalizedBillingSchedule {
  const token = String(rawInterval || 'MONTHLY')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  let baseCount = 1;
  if (rawIntervalCount !== undefined && rawIntervalCount !== null && String(rawIntervalCount).trim() !== '') {
    const parsed = Number(rawIntervalCount);
    if (!Number.isFinite(parsed) || parsed < 1 || !Number.isInteger(parsed)) {
      throw new Error('Invalid intervalCount: must be a positive integer >= 1');
    }
    baseCount = parsed;
  }

  let billingCycle: CanonicalBillingCycle = 'MONTHLY';
  let intervalCount = baseCount;

  if (token === 'DAILY' || token === 'DAY' || token === 'DAYS') {
    billingCycle = 'DAILY';
  } else if (token === 'WEEKLY' || token === 'WEEK' || token === 'WEEKS') {
    billingCycle = 'WEEKLY';
  } else if (token === 'QUARTERLY' || token === 'QUARTER' || token === '3_MONTHS') {
    billingCycle = 'MONTHLY';
    intervalCount = 3 * baseCount;
  } else if (
    token === 'HALFYEARLY' ||
    token === 'HALF_YEARLY' ||
    token === 'SEMIANNUAL' ||
    token === 'SEMI_ANNUAL' ||
    token === 'BIANNUAL' ||
    token === '6_MONTHS'
  ) {
    billingCycle = 'MONTHLY';
    intervalCount = 6 * baseCount;
  } else if (token === 'YEARLY' || token === 'YEAR' || token === 'YEARS' || token === 'ANNUAL') {
    billingCycle = 'YEARLY';
  } else {
    billingCycle = 'MONTHLY';
  }

  const unitMap: Record<
    CanonicalBillingCycle,
    { rzp: 'daily' | 'weekly' | 'monthly' | 'yearly'; stripe: 'day' | 'week' | 'month' | 'year'; singular: string; short: string }
  > = {
    DAILY: { rzp: 'daily', stripe: 'day', singular: 'day', short: 'd' },
    WEEKLY: { rzp: 'weekly', stripe: 'week', singular: 'week', short: 'wk' },
    MONTHLY: { rzp: 'monthly', stripe: 'month', singular: 'month', short: 'mo' },
    YEARLY: { rzp: 'yearly', stripe: 'year', singular: 'year', short: 'yr' },
  };

  const meta = unitMap[billingCycle];
  const label =
    intervalCount === 1
      ? meta.short
      : `${intervalCount} ${meta.singular}s`;

  return {
    billingCycle,
    intervalCount,
    razorpayPeriod: meta.rzp,
    stripeInterval: meta.stripe,
    label,
  };
}

/**
 * Advances a date accurately by trialDays (if > 0) or one canonical billing schedule cycle.
 */
export function computeNextBillingDate(
  fromDate: Date,
  rawInterval?: string | null,
  intervalCountInput?: number | null,
  trialDaysInput = 0,
  explicitNextChargeAt?: string | Date | null
): Date {
  const trialDays = Math.max(0, Math.floor(Number(trialDaysInput) || 0));
  const next = new Date(fromDate.getTime());

  if (trialDays > 0) {
    if (explicitNextChargeAt) {
      const parsed = new Date(explicitNextChargeAt);
      if (!isNaN(parsed.getTime()) && parsed.getTime() > fromDate.getTime()) {
        return parsed;
      }
    }
    next.setDate(next.getDate() + trialDays);
    return next;
  }

  const schedule = normalizeBillingSchedule(rawInterval, intervalCountInput);
  if (schedule.billingCycle === 'DAILY') {
    next.setDate(next.getDate() + schedule.intervalCount);
  } else if (schedule.billingCycle === 'WEEKLY') {
    next.setDate(next.getDate() + 7 * schedule.intervalCount);
  } else if (schedule.billingCycle === 'YEARLY') {
    next.setFullYear(next.getFullYear() + schedule.intervalCount);
  } else {
    next.setMonth(next.getMonth() + schedule.intervalCount);
  }
  return next;
}
