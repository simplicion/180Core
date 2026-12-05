'use client';

import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck,
  Key,
  ScanLine,
  Shield,
} from 'lucide-react';
import { Button, StatusBadge } from '@workspace/ui';
import { use180Identity, OneEightyVerify } from '@workspace/identity-sdk';
import toast from 'react-hot-toast';
import { DEMO_CLIENT_ID, developerLink, docsLink } from '@/lib/urls';

export function HeroSection() {
  const { launch180Identity, isOpeningIdentity } = use180Identity(DEMO_CLIENT_ID);

  const handleIdentityDemo = () => {
    launch180Identity({
      clientId: DEMO_CLIENT_ID,
      onSuccess: (res) => {
        toast.success(`Authenticated as ${res.user?.name || res.user?.email || '180 User'}`);
      },
      onError: (err) => {
        toast.error(err?.message || 'Unable to launch 180 Identity popup');
      },
    });
  };

  const handleVerifyDemo = () => {
    OneEightyVerify.launch({
      clientId: DEMO_CLIENT_ID,
      documents: ['PAN', 'DRIVING_LICENSE', 'BANK_ACCOUNT', 'FACE_MATCH'],
      onSuccess: (res) => {
        toast.success(`180 Verify ${res.status} (Session: ${res.sessionId})`);
      },
      onError: (err) => {
        toast.error(err?.message || 'Unable to launch 180 Verify');
      },
    });
  };

  return (
    <section className="relative overflow-hidden border-b border-border bg-surface">
      <div className="bg-grid-architectural absolute inset-0 pointer-events-none" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-20 pb-24 md:pt-28 md:pb-32">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <div className="flex justify-center">
            <StatusBadge tone="brand">
              Sovereign Identity, Passkeys &amp; Payment Infrastructure
            </StatusBadge>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground leading-[1.08]">
            The Institutional Core for{' '}
            <span className="text-primary">Identity &amp; Payments.</span>
          </h1>

          <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Deploy passwordless OpenID Connect authentication, official KYC verification,
            and multi-gateway payment routing from a single unified control plane.
          </p>

          {/* Primary CTAs */}
          <div className="grid grid-cols-2 sm:flex sm:flex-row items-center justify-center gap-2.5 sm:gap-3 pt-2 max-w-md sm:max-w-none mx-auto">
            <Button size="lg" asChild className="w-full sm:w-auto px-4 sm:px-7 text-xs sm:text-sm">
              <a href={developerLink('/dashboard')} target="_blank" rel="noopener noreferrer">
                <span>Start Building</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </a>
            </Button>

            <Button variant="outline" size="lg" asChild className="w-full sm:w-auto px-4 sm:px-7 text-xs sm:text-sm">
              <a href={docsLink()} target="_blank" rel="noopener noreferrer">
                <BookOpen className="h-4 w-4 text-primary shrink-0" />
                <span>Documentation</span>
              </a>
            </Button>
          </div>

          {/* Interactive SDK Bar */}
          <div className="pt-6">
            <div className="grid grid-cols-[1fr_auto_1fr] sm:inline-flex sm:flex-row items-center gap-1 sm:gap-2.5 p-1.5 sm:p-2 rounded-none border border-border bg-background max-w-md sm:max-w-none mx-auto">
              <button
                type="button"
                onClick={handleIdentityDemo}
                disabled={isOpeningIdentity}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-none text-[11px] sm:text-xs font-semibold text-foreground hover:bg-surface border border-transparent hover:border-border transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Key className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{isOpeningIdentity ? 'Opening...' : 'Live Demo: 180 Identity'}</span>
              </button>

              <span className="h-4 w-px bg-border shrink-0" />

              <button
                type="button"
                onClick={handleVerifyDemo}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-none text-[11px] sm:text-xs font-semibold text-foreground hover:bg-surface border border-transparent hover:border-border transition-colors cursor-pointer whitespace-nowrap"
              >
                <ScanLine className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Live Demo: 180 Verify KYC</span>
              </button>
            </div>
          </div>

          {/* Trust Strip */}
          <div className="pt-8 flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-8 gap-y-2.5 text-[11px] sm:text-xs font-medium text-subtle-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-primary" />
              FIDO2 Passkeys &amp; RS256 OIDC
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileCheck className="h-3.5 w-3.5 text-primary" />
              Multi-Gateway Payment Failover
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
              AES-256-GCM Encrypted Secrets
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
