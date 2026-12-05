'use client';

import React, { useState } from 'react';
import { Check, Code2, Copy, Lock, Server, ShieldCheck, Terminal, Webhook } from 'lucide-react';
import { Button, Card, CardContent } from '@workspace/ui';
import toast from 'react-hot-toast';

type TabId = 'auth' | 'verify' | 'elements' | 'webhook';

const PAY_CDN_BASE = process.env.NEXT_PUBLIC_PAY_URL || '';
const PROFILE_CDN_BASE = process.env.NEXT_PUBLIC_PROFILE_URL || '';

const CODE_SNIPPETS: Record<TabId, { label: string; filename: string; code: string }> = {
  auth: {
    label: '180 Identity CDN',
    filename: 'auth.html',
    code: `<script src="${PROFILE_CDN_BASE}/sdk/v1/180-core-sdk.min.js" async></script>

<script>
  await window.OneEighty.signIn({
    clientId: 'YOUR_180_CLIENT_ID',
    uxMode: 'bottom_sheet', // 'bottom_sheet' | 'popup' | 'redirect'
    onSuccess: ({ tokens, user }) => {
      console.log('Verified RS256 Access Token:', tokens.accessToken);
      console.log('User:', user.email);
    },
  });
</script>`,
  },
  verify: {
    label: '180 Verify CDN',
    filename: 'verify.html',
    code: `<script src="${PROFILE_CDN_BASE}/sdk/v1/180-core-sdk.min.js" async></script>

<script>
  await window.OneEightyVerify.launch({
    clientId: 'YOUR_180_CLIENT_ID',
    documents: ['PAN', 'DRIVING_LICENSE', 'BANK_ACCOUNT', 'FACE_MATCH'],
    onSuccess: (session) => {
      console.log('Verified Citizen KYC:', session.status);
      console.log('Session ID:', session.sessionId);
    },
  });
</script>`,
  },
  elements: {
    label: '180 Pay CDN',
    filename: 'index.html',
    code: `<script src="${PAY_CDN_BASE}/sdk/v1/180-core-sdk.min.js" async></script>

<one-eighty-auth-button
  client-id="180_client_your_app_id"
  ux-mode="bottom_sheet"
  label="Sign in with 180"
></one-eighty-auth-button>

<one-eighty-pay-button
  client-id="180_client_your_app_id"
  amount="149"
  currency="INR"
  title="Pro Plan"
></one-eighty-pay-button>`,
  },
  webhook: {
    label: 'HMAC Webhooks',
    filename: 'verify-webhook.ts',
    code: `import crypto from 'crypto';

export function verify180Webhook(rawBody: Buffer, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(expected, 'utf8'),
    Buffer.from(signature, 'utf8')
  );
}`,
  },
};

const ARCHITECTURE_PILLARS = [
  {
    icon: Lock,
    title: 'Asymmetric RS256 JWKS',
    description:
      'Tokens are signed with RSA private keys and verified locally against /.well-known/jwks.json with zero shared secrets.',
  },
  {
    icon: ShieldCheck,
    title: 'Per-App Identity Isolation',
    description:
      'Usernames and consent scopes are isolated per OAuth client, preventing cross-application collisions or leaks.',
  },
  {
    icon: Webhook,
    title: 'Replay-Safe Webhooks',
    description:
      'Every identity, authentication, and KYC event carries an X-180-Signature HMAC-SHA256 digest and timestamp validation.',
  },
  {
    icon: Server,
    title: 'Web, Mobile & Server Native',
    description:
      'Drop-in TypeScript SDK, framework-agnostic Web Components, mobile WebView bridges, and standard OAuth 2.0 REST APIs.',
  },
];

export function ArchitectureAndCodeSection() {
  const [activeTab, setActiveTab] = useState<TabId>('auth');
  const [copied, setCopied] = useState(false);

  const snippet = CODE_SNIPPETS[activeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      toast.success('Snippet copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard access unavailable');
    }
  };

  return (
    <section className="border-y border-zinc-300 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-20 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-300 dark:border-zinc-800 pb-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-primary">
              <span className="h-1.5 w-1.5 bg-primary" />
              Developer Experience // Spec v1.0
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-950 dark:text-white">
              One SDK. Every Surface.
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Drop-in auto-updating CDN script for authentication, citizen KYC, and 180 Pay checkout without maintaining custom forms or verification screens.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-600 dark:text-zinc-400 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 shrink-0">
            <span>ZERO-INSTALL CDN</span>
            <span className="text-zinc-400">|</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">RS256 · HMAC-SHA256</span>
          </div>
        </div>

        {/* Equal 50/50 Enterprise Split Container with Strict 1px Borders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950 items-stretch">
          {/* Left 50%: Code Terminal */}
          <div className="flex flex-col bg-zinc-950 text-zinc-100 border-b lg:border-b-0 lg:border-r border-zinc-300 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-zinc-800 bg-zinc-900">
              <div className="flex flex-wrap items-center gap-1">
                {(Object.keys(CODE_SNIPPETS) as TabId[]).map((tabId) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={`min-h-[32px] px-3 py-1 text-[11px] font-mono font-semibold uppercase tracking-wide border transition-colors cursor-pointer ${
                      activeTab === tabId
                        ? 'bg-primary border-primary text-white'
                        : 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
                    }`}
                  >
                    {CODE_SNIPPETS[tabId].label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="h-8 px-3 border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-[11px] font-mono text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>COPIED</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>COPY</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800/80 text-[11px] font-mono text-zinc-400 bg-zinc-950">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-primary" />
                {snippet.filename}
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-500">
                <Code2 className="h-3 w-3" />
                180-core-sdk.min.js · CDN
              </span>
            </div>

            <pre className="flex-1 p-5 text-xs leading-relaxed overflow-x-auto text-zinc-200 font-mono">
              <code>{snippet.code}</code>
            </pre>

            <div className="px-4 py-2.5 border-t border-zinc-800 bg-zinc-900/50 flex items-center justify-between text-[10px] font-mono text-zinc-500">
              <span>RUNTIME: BROWSER / EDGE</span>
              <span>AUTO-UPDATING SCRIPT</span>
            </div>
          </div>

          {/* Right 50%: Equal-Height Architectural Specifications */}
          <div className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            {ARCHITECTURE_PILLARS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex-1 p-5 flex items-start justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="h-9 w-9 border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-primary flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-zinc-950 dark:text-white tracking-tight">
                        {item.title}
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-zinc-400 dark:text-zinc-500 border border-zinc-200 dark:border-zinc-800 px-2 py-0.5 shrink-0">
                    0{idx + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
