import React from 'react';
import type { Metadata } from 'next';
import { IdentityShowcase } from '@/components/IdentityShowcase';
import { SITE_URL } from '@/lib/urls';

export const metadata: Metadata = {
  title: '180 Identity & 180 Verify | OIDC SSO, WhatsApp OTP, Passkeys & KYC',
  description:
    'Drop-in OpenID Connect 1.0 authentication with RFC 7636 PKCE, 1-tap WhatsApp OTP, Google SSO, FIDO2 passkeys, and 180 Verify government & ArcFace AI biometric KYC.',
  keywords: [
    '180 Identity',
    '180 Verify',
    'OIDC identity provider',
    'WhatsApp OTP login',
    'passwordless authentication SDK',
    'FIDO2 WebAuthn passkeys',
    'PAN DL bank KYC verification API',
    'ArcFace face match KYC',
  ],
  alternates: {
    canonical: `${SITE_URL}/identity`,
  },
};

export default function IdentityPage() {
  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: '180 Identity & 180 Verify',
    applicationCategory: 'SecurityApplication',
    operatingSystem: 'Web, iOS, Android',
    url: `${SITE_URL}/identity`,
    description:
      'Universal OpenID Connect 1.0 authentication, 1-tap WhatsApp OTP, FIDO2 passkeys, API Setu government document verification, and ArcFace AI biometrics.',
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
      <IdentityShowcase />
    </>
  );
}
