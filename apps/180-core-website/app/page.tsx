import React from 'react';
import type { Metadata } from 'next';
import { HeroSection } from '@/components/HeroSection';
import { ArchitectureAndCodeSection } from '@/components/ArchitectureAndCodeSection';
import { EcosystemStrip } from '@/components/EcosystemStrip';
import { SITE_URL } from '@/lib/urls';

export const metadata: Metadata = {
  title: '180 Core | Payment Gateway, OIDC Identity & Citizen KYC Infrastructure',
  description:
    'Integrate 180 Pay multi-gateway checkout (Direct UPI, Razorpay, Stripe, 135+ currencies) and 180 Identity (OIDC 1.0, PKCE, WhatsApp OTP, Passkeys, KYC) with one CDN script.',
  alternates: {
    canonical: `${SITE_URL}/`,
  },
};

export default function HomePage() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'What is 180 Core?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '180 Core is an enterprise infrastructure platform providing 180 Identity (OIDC 1.0, PKCE, 1-tap WhatsApp OTP, WebAuthn Passkeys), 180 Verify (government registry and ArcFace AI biometric KYC), and 180 Pay (dual-gateway Razorpay and Stripe checkout with Direct UPI and dynamic Purchasing Power Parity).',
        },
      },
      {
        '@type': 'Question',
        name: 'How do developers integrate 180 Pay and 180 Identity into a website or app?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Developers include a single auto-updating CDN script tag (180-core-sdk.min.js) with zero npm installation required, then call OneEighty.auth.signIn() for authentication or OneEighty.pay.checkout() for 1-click bottom-sheet and popup payments.',
        },
      },
      {
        '@type': 'Question',
        name: 'How does 180 Core handle token verification and webhook security?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Access and ID tokens are signed asymmetrically using RS256 private keys and verified against /.well-known/jwks.json with zero shared secrets. Payment and identity webhooks are signed with HMAC-SHA256 in the X-180-Signature header.',
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <HeroSection />
      <ArchitectureAndCodeSection />
      <EcosystemStrip />
    </>
  );
}
