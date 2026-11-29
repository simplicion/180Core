'use client';

import React from 'react';
import Link from 'next/link';
import { CorporateHeader, OneEightyCoreLogo } from '@workspace/ui';
import { ThemeToggle } from './ThemeToggle';
import { developerLink, docsLink, profileLink } from '@/lib/urls';

export function SiteHeader() {
  return (
    <CorporateHeader
      brand={
        <Link href="/" className="flex items-center gap-2.5">
          <OneEightyCoreLogo variant="compact" height={28} />
        </Link>
      }
      navItems={[
        {
          label: 'Product',
          children: [
            {
              label: '180 Identity (OIDC)',
              href: '/identity',
              description: 'Passwordless OpenID Connect, passkeys, and biometric KYC.',
            },
            {
              label: '180 Pay',
              href: '/pay',
              description: 'Multi-gateway checkout, Direct UPI, and instant payment links.',
            },
            {
              label: 'Security & Compliance',
              href: '/security',
              description: 'AES-256-GCM encryption, signed webhooks, and audit trails.',
            },
          ],
        },
        {
          label: '180 Pay',
          href: '/pay',
        },
        {
          label: 'Identity',
          href: '/identity',
        },
        {
          label: 'Docs',
          href: docsLink(),
        },
      ]}
      rightSlot={<ThemeToggle />}
      secondaryAction={{
        label: '180 Profile',
        href: profileLink(),
      }}
      primaryAction={{
        label: 'Developer Console',
        href: developerLink('/dashboard'),
      }}
    />
  );
}
