'use client';

import React from 'react';
import { CorporateFooter } from '@workspace/ui';
import { API_URL, developerLink, docsLink, profileLink } from '@/lib/urls';

export function SiteFooter() {
  return (
    <CorporateFooter
      watermarkText="180 CORE"
      copyrightText={`© ${new Date().getFullYear()} SIMPLICION PRIVATE LIMITED (180 Core). All rights reserved.`}
      statusText="180core.cloud operational"
      contactInfo={{
        legalName: 'SIMPLICION PRIVATE LIMITED',
        cin: 'CIN: U62099DL2026PTC469027',
        address:
          'DPT 808B, F-79 & 80, DLF Prime Tower, Okhla Industrial Area Phase-I, New Delhi, South Delhi - 110020, Delhi, India',
        phone: '+91 9381420546',
        email: 'simplicion.com@gmail.com',
      }}
      columns={[
        {
          title: 'Product',
          links: [
            { label: '180 Identity (OIDC)', href: '/identity' },
            { label: '180 Verify (KYC)', href: '/identity#verify' },
            { label: '180 Pay Checkout', href: '/pay' },
            { label: 'Security', href: '/security' },
          ],
        },
        {
          title: '180 Pay',
          links: [
            { label: 'Hosted Payment Links', href: '/products/pay' },
            { label: 'Direct UPI Rails', href: '/pay' },
            { label: 'Multi-Gateway Failover', href: '/pay' },
            { label: 'Geo-Pricing Engine', href: '/pay' },
          ],
        },
        {
          title: 'Developers',
          links: [
            { label: 'Documentation', href: docsLink(), external: true },
            { label: 'Developer Console', href: developerLink('/dashboard'), external: true },
            { label: 'SDK Reference', href: docsLink(), external: true },
            { label: 'API Status', href: `${API_URL}/health`, external: true },
          ],
        },
        {
          title: 'Portals',
          links: [
            { label: '180 Profile & Wallet', href: profileLink(), external: true },
            { label: 'Developer Portal', href: developerLink('/apps'), external: true },
            { label: 'Billing & Plans', href: developerLink('/billing'), external: true },
          ],
        },
        {
          title: 'Company',
          links: [
            { label: 'Contact Us', href: '/contact' },
            { label: 'Encryption Standards', href: '/security' },
            { label: 'Webhook Signatures', href: '/security' },
            { label: 'Domain Whitelisting', href: '/security' },
          ],
        },
        {
          title: 'Legal',
          links: [
            { label: 'Trust & Safety', href: '/security' },
            { label: 'Privacy Policy', href: '/security' },
            { label: 'Terms of Service', href: '/security' },
          ],
        },
      ]}
    />
  );
}
