'use client';

import React, { useEffect, useState } from 'react';
import { LogoLoader } from '@workspace/ui';

/**
 * Ensures checkout traffic hitting profile.180core.cloud is immediately routed
 * to the Razorpay-approved payment origin (https://pay.vaishora.com), preserving
 * exact path and query parameters for legacy Android/web clients.
 */
export function PayDomainRedirectGuard({ children }: { children: React.ReactNode }) {
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');
    const approvedHost = (process.env.NEXT_PUBLIC_PAY_DOMAIN || 'pay.vaishora.com').toLowerCase();
    if (!isLocal && host !== approvedHost && (host === 'profile.180core.cloud' || host.endsWith('.180core.cloud'))) {
      setRedirecting(true);
      const target = `https://${approvedHost}${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.location.replace(target);
    }
  }, []);

  if (redirecting) {
    return (
      <div className="w-full py-16 text-center space-y-4 flex flex-col items-center justify-center font-sans">
        <LogoLoader size={40} className="w-10 h-10 text-blue-600" />
        <p className="text-xs text-slate-500 font-medium">Redirecting to secure 180 Pay checkout...</p>
      </div>
    );
  }

  return <>{children}</>;
}
