import React from 'react';
import type { Metadata } from 'next';

const DEVELOPERS_URL = (process.env.NEXT_PUBLIC_DEVELOPERS_URL || 'https://developer.180core.cloud').replace(/\/+$/, '');

export const metadata: Metadata = {
  title: '180 Core Developer Docs | Integrate 180 Pay & 180 Identity SDK',
  description:
    'Copy-paste integration guides for 180 Pay (Direct UPI, Razorpay, Stripe, subscriptions, webhooks) and 180 Identity (OIDC 1.0, PKCE, WhatsApp OTP, RS256 JWKS, 180 Verify KYC).',
  keywords: [
    '180 Pay integration',
    '180 Identity SDK',
    '180 Core API docs',
    'OIDC PKCE integration',
    'RS256 JWKS verification',
    'Direct UPI payment gateway SDK',
  ],
  alternates: {
    canonical: `${DEVELOPERS_URL}/docs`,
  },
  openGraph: {
    title: '180 Core Developer Docs | 180 Pay & 180 Identity Integration',
    description:
      'Integrate 180 Pay checkout and 180 Identity OIDC authentication in minutes using a single CDN script tag.',
    url: `${DEVELOPERS_URL}/docs`,
    type: 'website',
  },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
