'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  DollarSign,
  ExternalLink,
  Globe2,
  Layers,
  Repeat,
  Server,
  ShieldCheck,
  Terminal,
  Wallet,
} from 'lucide-react';
import { Button, Input, PlatformModal } from '@workspace/ui';
import { use180Pay } from '@workspace/identity-sdk';
import toast from 'react-hot-toast';
import { API_URL, PAY_URL, developerLink, docsLink } from '@/lib/urls';

type PayCodeTab = 'checkout' | 'server-session' | 'flutter' | 'webhook' | 'node' | 'python';

const CODE_SNIPPETS: Record<PayCodeTab, { label: string; filename: string; code: string }> = {
  checkout: {
    label: '1. Frontend CDN',
    filename: 'checkout.html',
    code: `<!-- 1. Load Auto-Updating CDN Script (No npm install) -->
<script src="${PAY_URL}/sdk/v1/180-core-sdk.min.js" async></script>

<script>
  function handlePurchase(sessionId, order) {
    window.OneEighty.pay.checkout({
      sessionId: sessionId,
      amount: order.amount,       // Whole units (e.g. 499 for INR 499)
      currency: order.currency,   // Any ISO 4217 code (INR, USD, EUR...)
      title: order.title,
      uxMode: 'bottom_sheet',
      onSuccess: (res) => {
        console.log('Payment captured:', res.transactionId, res.orderId);
      },
    });
  }
</script>`,
  },
  'server-session': {
    label: '2. Server Session',
    filename: 'create-session.ts',
    code: `// Server-Side Signed Checkout Session
const response = await fetch('${API_URL}/api/v1/checkout/sessions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    clientId: process.env.ONE_EIGHTY_CLIENT_ID,
    clientSecret: process.env.ONE_EIGHTY_CLIENT_SECRET,
    amount: 499, // Whole units (499 = ₹499 INR)
    currency: 'INR',
    title: 'Pro Developer Plan',
    metadata: { orderId: 'ord_12345' },
    returnUrl: 'https://yourapp.com/checkout/success',
  }),
});
const { sessionId, checkoutUrl } = await response.json();`,
  },
  flutter: {
    label: '3. Flutter / Dart',
    filename: '180_pay_service.dart',
    code: `// Flutter 3.24+ / Dart Integration for 180 Pay Hosted Checkout
import 'package:url_launcher/url_launcher.dart';

Future<void> launch180Checkout({required String checkoutUrl}) async {
  final uri = Uri.parse(checkoutUrl);
  if (await canLaunchUrl(uri)) {
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }
}`,
  },
  webhook: {
    label: '4. Webhook Verify',
    filename: 'webhook-server.ts',
    code: `// Cryptographic 2-Way Payment Verification with Replay Defense
import crypto from 'crypto';
import express from 'express';

const app = express();
app.use('/api/webhooks/180-pay', express.raw({ type: '*/*' }));

app.post('/api/webhooks/180-pay', (req, res) => {
  const sig = String(req.headers['x-180-signature'] || '');
  const ts = String(req.headers['x-180-timestamp'] || '');
  const payload = ts ? \`\${ts}.\${req.body.toString('utf8')}\` : req.body.toString('utf8');
  const expected = crypto.createHmac('sha256', process.env.ONE_EIGHTY_WEBHOOK_SECRET!).update(payload).digest('hex');

  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(401).json({ error: 'Invalid signature' });
  }
  return res.status(200).json({ received: true });
});`,
  },
  node: {
    label: 'Node.js HMAC',
    filename: 'verify-hmac.ts',
    code: `import crypto from 'crypto';

export function verifyWebhook(rawBody: string, signature: string, timestamp: string, secret: string) {
  const payload = timestamp ? \`\${timestamp}.\${rawBody}\` : rawBody;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const bufA = Buffer.from(signature);
  const bufB = Buffer.from(expected);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}`,
  },
  python: {
    label: 'Python FastAPI',
    filename: 'payment_handler.py',
    code: `import hmac, hashlib, time
from fastapi import FastAPI, Header, HTTPException, Request

app = FastAPI()

@app.post("/webhooks/180-pay")
async def handle_180_webhook(
    request: Request,
    x_180_signature: str = Header(None),
    x_180_timestamp: str = Header(None),
):
    raw_body = await request.body()
    if x_180_timestamp and abs(int(time.time()) - int(x_180_timestamp)) > 300:
        raise HTTPException(status_code=401, detail="Expired timestamp")
    payload = f"{x_180_timestamp}.".encode() + raw_body if x_180_timestamp else raw_body
    expected = hmac.new(WEBHOOK_SECRET.encode(), payload, hashlib.sha256).hexdigest()
    if not hmac.compare_digest((x_180_signature or "").strip(), expected):
        raise HTTPException(status_code=401, detail="Invalid HMAC signature")
    return {"received": True}`,
  },
};

