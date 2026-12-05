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
          label: '180 Pay',
          href: '/pay',
        },
        {
          label: '180 Identity',
          href: '/identity',
        },
        {
          label: 'Security',
          href: '/security',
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
