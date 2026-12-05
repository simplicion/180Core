'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard as DLIcon,
  ExternalLink,
  Eye,
  FileText,
  Key,
  Lock,
  ScanLine,
  Shield,
  Smartphone,
  Terminal,
  Users,
} from 'lucide-react';
import { Button, PlatformModal } from '@workspace/ui';
import { use180Identity, OneEightyVerify } from '@workspace/identity-sdk';
import toast from 'react-hot-toast';
import { API_URL, DEMO_CLIENT_ID, PROFILE_URL, developerLink, docsLink } from '@/lib/urls';

type IdentityCodeTab = 'cdn-auth' | 'verify' | 'nextauth' | 'node' | 'python';

const CODE_SNIPPETS: Record<IdentityCodeTab, { label: string; filename: string; code: string }> = {
  'cdn-auth': {
    label: '1. Auth CDN',
    filename: 'auth.html',
    code: `<!-- Load Auto-Updating CDN Script (No npm install) -->
<script src="${PROFILE_URL}/sdk/v1/180-core-sdk.min.js" async></script>

<script>
  function handleSignIn() {
    window.OneEighty.auth.signIn({
      clientId: 'YOUR_180_CLIENT_ID',
      uxMode: 'bottom_sheet',
      onSuccess: ({ tokens, user }) => {
        console.log('Verified RS256 Access Token:', tokens.accessToken);
        console.log('User:', user.email);
      },
    });
  }
</script>`,
  },
  verify: {
    label: '2. 180 Verify',
    filename: 'verify.html',
    code: `<!-- Load Auto-Updating CDN Script (No npm install) -->
<script src="${PROFILE_URL}/sdk/v1/180-core-sdk.min.js" async></script>

<script>
  function runCitizenVerification() {
    window.OneEightyVerify.launch({
      clientId: 'YOUR_180_CLIENT_ID',
      documents: ['PAN', 'DRIVING_LICENSE', 'BANK_ACCOUNT', 'FACE_MATCH'],
      onSuccess: ({ sessionId, status }) => {
        console.log('Verification Complete:', status, sessionId);
      },
    });
  }
</script>`,
  },
  nextauth: {
    label: '3. NextAuth OIDC',
    filename: 'auth/[...nextauth].ts',
    code: `// NextAuth.js OIDC Configuration (RFC 6749 / OpenID Connect)
export const authOptions = {
  providers: [
    {
      id: '180-identity',
      name: '180 Identity',
      type: 'oauth',
      wellKnown: '${API_URL}/.well-known/openid-configuration',
      clientId: process.env.ONE_EIGHTY_CLIENT_ID,
      clientSecret: process.env.ONE_EIGHTY_CLIENT_SECRET,
      authorization: { params: { scope: 'openid identity:profile identity:email' } },
      idToken: true,
    },
  ],
};`,
  },
  node: {
    label: '4. Node.js JWKS',
    filename: 'verify-token.ts',
    code: `import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('${API_URL}/certs/jwks.json'));

export async function verify180BearerToken(token: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    algorithms: ['RS256'],
    issuer: '${PROFILE_URL}',
    audience: process.env.ONE_EIGHTY_CLIENT_ID,
  });
  return payload;
}`,
  },
  python: {
    label: '5. Python FastAPI',
    filename: 'auth.py',
    code: `import jwt
from jwt import PyJWKClient

jwks_client = PyJWKClient("${API_URL}/certs/jwks.json")

def verify_180_token(token: str):
    signing_key = jwks_client.get_signing_key_from_jwt(token)
    return jwt.decode(
        token,
        signing_key.key,
        algorithms=["RS256"],
        audience=ONE_EIGHTY_CLIENT_ID,
    )`,
  },
};

const AUTH_CAPABILITIES = [
  {
    code: 'ID-01',
    icon: Smartphone,
    title: 'Zero-Password WhatsApp & SMS OTP',
    description:
      'Frictionless 1-tap authentication via WhatsApp Business OTP, SMS, Google SSO, and FIDO2 WebAuthn passkeys.',
    spec: 'AUTH: PASSKEY · OTP · OIDC',
  },
  {
    code: 'ID-02',
    icon: Lock,
    title: 'Asymmetric RS256 & Remote JWKS',
    description:
      'Every access and ID token is signed with RSA private keys. Verify tokens locally via /.well-known/jwks.json with zero shared secrets.',
    spec: 'ALG: RS256 · PKCE S256',
  },
  {
    code: 'ID-03',
    icon: Users,
    title: 'Per-App Identity Isolation',
    description:
      'Unique per-application usernames and scoped consent claims prevent cross-origin tracking or credential correlation.',
    spec: 'ISOLATION: TENANT-SCOPED',
  },
];