const PAY_CAPABILITIES = [
  {
    code: 'PAY-01',
    icon: CreditCard,
    title: 'Dual-Gateway Routing & BYOG',
    description:
      'Route India traffic through Razorpay (UPI, RuPay, Netbanking) and global cards through Stripe, or plug in your own merchant gateway keys.',
    spec: 'RAILS: RAZORPAY · DIRECT UPI',
  },
  {
    code: 'PAY-02',
    icon: Globe2,
    title: 'Dynamic Geo-Pricing (PPP)',
    description:
      'Automatically detect visitor region and apply Purchasing Power Parity localization across 135+ currencies.',
    spec: 'CURRENCIES: 135+ ISO-4217',
  },
  {
    code: 'PAY-03',
    icon: Layers,
    title: 'Double-Entry Sovereign Ledger',
    description:
      'Every transaction writes balanced debit and credit ledger entries across user wallets, platform escrows, and merchant payouts.',
    spec: 'LEDGER: DOUBLE-ENTRY',
  },
  {
    code: 'PAY-04',
    icon: Repeat,
    title: 'Subscriptions & Payment Links',
    description:
      'Built-in recurring billing scheduler with trials, grace windows, coupons, direct payment links, and embeddable pricing tables.',
    spec: 'HOSTED: DEDICATED PAY DOMAIN',
  },
];

