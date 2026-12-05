import React from 'react';
import type { Metadata } from 'next';
import { SecurityShowcase } from '@/components/SecurityShowcase';
import { SITE_URL } from '@/lib/urls';

export const metadata: Metadata = {
  title: 'Security & Cryptography | RS256 JWKS, RFC 7636 PKCE & HMAC Webhooks',
  description:
    'Cryptographic architecture of 180 Core: asymmetric RS256 JWKS rotation, mandatory RFC 7636 S256 PKCE, HMAC-SHA256 webhooks, and DPDP Act 2023 compliance.',
  keywords: [
    'RS256 JWKS authentication',
    'RFC 7636 PKCE',
    'HMAC-SHA256 webhooks',
    'DPDP Act 2023 compliance',
    '180 Core security',
  ],
  alternates: {
    canonical: `${SITE_URL}/security`,
  },
  openGraph: {
    title: 'Security & Cryptography | 180 Core',
    description:
      'Asymmetric RS256 JWKS signing, mandatory PKCE, HMAC-SHA256 signed webhooks, and double-entry ledger auditing.',
    url: `${SITE_URL}/security`,
    type: 'website',
  },
};

export default function SecurityPage() {
  return <SecurityShowcase />;
}