const VERIFY_MODULES = [
  {
    code: 'KYC-01',
    icon: FileText,
    title: 'Income Tax PAN',
    detail: 'Real-time PAN registry verification with strict DOB & legal name consensus.',
  },
  {
    code: 'KYC-02',
    icon: DLIcon,
    title: 'Driving License & RC',
    detail: 'MoRTH Sarathi & Vahan registry lookup for license validity and vehicle ownership.',
  },
  {
    code: 'KYC-03',
    icon: Building2,
    title: 'Bank IMPS Penny Drop',
    detail: 'Instant ₹1 IMPS account verification and NPCI UPI VPA ownership match.',
  },
  {
    code: 'KYC-04',
    icon: Eye,
    title: 'ArcFace AI Biometrics',
    detail: '512-D normalized vector face match with eye-blink liveness anti-spoofing.',
  },
];

export function IdentityShowcase() {
  const { launch180Identity, isOpeningIdentity } = use180Identity(DEMO_CLIENT_ID);
  const [activeCodeTab, setActiveCodeTab] = useState<IdentityCodeTab>('cdn-auth');
  const [copied, setCopied] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [authPayload, setAuthPayload] = useState<any>(null);

  const activeSnippet = CODE_SNIPPETS[activeCodeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.code);
      setCopied(true);
      toast.success('Code copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard access unavailable');
    }
  };

  const handleLaunchAuth = () => {
    launch180Identity({
      clientId: DEMO_CLIENT_ID,
      onSuccess: (res) => {
        setAuthPayload(res);
        setShowDemoModal(true);
        toast.success(`Authenticated as ${res.user?.name || res.user?.phone || res.user?.email || '180 User'}`);
      },
      onError: (err) => {
        toast.error(err?.message || 'Unable to open 180 Identity');
      },
    });
  };

  const handleLaunchVerify = () => {
    OneEightyVerify.launch({
      clientId: DEMO_CLIENT_ID,
      documents: ['PAN', 'DRIVING_LICENSE', 'BANK_ACCOUNT', 'FACE_MATCH'],
      onSuccess: (res) => {
        setAuthPayload(res);
        setShowDemoModal(true);
        toast.success(`180 Verify ${res.status} (Session: ${res.sessionId})`);
      },
      onError: (err) => {
        toast.error(err?.message || 'Unable to open 180 Verify');
      },
    });
  };

  return (
    <div className="bg-zinc-50/70 dark:bg-zinc-950">
      {/* Enterprise Hero + 4-Column Spec Bar */}
      <section className="relative border-b border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="bg-grid-architectural absolute inset-0 pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20 space-y-10">
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <Link
              href="/"
              className="font-semibold text-zinc-500 hover:text-zinc-950 dark:hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>180 CORE</span>
            </Link>
            <span className="text-zinc-400">/</span>
            <span className="font-bold text-primary uppercase">180 IDENTITY &amp; VERIFY</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 border-b border-zinc-300 dark:border-zinc-800 pb-10">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-primary">
                <span className="h-1.5 w-1.5 bg-primary" />
                <span>Universal Authentication Protocol // OIDC 1.0</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-zinc-950 dark:text-white leading-[1.08]">
                Universal Authentication.{' '}
                <span className="text-primary">One-Tap WhatsApp &amp; Google SSO.</span>
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
                Provide your users instant passwordless access with their universal 180 Profile. Standard OpenID Connect 1.0, RFC 7636 PKCE, and cryptographic RS256 asymmetric token verification.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={handleLaunchAuth}
                disabled={isOpeningIdentity}
                className="h-11 px-3 sm:px-4 border border-primary bg-primary hover:bg-primary/90 text-white font-mono font-bold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Key className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span className="truncate">{isOpeningIdentity ? 'CONNECTING...' : 'TEST 180 IDENTITY'}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-80 shrink-0 hidden sm:inline" />
              </button>
              <button
                type="button"
                onClick={handleLaunchVerify}
                className="h-11 px-3 sm:px-4 border border-emerald-600 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer"
              >
                <ScanLine className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span className="truncate">TEST 180 VERIFY</span>
              </button>
              <a
                href={docsLink('identity-verify')}
                target="_blank"
                rel="noopener noreferrer"
                className="col-span-2 sm:col-span-1 h-11 px-4 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-primary text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Code2 className="h-4 w-4 text-primary" />
                <span>DOCS</span>
                <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 border border-zinc-300 dark:border-zinc-800 divide-y sm:divide-y-0 sm:divide-x divide-zinc-300 dark:divide-zinc-800 bg-white dark:bg-zinc-950">
            {[
              { value: 'RS256', label: 'Asymmetric JWKS Keys' },
              { value: '1-TAP', label: 'WhatsApp & Google Login' },
              { value: 'OIDC 1.0', label: 'Standard Spec Compliant' },
              { value: 'PKCE S256', label: 'Mobile & SPA Security' },
            ].map((stat) => (
              <div key={stat.value} className="p-4">
                <div className="text-base font-black font-mono text-zinc-950 dark:text-white">{stat.value}</div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content Grids */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        {/* 3-Column Auth Capabilities */}
        <div className="grid grid-cols-1 md:grid-cols-3 border-t border-l border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          {AUTH_CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.code}
                className="p-6 border-r border-b border-zinc-300 dark:border-zinc-800 flex flex-col justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors"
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
                  <h2 className="text-sm font-bold text-zinc-950 dark:text-white">{item.title}</h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{item.description}</p>
                </div>
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-semibold text-zinc-500">
                  {item.spec}
                </div>
              </div>
            );
          })}
        </div>

        {/* 180 Verify Suite */}
        <div id="verify" className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <div className="px-6 py-4 border-b border-zinc-300 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-zinc-50 dark:bg-zinc-900/60">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                180 Verify // Sovereign Document &amp; Biometric Suite
              </span>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                Trustless Citizen KYC Registries
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">API SETU · ARCFACE 512-D</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-300 dark:divide-zinc-800">
            {VERIFY_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.code} className="p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-[10px] font-mono text-zinc-400">{mod.code}</span>
                  </div>
                  <h3 className="text-xs font-bold text-zinc-950 dark:text-white">{mod.title}</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{mod.detail}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Strict 1px Bordered Code Terminal */}
        <div className="border border-zinc-300 dark:border-zinc-800 bg-zinc-950 text-zinc-100">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-zinc-800 bg-zinc-900">
            <div className="flex flex-wrap items-center gap-1">
              {(Object.keys(CODE_SNIPPETS) as IdentityCodeTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveCodeTab(tab)}
                  className={`min-h-[32px] px-3 py-1 text-[11px] font-mono font-semibold uppercase tracking-wide border transition-colors cursor-pointer ${
                    activeCodeTab === tab
                      ? 'bg-primary border-primary text-white'
                      : 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
                  }`}
                >
                  {CODE_SNIPPETS[tab].label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="h-8 px-3 border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-[11px] font-mono text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'COPIED' : 'COPY'}</span>
            </button>
          </div>
          <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800/80 text-[11px] font-mono text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5 text-primary" />
              {activeSnippet.filename}
            </span>
            <span>180 IDENTITY // INTEGRATION SPEC</span>
          </div>
          <pre className="p-5 text-xs text-zinc-200 overflow-x-auto leading-relaxed font-mono">
            <code>{activeSnippet.code}</code>
          </pre>
        </div>

        {/* Bottom Enterprise Console Bar */}
        <div className="border border-zinc-800 bg-zinc-950 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 text-white">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              <Shield className="h-3.5 w-3.5" />
              Sovereign Identity Infrastructure
            </span>
            <h2 className="text-xl font-black text-white">Register Your OAuth Application</h2>
            <p className="text-xs text-zinc-400">
              Generate your Client ID, configure Allowed Origins, and test 180 Identity &amp; Verify.
            </p>
          </div>
          <a
            href={developerLink('/dashboard')}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 bg-white hover:bg-zinc-200 text-zinc-950 font-mono font-bold text-xs inline-flex items-center gap-2 shrink-0 transition-colors"
          >
            <span>OPEN DEVELOPER CONSOLE</span>
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>

      {/* Demo Result Modal */}
      <PlatformModal
        isOpen={showDemoModal && !!authPayload}
        onClose={() => setShowDemoModal(false)}
        title="180 Identity Handshake Verified"
        icon={CheckCircle2}
        iconBgClass="bg-emerald-500/10"
        iconColorClass="text-emerald-600 dark:text-emerald-400"
        maxWidthClass="max-w-md"
      >
        {authPayload && (
          <div className="space-y-4 text-zinc-900 dark:text-white">
            <pre className="p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-[11px] font-mono overflow-x-auto max-h-64">
              {JSON.stringify(authPayload, null, 2)}
            </pre>
            <Button
              type="button"
              onClick={() => setShowDemoModal(false)}
              className="w-full h-10 rounded-none bg-primary hover:bg-primary/90 text-white font-mono font-bold text-xs"
            >
              CLOSE
            </Button>
          </div>
        )}
      </PlatformModal>
    </div>
  );
}