export function PayShowcase() {
  const { launch180Pay, isOpeningPay } = use180Pay();
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('49.00');
  const [title, setTitle] = useState('Pro Developer Subscription');
  const [activeCodeTab, setActiveCodeTab] = useState<PayCodeTab>('checkout');
  const [copied, setCopied] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [paymentResult, setPaymentResult] = useState<any>(null);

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

  const handleLaunchCheckout = () => {
    const parsed = parseFloat(amount);
    const safeAmount = Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
    const orderId = `ord_web_${Math.random().toString(36).slice(2, 8)}`;

    launch180Pay({
      sessionId: `sess_demo_${Math.random().toString(36).slice(2, 10)}`,
      amount: safeAmount,
      currency,
      title: title.trim() || 'Dynamic Merchant Order',
      orderId,
      description: 'Production-grade Universal Checkout Demo',
      metadata: {
        merchantOrderId: orderId,
        testMode: 'sandbox',
      },
      onSuccess: (res) => {
        setPaymentResult({
          ...res,
          amount: safeAmount,
          currency,
          orderId,
          title: title.trim() || 'Dynamic Merchant Order',
        });
        setShowDemoModal(true);
        toast.success(`Payment confirmed! Order: ${orderId}`);
      },
    });
  };

  return (
    <div className="bg-zinc-50/70 dark:bg-zinc-950">
      {/* Enterprise Hero + Equal 50/50 Sandbox Split */}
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
            <span className="font-bold text-primary uppercase">180 PAY</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950 items-stretch">
            {/* Left 50%: Specification & Value Proposition */}
            <div className="p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-zinc-300 dark:border-zinc-800 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-primary">
                  <span className="h-1.5 w-1.5 bg-primary" />
                  <span>Universal Payment Infrastructure // Spec v1.0</span>
                </div>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-zinc-950 dark:text-white leading-[1.08]">
                  Universal Payments.{' '}
                  <span className="text-primary">Any Currency. Any Sovereign Amount.</span>
                </h1>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Production-grade gateway for developers worldwide. Accept dynamic orders in any currency with instant bottom-sheet checkout, Direct UPI, and HMAC-SHA256 signed webhooks.
                </p>
              </div>

              <div className="grid grid-cols-2 border-t border-l border-zinc-300 dark:border-zinc-800">
                {[
                  { value: '1-CLICK', label: 'Bottom Sheet Checkout' },
                  { value: 'HMAC-256', label: 'Signed Webhooks' },
                  { value: '135+ ISO', label: 'Dynamic Geo-Pricing' },
                  { value: 'ZERO-NPM', label: 'Auto-Updating CDN' },
                ].map((stat) => (
                  <div
                    key={stat.value}
                    className="p-3.5 border-r border-b border-zinc-300 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40"
                  >
                    <div className="text-sm font-black font-mono text-zinc-950 dark:text-white">
                      {stat.value}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 50%: Interactive Universal Sandbox Tester */}
            <div className="p-6 sm:p-8 flex flex-col justify-between gap-5 bg-zinc-50/40 dark:bg-zinc-900/30">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-300 dark:border-zinc-800">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-950 dark:text-white">
                  Interactive Sandbox Tester
                </span>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5">
                  SANDBOX READY
                </span>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="pay-currency" className="text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-400">
                      CURRENCY (ISO)
                    </label>
                    <select
                      id="pay-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full h-10 px-3 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-xs font-mono font-semibold text-zinc-950 dark:text-white focus:outline-none focus:border-primary"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="INR">INR (₹)</option>
                      <option value="CAD">CAD ($)</option>
                      <option value="AUD">AUD ($)</option>
                      <option value="JPY">JPY (¥)</option>
                      <option value="SGD">SGD ($)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pay-amount" className="text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-400">
                      AMOUNT (WHOLE UNITS)
                    </label>
                    <Input
                      id="pay-amount"
                      type="number"
                      step="any"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="h-10 rounded-none border-zinc-300 dark:border-zinc-700 font-mono text-xs bg-white dark:bg-zinc-950"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-400 block">
                    PRESET SAMPLES
                  </span>
                  <div className="grid grid-cols-4 border border-zinc-300 dark:border-zinc-700 divide-x divide-zinc-300 dark:divide-zinc-700">
                    {[
                      { label: '$0', amt: '0.00' },
                      { label: '$9.99', amt: '9.99' },
                      { label: '$49', amt: '49.00' },
                      { label: '$199', amt: '199.00' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setAmount(preset.amt)}
                        className="h-9 text-[11px] font-mono font-semibold bg-white hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pay-title" className="text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-400">
                    ORDER / PRODUCT TITLE
                  </label>
                  <Input
                    id="pay-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="h-10 rounded-none border-zinc-300 dark:border-zinc-700 text-xs bg-white dark:bg-zinc-950"
                  />
                </div>
              </div>

              <div className="flex flex-row gap-2 sm:gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleLaunchCheckout}
                  disabled={isOpeningPay}
                  className="flex-1 h-11 px-3 sm:px-4 border border-primary bg-primary hover:bg-primary/90 text-white font-mono font-bold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Wallet className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {isOpeningPay
                      ? 'OPENING...'
                      : `TEST CHECKOUT (${currency} ${amount || '0.00'})`}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80 shrink-0 hidden sm:inline" />
                </button>

                <a
                  href={docsLink('pay-checkout')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-3 sm:px-4 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:border-primary text-[11px] sm:text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors shrink-0"
                >
                  <Code2 className="h-4 w-4 text-primary shrink-0" />
                  <span>DOCS</span>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Matrix + 2-Way Verification */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        {/* 3-Step Settlement Flow */}
        <div className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <div className="px-6 py-4 border-b border-zinc-300 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-900/60">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-primary">
                Settlement Pipeline
              </span>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                2-Way Cryptographic Verification Flow
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">3-STEP PROTOCOL</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-300 dark:divide-zinc-800">
            {[
              {
                step: '01',
                title: 'Session & Bottom Sheet',
                desc: 'Your server creates a checkout session. The CDN SDK opens the 180 Pay bottom sheet on your dedicated payment domain.',
              },
              {
                step: '02',
                title: 'HMAC-SHA256 Webhook',
                desc: '180 Pay settles the transaction and dispatches an X-180-Signature signed webhook immediately to your backend.',
              },
              {
                step: '03',
                title: 'Verified Order Fulfillment',
                desc: 'Your backend validates the signature and timestamp, unlocks the product, and the sheet closes automatically.',
              },
            ].map((item) => (
              <div key={item.step} className="p-6 space-y-2.5">
                <span className="inline-block text-[10px] font-mono font-bold text-primary border border-primary/30 bg-primary/5 px-2 py-0.5">
                  STEP {item.step}
                </span>
                <h3 className="text-sm font-bold text-zinc-950 dark:text-white">{item.title}</h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 2x2 Capabilities Grid + Critical Integration Rules */}
        <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          {PAY_CAPABILITIES.map((item) => {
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
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">{item.title}</h3>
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

        {/* Integration Rules Split */}
        <div className="grid grid-cols-1 md:grid-cols-2 border border-zinc-300 dark:border-zinc-800 divide-y md:divide-y-0 md:divide-x divide-zinc-300 dark:divide-zinc-800 bg-white dark:bg-zinc-950 text-xs">
          <div className="p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-zinc-950 dark:text-white">
              <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
              <span>Whole Currency Units (Not Paise / Cents)</span>
            </div>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              180 Pay operates on whole currency units. Pass <code className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">amount=499</code> for ₹499 INR or <code className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">amount=49.00</code> for $49 USD.
            </p>
          </div>
          <div className="p-5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-zinc-950 dark:text-white">
              <Server className="h-3.5 w-3.5 text-primary" />
              <span>Dedicated Endpoints</span>
            </div>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed font-mono text-[11px]">
              Pay CDN: {PAY_URL}/sdk/v1/180-core-sdk.min.js
              <br />
              Session API: {API_URL}/api/v1/checkout/sessions
            </p>
          </div>
        </div>

        {/* Strict 1px Bordered Code Terminal */}
        <div className="border border-zinc-300 dark:border-zinc-800 bg-zinc-950 text-zinc-100">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-zinc-800 bg-zinc-900">
            <div className="flex flex-wrap items-center gap-1">
              {(Object.keys(CODE_SNIPPETS) as PayCodeTab[]).map((tab) => (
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
            <span>180 PAY // INTEGRATION SPEC</span>
          </div>
          <pre className="p-5 text-xs text-zinc-200 overflow-x-auto leading-relaxed font-mono">
            <code>{activeSnippet.code}</code>
          </pre>
        </div>

        {/* Bottom Enterprise Console Bar */}
        <div className="border border-zinc-800 bg-zinc-950 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 text-white">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              <ShieldCheck className="h-3.5 w-3.5" />
              Cryptographic Settlement Integrity
            </span>
            <h2 className="text-xl font-black text-white">Configure 180 Pay in Your Console</h2>
            <p className="text-xs text-zinc-400">
              Create pricing tables, coupons, payment links, and signed webhook endpoints.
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
        isOpen={showDemoModal && !!paymentResult}
        onClose={() => setShowDemoModal(false)}
        title="180 Pay Authorization Captured"
        icon={CheckCircle2}
        iconBgClass="bg-emerald-500/10"
        iconColorClass="text-emerald-600 dark:text-emerald-400"
        maxWidthClass="max-w-md"
      >
        {paymentResult && (
          <div className="space-y-4 text-zinc-900 dark:text-white">
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Payment was authorized from the user&apos;s sovereign wallet. Webhook dispatched with{' '}
              <code className="text-emerald-500 font-mono">X-180-Signature</code>.
            </p>
            <div className="p-3.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 space-y-2 text-xs font-mono">
              <div>
                <span className="text-zinc-500">Order ID:</span>{' '}
                <span className="text-primary">{paymentResult.orderId || paymentResult.sessionId}</span>
              </div>
              <div>
                <span className="text-zinc-500">Transaction ID:</span>{' '}
                <span className="text-emerald-500">{paymentResult.transactionId || 'tx_demo_captured'}</span>
              </div>
              <div>
                <span className="text-zinc-500">Captured Amount:</span>{' '}
                <span className="font-bold">
                  {paymentResult.currency} {Number(paymentResult.amount).toFixed(2)}
                </span>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => setShowDemoModal(false)}
              className="w-full h-10 rounded-none bg-primary hover:bg-primary/90 text-white font-mono font-bold text-xs"
            >
              DONE &amp; RETURN
            </Button>
          </div>
        )}
      </PlatformModal>
    </div>
  );
}
