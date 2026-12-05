import React from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

export default function PayGatewayRootPage() {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-zinc-950">
      <div className="max-w-sm w-full rounded-none border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center space-y-3 shadow-none">
        <div className="w-11 h-11 rounded-none bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-base font-bold text-slate-900 dark:text-white">
          180 Pay Secure Checkout
        </h1>
        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
          This payment endpoint is active for SDK checkout sessions and verified payment links.
        </p>
        <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>End-to-End Encrypted</span>
        </div>
      </div>
    </main>
  );
}
