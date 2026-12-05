import React from 'react';
import type { Metadata } from 'next';
import { PayShowcase } from '@/components/PayShowcase';
import { SITE_URL } from '@/lib/urls';

export const metadata: Metadata = {
  title: '180 Pay | Multi-Gateway Payment Gateway, Direct UPI & Subscriptions',
  description:
    'Accept payments globally with 180 Pay: dual-gateway Razorpay + Stripe failover, Direct UPI, Bring Your Own Gateway (BYOG), dynamic Purchasing Power Parity across 135+ currencies, and automated subscriptions.',
  keywords: [
    '180 Pay',
    'payment gateway India',
    'Direct UPI payment gateway',
    'multi-gateway payment routing',
    'Razorpay Stripe failover',
    'Purchasing Power Parity pricing',
    'recurring subscription billing API',
  ],
  alternates: {
    canonical: `${SITE_URL}/pay`,
  },
};

export default function PayPage() {
  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: '180 Pay',
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web, iOS, Android',
    url: `${SITE_URL}/pay`,
    description:
      'Dual-gateway Razorpay + Stripe checkout, Direct UPI, Bring Your Own Gateway (BYOG), dynamic Purchasing Power Parity across 135+ currencies, recurring subscriptions, and double-entry ledgers.',
    provider: {
      '@type': 'Organization',
      name: 'SIMPLICION PRIVATE LIMITED',
      url: SITE_URL,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }}
      />
      <PayShowcase />
    </>
  );
}
