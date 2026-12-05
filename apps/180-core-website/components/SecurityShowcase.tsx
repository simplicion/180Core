'use client';

import React from 'react';
import {
  ArrowRight,
  ExternalLink,
  FileCheck2,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { API_URL, developerLink, docsLink } from '@/lib/urls';

const SECURITY_CONTROLS = [
  {
    code: 'SEC-01',
    icon: KeyRound,
    title: 'Asymmetric RSA-256 Signing & JWKS Rotation',
    description:
      'Every access and ID token is signed with RS256 private keys. Public verification keys are published at /.well-known/jwks.json with safe rotation grace periods.',
    spec: 'ALG: RS256 · JWKS',
  },
  {
    code: 'SEC-02',
    icon: Lock,
    title: 'Mandatory RFC 7636 PKCE (S256)',
    description:
      'All authorization code grants enforce SHA-256 Proof Key for Code Exchange to prevent authorization code interception on SPAs and native mobile apps.',
    spec: 'CHALLENGE: S256',
  },
  {
    code: 'SEC-03',
    icon: Webhook,
    title: 'HMAC-SHA256 Signed Webhooks & Replay Defense',
    description:
      'Downstream payment, subscription, and verification webhooks are signed using per-application secrets in X-180-Signature with timestamp tolerance checks.',
    spec: 'HEADER: X-180-SIGNATURE',
  },
  {
    code: 'SEC-04',
    icon: ShieldCheck,
    title: 'Short-Lived Tokens & Central Revocation',
    description:
      '15-minute ephemeral access tokens paired with 7-day rotating refresh tokens and instant session revocation via /api/oauth/revoke or the console.',
    spec: 'TTL: 900S · REVOCABLE',
  },
  {
    code: 'SEC-05',
    icon: ShieldAlert,
    title: 'Zero Hardcoded Secrets & Strict Isolation',
    description:
      'Per-application tenant and username isolation, Helmet security headers, distributed rate limiting, and dynamic KMS/environment secret injection.',
    spec: 'ISOLATION: PER-CLIENT',
  },
  {
    code: 'SEC-06',
    icon: FileCheck2,
    title: 'Sovereign Compliance Architecture',
    description:
      'Engineered with consent-first OAuth flows, immutable double-entry ledger auditing, and DPDP Act 2023 & RBI-ready data handling boundaries.',
    spec: 'AUDIT: DOUBLE-ENTRY',
  },
];

const DISCOVERY_ENDPOINTS = [
  { code: 'EP-01', label: 'OIDC Discovery Document', path: '/.well-known/openid-configuration' },
  { code: 'EP-02', label: 'JSON Web Key Set (JWKS)', path: '/.well-known/jwks.json' },
  { code: 'EP-03', label: 'API Gateway Health', path: '/health' },
];

export function SecurityShowcase() {
  return (
    <div className="bg-zinc-50/70 dark:bg-zinc-950">
      {/* Enterprise Hero Header */}
      <section className="relative border-b border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="bg-grid-architectural absolute inset-0 pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-20">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 border-b border-zinc-300 dark:border-zinc-800 pb-10">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-primary">
                <span className="h-1.5 w-1.5 bg-primary" />
                <span>Cryptography &amp; Security Doctrine // Spec v1.0</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-zinc-950 dark:text-white leading-[1.08]">
                Built on Open Standards.{' '}
                <span className="text-primary">Verifiable by Design.</span>
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
                Relying parties never store user passwords, shared JWT secrets, or raw card numbers. Every handshake and ledger entry is cryptographically verifiable.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
              <a
                href={docsLink('identity-jwks')}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 sm:px-4 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-primary text-[11px] sm:text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
              >
                <span className="truncate">JWKS SPECIFICATION</span>
                <ArrowRight className="h-3.5 w-3.5 text-primary shrink-0" />
              </a>
              <a
                href={developerLink('/dashboard')}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 sm:px-4 border border-primary bg-primary hover:bg-primary/90 text-[11px] sm:text-xs font-mono font-bold text-white inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
              >
                <span className="truncate">DEVELOPER CONSOLE</span>
              </a>
            </div>
          </div>

          {/* 3-Column Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 border-x border-b border-zinc-300 dark:border-zinc-800 divide-y sm:divide-y-0 sm:divide-x divide-zinc-300 dark:divide-zinc-800 bg-white dark:bg-zinc-950">
            <div className="p-4 flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-500">TOKEN SIGNATURE</span>
              <span className="font-bold text-zinc-950 dark:text-white">RSA-256 ASYMMETRIC</span>
            </div>
            <div className="p-4 flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-500">WEBHOOK INTEGRITY</span>
              <span className="font-bold text-zinc-950 dark:text-white">HMAC-SHA256</span>
            </div>
            <div className="p-4 flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-500">PKCE ENFORCEMENT</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">RFC 7636 S256</span>
            </div>
          </div>
        </div>
      </section>

      {/* Strict 1px Bordered 6-Cell Security Matrix */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          {SECURITY_CONTROLS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.code}
                className="p-6 border-r border-b border-zinc-300 dark:border-zinc-800 flex flex-col justify-between gap-5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="h-9 w-9 border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-primary flex items-center justify-center">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-zinc-500 border border-zinc-200 dark:border-zinc-800 px-2 py-0.5">
                      {item.code}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-zinc-950 dark:text-white tracking-tight">
                    {item.title}
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-semibold text-zinc-500">
                  {item.spec}
                </div>
              </div>
            );
          })}
        </div>

        {/* Public Discovery Endpoints Table */}
        <div className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <div className="px-6 py-4 border-b border-zinc-300 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-zinc-50 dark:bg-zinc-900/60">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-primary">
                Public Cryptographic Endpoints
              </span>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                Live Discovery Metadata
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">METHOD: GET · PUBLIC</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-300 dark:divide-zinc-800">
            {DISCOVERY_ENDPOINTS.map((ep) => (
              <a
                key={ep.path}
                href={`${API_URL}${ep.path}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-5 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <span className="text-[10px] font-mono text-zinc-400">{ep.code}</span>
                  <div className="text-xs font-bold text-zinc-950 dark:text-white">{ep.label}</div>
                  <div className="text-[11px] font-mono text-primary truncate">{ep.path}</div>
                </div>
                <ExternalLink className="h-4 w-4 text-zinc-400 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
