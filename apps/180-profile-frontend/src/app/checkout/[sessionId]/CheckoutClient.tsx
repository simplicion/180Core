'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams } from 'next/navigation';
import {
  Wallet,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Lock,
  Sparkles,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Terminal,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Tag,
  Percent,
  Globe,
  Search,
  X,
  Download,
  QrCode,
  Smartphone,
  Loader2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Button, LogoLoader, AILogoIcon, AdaptiveSkeleton, MaintenanceLockWall } from '@workspace/ui';
import toast from 'react-hot-toast';
import { getCoreApiUrl } from '@/lib/api';
import { locationService, DetectedLocation, CountryItem } from '@/lib/location-service';
import { currencyService } from '@/lib/currency-service';
import { OneEightyCoreLogo, OneEightyCoreIcon } from '@/components/OneEightyCoreLogo';

declare global {
  interface Window {
    Razorpay: any;
    OneEightyMobileChannel?: any;
    OneEightyPaymentChannel?: any;
    flutter_inappwebview?: any;
  }
}

function formatReturnUrl(baseUrl: string, details: {
  sessionId?: string;
  status?: string;
  transactionId?: string;
  orderId?: string;
  subscription_id?: string;
  subscriptionId?: string;
  razorpay_subscription_id?: string;
  amount?: number | string;
  currency?: string;
  payment_id?: string;
}): string {
  if (!baseUrl) return '';
  try {
    const isCustomScheme = baseUrl.includes('://') && !baseUrl.startsWith('http://') && !baseUrl.startsWith('https://');
    if (isCustomScheme) {
      const separator = baseUrl.includes('?') ? '&' : '?';
      const params = new URLSearchParams();
      if (details.sessionId) {
        params.set('session', details.sessionId);
        params.set('session_id', details.sessionId);
        params.set('sessionId', details.sessionId);
      }
      if (details.payment_id || details.transactionId) {
        const pid = details.payment_id || details.transactionId || '';
        params.set('payment_id', pid);
      }
      if (details.status) params.set('status', details.status);
      if (details.transactionId) {
        params.set('transaction_id', details.transactionId);
        params.set('transactionId', details.transactionId);
      }
      if (details.orderId) {
        params.set('order_id', details.orderId);
        params.set('orderId', details.orderId);
      }
      if (details.subscription_id || details.subscriptionId) {
        const sid = details.subscription_id || details.subscriptionId || '';
        params.set('subscription_id', sid);
        params.set('subscriptionId', sid);
      }
      if (details.razorpay_subscription_id) {
        params.set('razorpay_subscription_id', details.razorpay_subscription_id);
      }
      if (details.amount !== undefined) params.set('amount', String(details.amount));
      if (details.currency) params.set('currency', String(details.currency));
      return `${baseUrl}${separator}${params.toString()}`;
    }
    const url = new URL(baseUrl, typeof window !== 'undefined' ? window.location.origin : 'https://profile.180core.cloud');
    if (details.sessionId) {
      url.searchParams.set('session', details.sessionId);
      url.searchParams.set('session_id', details.sessionId);
      url.searchParams.set('sessionId', details.sessionId);
    }
    if (details.payment_id || details.transactionId) {
      const pid = details.payment_id || details.transactionId || '';
      url.searchParams.set('payment_id', pid);
    }
    if (details.status) url.searchParams.set('status', details.status);
    if (details.transactionId) {
      url.searchParams.set('transaction_id', details.transactionId);
      url.searchParams.set('transactionId', details.transactionId);
    }
    if (details.orderId) {
      url.searchParams.set('order_id', details.orderId);
      url.searchParams.set('orderId', details.orderId);
    }
    if (details.subscription_id || details.subscriptionId) {
      const sid = details.subscription_id || details.subscriptionId || '';
      url.searchParams.set('subscription_id', sid);
      url.searchParams.set('subscriptionId', sid);
    }
    if (details.razorpay_subscription_id) {
      url.searchParams.set('razorpay_subscription_id', details.razorpay_subscription_id);
    }
    if (details.amount !== undefined) url.searchParams.set('amount', String(details.amount));
    if (details.currency) url.searchParams.set('currency', String(details.currency));
    return url.toString();
  } catch (_) {
    return baseUrl;
  }
}

function formatCancelUrl(baseUrl: string, details: {
  sessionId?: string;
  status?: string;
  reason?: string;
}): string {
  if (!baseUrl) return '';
  try {
    const isCustomScheme = baseUrl.includes('://') && !baseUrl.startsWith('http://') && !baseUrl.startsWith('https://');
    if (isCustomScheme) {
      const separator = baseUrl.includes('?') ? '&' : '?';
      const params = new URLSearchParams();
      if (details.sessionId) params.set('session_id', details.sessionId);
      params.set('status', details.status || 'cancelled');
      if (details.reason) params.set('reason', details.reason);
      return `${baseUrl}${separator}${params.toString()}`;
    }
    const url = new URL(baseUrl, typeof window !== 'undefined' ? window.location.origin : 'https://profile.180core.cloud');
    if (details.sessionId) url.searchParams.set('session_id', details.sessionId);
    url.searchParams.set('status', details.status || 'cancelled');
    if (details.reason) url.searchParams.set('reason', details.reason);
    return url.toString();
  } catch (_) {
    return baseUrl;
  }
}

function dispatchMobilePaymentEvent(payload: any) {
  if (typeof window === 'undefined') return;
  const jsonString = typeof payload === 'string' ? payload : JSON.stringify(payload);

  // 1. Flutter InAppWebView JavaScript Handler
  try {
    if ((window as any).flutter_inappwebview?.callHandler) {
      (window as any).flutter_inappwebview.callHandler('OneEightyPaymentChannel', jsonString);
      (window as any).flutter_inappwebview.callHandler('OneEightyMobileChannel', jsonString);
    }
  } catch (_) {}

  // 2. Android JavascriptInterface / Flutter JavascriptChannel
  try {
    if ((window as any).OneEightyMobileChannel?.postMessage) {
      (window as any).OneEightyMobileChannel.postMessage(jsonString);
    }
    if ((window as any).OneEightyPaymentChannel?.postMessage) {
      (window as any).OneEightyPaymentChannel.postMessage(jsonString);
    }
  } catch (_) {}

  // 3. iOS WebKit message handlers
  try {
    if ((window as any).webkit?.messageHandlers?.OneEightyMobileChannel?.postMessage) {
      (window as any).webkit.messageHandlers.OneEightyMobileChannel.postMessage(jsonString);
    }
    if ((window as any).webkit?.messageHandlers?.OneEightyPaymentChannel?.postMessage) {
      (window as any).webkit.messageHandlers.OneEightyPaymentChannel.postMessage(jsonString);
    }
  } catch (_) {}
}

export interface CheckoutClientProps {
  initialSessionId?: string;
  initialAmount?: number;
  onSuccess?: (newBalance?: number) => void;
  onClose?: () => void;
}

export function CheckoutClient({
  initialSessionId,
  initialAmount,
  onSuccess,
  onClose,
}: CheckoutClientProps = {}) {
  const params = useParams();
  
  // Resilient sessionId extraction for static SSG exports (Cloudflare Pages rewrites & Payment Link resolution)
  const getInitialSessionId = useCallback(() => {
    if (initialSessionId && initialSessionId !== 'default') return initialSessionId;
    const pId = (params?.sessionId || params?.slug) as string;
    if (pId && pId !== 'default') return pId;
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/\/checkout\/([^\/\?#]+)/);
      if (match && match[1] && match[1] !== 'default') return match[1];
      const matchLink = window.location.pathname.match(/\/(?:link|pay\/l)\/([^/?#]+)/i);
      if (matchLink && matchLink[1] && matchLink[1] !== 'default') return decodeURIComponent(matchLink[1]);
    }
    return pId || '';
  }, [initialSessionId, params?.sessionId, params?.slug]);

  const [isMounted, setIsMounted] = useState(false);
  const [sessionId, setSessionId] = useState<string>(() => {
    if (initialSessionId && initialSessionId !== 'default') return initialSessionId;
    const pId = (params?.sessionId || params?.slug) as string;
    if (pId && pId !== 'default') return pId;
    return '';
  });

  // 180 Pay Maintenance Mode (disabled by default)
  const isMaintenance = process.env.NEXT_PUBLIC_MAINTENANCE_MODE === 'true';
  const [isMaintenanceBypassed, setIsMaintenanceBypassed] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const resolvedId = getInitialSessionId();
    if (resolvedId && resolvedId !== sessionId) {
      setSessionId(resolvedId);
    }
    try {
      if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('bypass') === '1' || sp.get('bypass') === 'true' || sp.get('admin') === '1') {
          sessionStorage.setItem('__180_maintenance_bypass__', 'true');
          setIsMaintenanceBypassed(true);
        } else if (sessionStorage.getItem('__180_maintenance_bypass__') === 'true') {
          setIsMaintenanceBypassed(true);
        }

        // Parse optimistic URL params on client mount to match SSR hydration
        const optAmount = parseFloat(sp.get('amount') || '') || initialAmount || null;
        const optTitle = sp.get('title') || null;
        if (optAmount || optTitle) {
          setSession((prev: any) => prev || {
            id: resolvedId || 'pending',
            _optimistic: true,
            amount: optAmount || 0,
            currency: sp.get('currency') || 'INR',
            title: optTitle || '180 Checkout',
            description: sp.get('description') || '',
            status: 'PENDING',
            app: {
              name: sp.get('appName') || '180 Merchant',
              logoUrl: sp.get('appLogo') || '',
              isVerified: true,
            },
          });
          setLoading(false);
        }
      }
    } catch (_) {}
  }, []);

  const [directUpiData, setDirectUpiData] = useState<any>(null);
  const [directUpiQrUrl, setDirectUpiQrUrl] = useState<string>('');
  const [nativeUpiQrUrl, setNativeUpiQrUrl] = useState<string>('');
  const [showDirectUpiModal, setShowDirectUpiModal] = useState<boolean>(false);
  const [awaitingUtr, setAwaitingUtr] = useState<boolean>(false);
  const [utrInput, setUtrInput] = useState<string>('');
  const [copiedUpiId, setCopiedUpiId] = useState<boolean>(false);
  const [paymentTimerSeconds, setPaymentTimerSeconds] = useState<number>(15 * 60);

  useEffect(() => {
    if (paymentTimerSeconds <= 0) return;
    const id = setInterval(() => {
      setPaymentTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [paymentTimerSeconds]);

  const formattedPaymentTimer = useMemo(() => {
    const mins = Math.floor(paymentTimerSeconds / 60);
    const secs = paymentTimerSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [paymentTimerSeconds]);
  const [hasPlatformGateway, setHasPlatformGateway] = useState<boolean | null>(null);
  const [hasDirectUpi, setHasDirectUpi] = useState<boolean | null>(null);

  const isMobileDevice = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }, []);

  const [session, setSession] = useState<any>(null);

  useEffect(() => {
    const currentId = getInitialSessionId();
    if (currentId && currentId !== sessionId && !session) {
      setSessionId(currentId);
    }
  }, [getInitialSessionId, session, sessionId]);

  const clientSessionId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const urlSid = urlParams.get('clientSessionId');
      if (urlSid) {
        sessionStorage.setItem('180_client_session_id', urlSid);
        return urlSid;
      }
      let storedSid = sessionStorage.getItem('180_client_session_id');
      if (!storedSid) {
        storedSid = 'sess_' + Math.random().toString(36).substring(2, 12) + '_' + Date.now().toString(36);
        sessionStorage.setItem('180_client_session_id', storedSid);
      }
      return storedSid;
    } catch (_) {
      return '';
    }
  }, []);

  useEffect(() => {
    const targetId = session?.id;
    if (!targetId || session?._optimistic || targetId === 'default' || targetId === 'pending') return;
    try {
      fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/track-event`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'DRAWER_OPENED',
          clientSessionId: clientSessionId || undefined,
          language: typeof navigator !== 'undefined' ? navigator.language : 'en-US',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
          screen: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '',
        }),
      }).catch(() => {});
    } catch (_) {}
  }, [session?.id, sessionId, clientSessionId]);

  const [loading, setLoading] = useState<boolean>(true);
  const [wallet, setWallet] = useState<any>(null);
  const [paying, setPaying] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [verifyingText, setVerifyingText] = useState('Verifying payment with banking network...');
  const closeTimeoutRef = React.useRef<any>(null);
  const hasClosedRef = React.useRef(false);
  const successPayloadRef = React.useRef<any>(null);
  const [topupLoading, setTopupLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedDetails, setCopiedDetails] = useState(false);
  const [showDevInspector, setShowDevInspector] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [domainError, setDomainError] = useState<{
    type?: string;
    origin?: string;
    appName?: string;
    clientId?: string;
    allowedOrigins?: string[];
    registeredUris?: string[];
    message?: string;
  } | null>(null);

  useEffect(() => {
    setLogoFailed(false);
  }, [session?.app?.logoUrl]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) {
        clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  // ─── Custom Amount & Wallet Top-Up State ────────────────────────────────────
  const [customAmountInput, setCustomAmountInput] = useState<string>('');
  const [selectedPresetAmount, setSelectedPresetAmount] = useState<number | null>(() => {
    if (initialAmount && initialAmount > 0) return initialAmount;
    return null;
  });

  useEffect(() => {
    if (initialAmount && initialAmount > 0) {
      setSelectedPresetAmount(initialAmount);
      setCustomAmountInput('');
      prewarmedOrderRef.current = null;
      prewarmingPromiseRef.current = null;
    }
  }, [initialAmount]);

  // ─── Coupons & Promo Code State ─────────────────────────────────────────────
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [showCouponInput, setShowCouponInput] = useState(false);

  // ─── Live Location & Geolocation Currency State ─────────────────────────────
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocation | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [selectedCountryCode, setSelectedCountryCode] = useState<string | null>(null);
  const [showCountryModal, setShowCountryModal] = useState<boolean>(false);
  const [isCountrySheetVisible, setIsCountrySheetVisible] = useState<boolean>(false);
  const [countrySearch, setCountrySearch] = useState<string>('');

  // ─── Country Selection Bottom Sheet Smooth Open / Close & Drag State ────────
  const [countryDragY, setCountryDragY] = useState(0);
  const [isDraggingCountry, setIsDraggingCountry] = useState(false);
  const countryDragStartY = React.useRef(0);
  const closeTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  const openCountrySheet = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setShowCountryModal(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setIsCountrySheetVisible(true);
      });
    });
  }, []);

  const closeCountrySheet = useCallback(() => {
    setIsCountrySheetVisible(false);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setShowCountryModal(false);
      setCountrySearch('');
      setCountryDragY(0);
      closeTimerRef.current = null;
    }, 300);
  }, []);

  useEffect(() => {
    if (!isDraggingCountry) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientY - countryDragStartY.current;
      setCountryDragY(delta < 0 ? delta * 0.2 : delta);
    };

    const handleMouseUp = () => {
      setIsDraggingCountry(false);
      setCountryDragY((prev) => {
        if (prev > 75) {
          closeCountrySheet();
          return prev;
        }
        return 0;
      });
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches && e.touches[0]) {
        const delta = e.touches[0].clientY - countryDragStartY.current;
        setCountryDragY(delta < 0 ? delta * 0.2 : delta);
      }
    };

    const handleTouchEnd = () => {
      setIsDraggingCountry(false);
      setCountryDragY((prev) => {
        if (prev > 75) {
          closeCountrySheet();
          return prev;
        }
        return 0;
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDraggingCountry, closeCountrySheet]);

  // Lock background scroll & handle ESC key for Country Bottom Sheet
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showCountryModal) {
        closeCountrySheet();
      }
    };
    if (showCountryModal) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCountryModal, closeCountrySheet]);

  const allCountries = useMemo(() => {
    return locationService.getAllCountries();
  }, []);

  const filteredCountries = useMemo(() => {
    if (!countrySearch.trim()) return allCountries;
    const q = countrySearch.trim().toLowerCase();
    return allCountries.filter((c) => {
      const curr = currencyService.getCurrencyForCountry(c.code).toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        curr.includes(q)
      );
    });
  }, [allCountries, countrySearch]);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        await currencyService.fetchLiveExchangeRates();
        const loc = await locationService.detectLiveLocation();
        if (isMounted && loc) {
          setDetectedLocation(loc);
        }
      } catch (_) {}
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  // ─── Speculative Zero-Latency Order Pre-Warming Cache ────────────────────────
  const prewarmedOrderRef = React.useRef<{
    orderId: string;
    subscriptionId?: string;
    checkoutMode?: string;
    trialDays?: number;
    setupAmount?: number;
    recurringAmount?: number;
    nextChargeAt?: string;
    stripeCheckoutUrl?: string;
    payuPaymentUrl?: string;
    amountPaise: number;
    currency: string;
    keyId: string;
    amount: number;
    gatewayType?: string;
    gatewayBrand?: string;
    hasDirectUpi?: boolean;
    hasPlatformGateway?: boolean;
    directUpi?: any;
    clientSecret?: string;
  } | null>(null);
  const prewarmingPromiseRef = React.useRef<Promise<any> | null>(null);

  // ─── Autonomous Environment Detection ──────────────────────────────────────
  const isProduction = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const urlParams = new URLSearchParams(window.location.search);
    const explicitEnv = urlParams.get('env');
    if (explicitEnv === 'production') return true;
    if (explicitEnv === 'development') return false;

    const protocol = window.location.protocol;
    const host = (window.location.hostname || '').toLowerCase();
    const isLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.test') ||
      host.endsWith('.internal');

    return protocol === 'https:' && !isLocal;
  }, []);

  // ─── Deterministic 180 Pay Reference Code ───────────────────────────────────
  const [payReferenceCode] = useState(() => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let rand = '';
    for (let i = 0; i < 5; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `180-PAY-${rand}`;
  });

  const handleCopyReferenceCode = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(payReferenceCode);
      setCopiedCode(true);
      toast.success(`Reference code copied: ${payReferenceCode}`);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleCopyErrorDetails = () => {
    const payload = JSON.stringify(
      {
        referenceCode: payReferenceCode,
        sessionId,
        isProduction,
        timestamp: new Date().toISOString(),
      },
      null,
      2
    );
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(payload);
      setCopiedDetails(true);
      toast.success('Payment error diagnostic copied');
      setTimeout(() => setCopiedDetails(false), 2000);
    }
  };



  // ─── Currency & Monetary Amount Computations ───────────────────────────────
  // Active Country Code (user chosen country overrides detected country, fallback to IN)
  const activeCountryCode = useMemo(() => {
    if (selectedCountryCode) return selectedCountryCode.toUpperCase();
    if (detectedLocation?.countryCode) return detectedLocation.countryCode.toUpperCase();
    return 'IN';
  }, [selectedCountryCode, detectedLocation]);

  const activeCountry = useMemo(() => {
    const found = locationService.getCountryByCode(activeCountryCode);
    if (found) return found;
    return {
      code: activeCountryCode,
      name: detectedLocation?.countryName || (activeCountryCode === 'IN' ? 'India' : activeCountryCode),
      dialCode: detectedLocation?.dialCode || '+91',
      flag: detectedLocation?.countryCode || activeCountryCode || 'IN',
    };
  }, [activeCountryCode, detectedLocation]);

  const userLocalCurrency = useMemo(() => {
    return currencyService.getCurrencyForCountry(activeCountryCode);
  }, [activeCountryCode]);

  const developerOriginalCurrency = useMemo(() => {
    return String(session?.currency || 'USD').toUpperCase();
  }, [session?.currency]);

  // Defaults automatically to user's selected country currency unless manually overridden
  const activeCurrency = useMemo(() => {
    if (selectedCurrency) return selectedCurrency.toUpperCase();
    return userLocalCurrency.toUpperCase();
  }, [selectedCurrency, userLocalCurrency]);

  const isLocalCurrencyActive = activeCurrency === userLocalCurrency.toUpperCase();

  const handleSelectCountry = (country: CountryItem) => {
    setSelectedCountryCode(country.code);
    const newCurr = currencyService.getCurrencyForCountry(country.code);
    setSelectedCurrency(newCurr);
    closeCountrySheet();
    prewarmedOrderRef.current = null;
    prewarmingPromiseRef.current = null;
    const meta = currencyService.getCurrencyMeta(newCurr);
    toast.success(`Country set to ${country.name} • ${newCurr} (${meta.symbol})`, { id: 'country-switch' });
  };

  const handleToggleCurrency = (newCurrency: string) => {
    const clean = newCurrency.toUpperCase();
    if (clean === activeCurrency) return;
    setSelectedCurrency(clean);
    prewarmedOrderRef.current = null;
    prewarmingPromiseRef.current = null;
    const meta = currencyService.getCurrencyMeta(clean);
    toast.success(`Switched currency to ${clean} (${meta.symbol})`, { id: 'curr-switch' });
  };

  const isTopUpSession = Boolean(
    sessionId?.startsWith('sess_topup_') ||
    session?.metadata?.isTopUp ||
    session?.metadata?.purpose === 'wallet_topup' ||
    session?.metadata?.type === 'topup'
  );

  const isCustomAmountAllowed = Boolean(
    isTopUpSession ||
    session?.metadata?.allowCustomAmount ||
    session?.allowCustomAmount
  );

  const quickPresets = useMemo(() => {
    if (activeCurrency === 'INR') {
      return [500, 1000, 2500, 5000];
    }
    if (['USD', 'EUR', 'GBP'].includes(activeCurrency)) {
      return [10, 25, 50, 100];
    }
    return [500, 1000, 2500, 5000].map((inr) => {
      const converted = currencyService.convert(inr, 'INR', activeCurrency);
      if (converted > 100) return Math.round(converted / 50) * 50;
      if (converted > 20) return Math.round(converted / 5) * 5;
      return Math.max(1, Math.round(converted));
    });
  }, [activeCurrency]);

  const canonicalBaseAmount = useMemo(() => {
    if (sessionId?.startsWith('sess_dev_')) {
      return sessionId.includes('_pro_') ? 5.0 : 2.0;
    }
    return null;
  }, [sessionId]);

  const rawDeveloperOriginal = useMemo(() => {
    if (canonicalBaseAmount !== null) {
      if (!session?.originalAmount || session.originalAmount > 10.0) {
        return canonicalBaseAmount;
      }
      return session.originalAmount;
    }
    return session?.originalAmount && session.originalAmount > 0
      ? session.originalAmount
      : session?.amount || (isTopUpSession ? 1000 : 0);
  }, [canonicalBaseAmount, session?.originalAmount, session?.amount, isTopUpSession]);

  const activeOriginalAmount = useMemo(() => {
    if (isCustomAmountAllowed) {
      if (customAmountInput && !isNaN(parseFloat(customAmountInput)) && parseFloat(customAmountInput) > 0) {
        return parseFloat(customAmountInput);
      }
      if (selectedPresetAmount !== null && selectedPresetAmount > 0) {
        return selectedPresetAmount;
      }
    }
    if (!rawDeveloperOriginal) return 0;
    if (activeCurrency === developerOriginalCurrency) return rawDeveloperOriginal;
    return currencyService.convert(rawDeveloperOriginal, developerOriginalCurrency, activeCurrency);
  }, [isCustomAmountAllowed, customAmountInput, selectedPresetAmount, rawDeveloperOriginal, developerOriginalCurrency, activeCurrency]);

  const activeDiscountAmount = useMemo(() => {
    if (!session?.discountAmount || session.discountAmount <= 0) {
      if (session?.couponCode === 'FREEO' || session?.amount === 0) {
        return activeOriginalAmount;
      }
      return 0;
    }

    // If 100% discount or base amount fully discounted
    if (session.amount === 0 || session.couponCode === 'FREEO' || (rawDeveloperOriginal > 0 && Math.abs(session.discountAmount - rawDeveloperOriginal) < 0.01)) {
      return activeOriginalAmount;
    }

    let converted = session.discountAmount;
    if (activeCurrency === developerOriginalCurrency) {
      converted = session.discountAmount;
    } else {
      const meta = session.metadata as any;
      if (meta?.couponOrderCurrency === activeCurrency && typeof meta?.couponDiscountInOrderCurrency === 'number') {
        converted = meta.couponDiscountInOrderCurrency;
      } else if (rawDeveloperOriginal > 0) {
        const ratio = Math.min(1, session.discountAmount / rawDeveloperOriginal);
        converted = activeOriginalAmount * ratio;
      } else {
        converted = currencyService.convert(session.discountAmount, developerOriginalCurrency, activeCurrency);
      }
    }
    // Strict safety constraint: Discount can NEVER exceed active original amount
    return Math.min(activeOriginalAmount, Math.round(converted * 100) / 100);
  }, [session?.discountAmount, session?.amount, session?.couponCode, session?.metadata, developerOriginalCurrency, activeCurrency, activeOriginalAmount, rawDeveloperOriginal]);

  const activeFinalAmount = useMemo(() => {
    return Math.max(0, Math.round((activeOriginalAmount - activeDiscountAmount) * 100) / 100);
  }, [activeOriginalAmount, activeDiscountAmount]);

  // isIndia is dynamically evaluated against the active country selection!
  const isIndia = activeCountryCode === 'IN';

  const isSupportedByGateway = useMemo(() => {
    return currencyService.isGatewaySupported(activeCurrency);
  }, [activeCurrency]);

  const chargeCurrency = useMemo(() => {
    if (isSupportedByGateway) return activeCurrency;
    return developerOriginalCurrency;
  }, [isSupportedByGateway, activeCurrency, developerOriginalCurrency]);

  const chargeAmount = useMemo(() => {
    if (chargeCurrency === activeCurrency) return activeFinalAmount;
    return Math.max(0, Math.round(currencyService.convert(activeFinalAmount, activeCurrency, chargeCurrency) * 100) / 100);
  }, [chargeCurrency, activeCurrency, activeFinalAmount]);

  const isSubscriptionSession = Boolean(
    session?.mode === 'subscription' || session?.metadata?.isSubscription
  );
  const subscriptionTrialDays = Math.max(0, Math.floor(Number(session?.metadata?.trialDays || 0)));
  const isAutoPaySubscription = Boolean(
    isSubscriptionSession && session?.metadata?.autopay !== false
  );
  const rawRecurringAmount = useMemo(() => {
    const metaRec = Number(session?.metadata?.recurringAmount || session?.metadata?.planAmount || 0);
    if (metaRec > 0) return metaRec;
    return rawDeveloperOriginal;
  }, [session?.metadata?.recurringAmount, session?.metadata?.planAmount, rawDeveloperOriginal]);
  const displayRecurringAmount = useMemo(() => {
    if (!rawRecurringAmount) return activeFinalAmount;
    if (activeCurrency === developerOriginalCurrency) return rawRecurringAmount;
    return currencyService.convert(rawRecurringAmount, developerOriginalCurrency, activeCurrency);
  }, [rawRecurringAmount, developerOriginalCurrency, activeCurrency, activeFinalAmount]);
  const billingCycleLabel = useMemo(() => {
    if (session?.metadata?.intervalLabel) return String(session.metadata.intervalLabel);
    const interval = String(session?.billingInterval || session?.metadata?.interval || 'MONTHLY').toUpperCase();
    const count = Math.max(1, Math.floor(Number(session?.metadata?.intervalCount || 1)));
    const shortMap: Record<string, string> = { DAILY: 'd', WEEKLY: 'wk', MONTHLY: 'mo', YEARLY: 'yr' };
    const unit = shortMap[interval] || 'mo';
    return count > 1 ? `${count} ${unit}` : unit;
  }, [session?.billingInterval, session?.metadata?.interval, session?.metadata?.intervalCount, session?.metadata?.intervalLabel]);

  const isGatewayAvailable = Boolean(
    hasPlatformGateway !== null
      ? hasPlatformGateway
      : prewarmedOrderRef.current?.hasPlatformGateway !== undefined
      ? prewarmedOrderRef.current.hasPlatformGateway
      : session?.hasPlatformGateway !== undefined
      ? session.hasPlatformGateway
      : session?.app?.enablePlatformGateway === true
  );

  const isDirectUpiAvailable = Boolean(
    (isIndia || !isGatewayAvailable) && (
      directUpiData ||
      hasDirectUpi === true ||
      prewarmedOrderRef.current?.hasDirectUpi ||
      session?.hasDirectUpi ||
      session?.app?.hasDirectUpi ||
      (session?.app?.enableDirectUpi === true)
    )
  );

  const activeGatewayBrand = useMemo(() => {
    return (
      prewarmedOrderRef.current?.gatewayBrand ||
      session?.app?.customGatewayType ||
      'RAZORPAY'
    ).toUpperCase();
  }, [session?.app?.customGatewayType]);

  // Check if current user is actively logged into a 180 Profile wallet session
  const isAuthenticatedWithWallet = Boolean(
    wallet &&
    (wallet.userId || wallet.id) &&
    typeof wallet.balance === 'number' &&
    (typeof window !== 'undefined' && Boolean(
      localStorage.getItem('platform_auth_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken')
    ))
  );

  const rawUserBalance = isAuthenticatedWithWallet ? (wallet?.balance ?? 0) : 0;
  const walletCurrency = String(wallet?.currency || 'INR').toUpperCase();
  const userBalance = useMemo(() => {
    return currencyService.convert(rawUserBalance, walletCurrency, activeCurrency);
  }, [rawUserBalance, walletCurrency, activeCurrency]);
  const hasEnoughBalance = !isTopUpSession && isAuthenticatedWithWallet && userBalance >= activeFinalAmount;
  const canPayWithWallet = hasEnoughBalance && !(isAutoPaySubscription && isGatewayAvailable);

  const handleApplyCoupon = async () => {
    const trimmedCode = couponInput.trim().toUpperCase();
    if (!trimmedCode) {
      toast.error('Please enter a coupon or promo code', { id: 'coupon-toast' });
      return;
    }
    setApplyingCoupon(true);
    try {
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('platform_auth_token') ||
            localStorage.getItem('token') ||
            localStorage.getItem('accessToken')
          : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const targetId = session?.id || sessionId;
      const res = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/apply-coupon`), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code: trimmedCode,
          couponCode: trimmedCode,
          currency: activeCurrency,
          orderAmount: activeOriginalAmount,
          customerEmail: session?.customerEmail || (wallet?.user as any)?.email || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const finalAmt = data.finalAmount !== undefined ? data.finalAmount : (data.session?.amount ?? session?.amount);
        const discountAmt = data.discountAmount !== undefined ? data.discountAmount : (data.session?.discountAmount ?? 0);
        const codeUsed = data.code || trimmedCode;

        // Reset pre-warming order cache immediately so order creates for new discounted amount
        prewarmedOrderRef.current = null;
        prewarmingPromiseRef.current = null;

        setSession((prev: any) => ({
          ...prev,
          ...(data.session || {}),
          currency: data.session?.currency || prev?.currency || 'USD',
          originalAmount: data.session?.originalAmount ?? prev?.originalAmount ?? (canonicalBaseAmount || 5.0),
          amount: data.session?.amount !== undefined ? data.session.amount : finalAmt,
          couponCode: codeUsed,
          discountAmount: data.session?.discountAmount !== undefined ? data.session.discountAmount : (data.discountAmountUSD ?? (canonicalBaseAmount || 5.0)),
          metadata: {
            ...((prev?.metadata as any) || {}),
            ...((data.session?.metadata as any) || {}),
            couponOrderCurrency: activeCurrency,
            couponDiscountInOrderCurrency: discountAmt,
            couponFinalInOrderCurrency: finalAmt,
          },
          app: prev?.app || data.session?.app,
        }));
        toast.success(
          `Coupon applied: ${codeUsed} (-${currencyService.format(discountAmt, activeCurrency)})`,
          { id: 'coupon-toast' }
        );
        setCouponInput('');
        setShowCouponInput(false);

        if (typeof window !== 'undefined') {
          const couponPayload = {
            type: '180_COUPON_APPLIED',
            sessionId,
            couponCode: codeUsed,
            discountAmount: discountAmt,
            finalAmount: finalAmt,
            currency: activeCurrency,
          };
          if (window.opener && !window.opener.closed) window.opener.postMessage(couponPayload, '*');
          if (window.parent && window.parent !== window) window.parent.postMessage(couponPayload, '*');
        }
      } else {
        toast.error(data.error || 'Invalid or expired coupon code', { id: 'coupon-toast' });
      }
    } catch {
      toast.error('Network error applying coupon', { id: 'coupon-toast' });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      prewarmedOrderRef.current = null;
      prewarmingPromiseRef.current = null;

      const targetId = session?.id || sessionId;
      const res = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/remove-coupon`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok && data.success && data.session) {
        setSession((prev: any) => ({
          ...prev,
          ...data.session,
          couponCode: null,
          couponId: null,
          discountAmount: 0,
          metadata: {
            ...((prev?.metadata as any) || {}),
            ...((data.session?.metadata as any) || {}),
            couponOrderCurrency: null,
            couponDiscountInOrderCurrency: 0,
            couponFinalInOrderCurrency: data.session?.amount,
          },
          app: prev?.app || data.session.app,
        }));
        toast.success('Coupon removed', { id: 'coupon-toast' });
        if (typeof window !== 'undefined') {
          const revertPayload = {
            type: '180_COUPON_REMOVED',
            sessionId,
            finalAmount: data.session.amount,
            currency: activeCurrency,
          };
          if (window.opener && !window.opener.closed) window.opener.postMessage(revertPayload, '*');
          if (window.parent && window.parent !== window) window.parent.postMessage(revertPayload, '*');
        }
      } else {
        toast.error(data.error || 'Failed to remove coupon', { id: 'coupon-toast' });
      }
    } catch {
      toast.error('Network error removing coupon', { id: 'coupon-toast' });
    }
  };

  const notifyParentAndClose = useCallback((
    customSuccessPayload?: any,
    customSuccessPayloadPay?: any,
    redirectUrl?: string
  ) => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    if (hasClosedRef.current) return;
    hasClosedRef.current = true;

    const targetSessionId = session?.id || sessionId;
    const finalPayload = customSuccessPayload || successPayloadRef.current || {
      type: '180_PAYMENT_SUCCESS',
      sessionId: targetSessionId,
      transactionId: session?.metadata?.transactionId || 'tx_' + Math.random().toString(36).substring(2, 10),
      amount: activeFinalAmount,
      currency: activeCurrency,
      status: 'success',
    };
    const finalPayloadPay = customSuccessPayloadPay || {
      type: '180_PAY_SUCCESS',
      ...finalPayload,
    };
    const closePayload = {
      type: '180_PAYMENT_CLOSE',
      sessionId: targetSessionId,
      success: true,
      transactionId: finalPayload.transactionId,
      status: 'success',
      returnUrl: redirectUrl || finalPayload.returnUrl,
    };
    const closePayloadPay = {
      type: '180_PAY_CLOSE',
      ...closePayload,
    };

    if (typeof window !== 'undefined') {
      dispatchMobilePaymentEvent(finalPayload);
      dispatchMobilePaymentEvent(finalPayloadPay);
      dispatchMobilePaymentEvent(closePayload);
      dispatchMobilePaymentEvent(closePayloadPay);

      if (window.opener && !window.opener.closed) {
        try { window.opener.postMessage(finalPayload, '*'); } catch (_) {}
        try { window.opener.postMessage(finalPayloadPay, '*'); } catch (_) {}
        try { window.opener.postMessage(closePayload, '*'); } catch (_) {}
        try { window.opener.postMessage(closePayloadPay, '*'); } catch (_) {}
      }

      if (window.parent && window.parent !== window) {
        try { window.parent.postMessage(finalPayload, '*'); } catch (_) {}
        try { window.parent.postMessage(finalPayloadPay, '*'); } catch (_) {}
        try { window.parent.postMessage(closePayload, '*'); } catch (_) {}
        try { window.parent.postMessage(closePayloadPay, '*'); } catch (_) {}
      }
    }

    if (onClose) {
      onClose();
    }

    const dest = redirectUrl || finalPayload.returnUrl;
    if (dest) {
      try {
        if (typeof window !== 'undefined' && window.top && window.top !== window) {
          window.top.location.href = dest;
          return;
        }
      } catch (_) {}
      if (typeof window !== 'undefined') {
        window.location.href = dest;
      }
    }
  }, [session, sessionId, activeFinalAmount, activeCurrency, onClose]);

  const handleReturnToApp = useCallback(() => {
    if (completed) {
      notifyParentAndClose();
      return;
    }

    if (onClose) {
      onClose();
      return;
    }

    if (typeof window !== 'undefined') {
      const closePayload = {
        type: '180_PAYMENT_CLOSE',
        sessionId: session?.id || sessionId,
        referenceCode: payReferenceCode,
        error: 'SESSION_CANCELLED',
      };
      const closePayloadPay = {
        type: '180_PAY_CLOSE',
        sessionId: session?.id || sessionId,
      };
      const cancelPayload = {
        type: '180_PAYMENT_CANCEL',
        sessionId: session?.id || sessionId,
        status: 'cancelled',
      };

      dispatchMobilePaymentEvent(closePayload);
      dispatchMobilePaymentEvent(closePayloadPay);
      dispatchMobilePaymentEvent(cancelPayload);

      if (window.parent && window.parent !== window) {
        try { window.parent.postMessage(closePayload, '*'); } catch (_) {}
        try { window.parent.postMessage(closePayloadPay, '*'); } catch (_) {}
        try { window.parent.postMessage(cancelPayload, '*'); } catch (_) {}
      }

      if (window.opener && !window.opener.closed) {
        try { window.opener.postMessage(closePayload, '*'); } catch (_) {}
        try { window.opener.postMessage(closePayloadPay, '*'); } catch (_) {}
        try { window.opener.postMessage(cancelPayload, '*'); } catch (_) {}
        try { window.close(); } catch (_) {}
      }

      if (session?.cancelUrl) {
        const targetCancel = formatCancelUrl(session.cancelUrl, { sessionId: session?.id || sessionId, status: 'cancelled' });
        window.location.href = targetCancel;
        return;
      }

      if ((!window.parent || window.parent === window) && (!window.opener || window.opener.closed)) {
        window.history.back();
      }
    }
  }, [completed, notifyParentAndClose, session, sessionId, payReferenceCode, onClose]);

  const handlePaymentCompletion = useCallback((details: {
    transactionId?: string;
    creditedUserBalance?: number;
    fulfillment?: any;
    customReturnUrl?: string;
    subscriptionId?: string;
    razorpaySubscriptionId?: string;
    subscriptionStatus?: string;
  } = {}) => {
    if (completed) return;
    setIsVerifyingPayment(false);
    setCompleted(true);
    setPaying(false);
    setTopupLoading(false);

    if (details.fulfillment || session?.metadata?.fulfillment) {
      setSession((prev: any) => ({
        ...prev,
        metadata: {
          ...(prev?.metadata || {}),
          fulfillment: details.fulfillment || prev?.metadata?.fulfillment,
        },
      }));
    }

    if (typeof details.creditedUserBalance === 'number') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('180_wallet_updated', { detail: { balance: details.creditedUserBalance } })
        );
      }
      if (onSuccess) {
        onSuccess(details.creditedUserBalance);
      }
    }

    const txId = details.transactionId || session?.metadata?.transactionId || 'tx_' + Math.random().toString(36).substring(2, 10);
    const resolvedSubscriptionId =
      details.subscriptionId || (session?.metadata as any)?.subscriptionId || undefined;
    const resolvedRzpSubId =
      details.razorpaySubscriptionId || (session?.metadata as any)?.razorpaySubscriptionId || undefined;
    const resolvedSubStatus =
      details.subscriptionStatus || (session?.metadata as any)?.subscriptionStatus || undefined;
    const targetSessionId = session?.id || sessionId;
    const destUrl = details.customReturnUrl || session?.returnUrl || '';
    const formattedReturnUrl = destUrl ? formatReturnUrl(destUrl, {
      sessionId: targetSessionId,
      status: 'success',
      payment_id: txId,
      transactionId: txId,
      subscription_id: resolvedSubscriptionId,
      subscriptionId: resolvedSubscriptionId,
      razorpay_subscription_id: resolvedRzpSubId,
      orderId: (session?.metadata as any)?.orderId,
      amount: activeFinalAmount,
      currency: activeCurrency,
    }) : '';

    const liveSuccessPayload = {
      type: '180_PAYMENT_SUCCESS',
      sessionId: targetSessionId,
      transactionId: txId,
      mode: session?.mode || 'payment',
      subscriptionId: resolvedSubscriptionId,
      razorpaySubscriptionId: resolvedRzpSubId,
      subscriptionStatus: resolvedSubStatus,
      amount: activeFinalAmount,
      currency: activeCurrency,
      creditedUserBalance: details.creditedUserBalance,
      newBalance: details.creditedUserBalance,
      returnUrl: formattedReturnUrl || undefined,
      status: 'success',
    };
    const liveSuccessPayloadPay = {
      type: '180_PAY_SUCCESS',
      ...liveSuccessPayload,
    };
    successPayloadRef.current = liveSuccessPayload;

    // Auto-close after 500ms so the user doesn't need to tap Done
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(() => {
      notifyParentAndClose(liveSuccessPayload, liveSuccessPayloadPay, formattedReturnUrl);
    }, 500);
  }, [completed, session, sessionId, activeFinalAmount, activeCurrency, onSuccess, notifyParentAndClose]);

  const checkStatusRef = React.useRef(false);
  const checkSessionStatus = useCallback(async (isSilent = true) => {
    const targetId = session?.id || sessionId;
    if (!targetId || targetId === 'default' || completed) return false;
    if (checkStatusRef.current) {
      if (isSilent) return false;
      let waited = 0;
      while (checkStatusRef.current && waited < 2500) {
        await new Promise((r) => setTimeout(r, 100));
        waited += 100;
      }
      if (completed) return true;
    }
    checkStatusRef.current = true;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/status`), {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!res.ok) return false;
      const data = await res.json();
      if (data && (data.status === 'CAPTURED' || data.status === 'COMPLETED' || data.isPaid)) {
        if (!isSilent) toast.success('Payment verified & captured!');
        handlePaymentCompletion({
          transactionId: data.transactionId,
          fulfillment: data.fulfillment,
          customReturnUrl: data.returnUrl,
          subscriptionId: data.subscriptionId,
          razorpaySubscriptionId: data.razorpaySubscriptionId,
          subscriptionStatus: data.subscriptionStatus,
        });
        return true;
      }
    } catch (_) {
      // Ignore background network errors during polling
    } finally {
      checkStatusRef.current = false;
    }
    return false;
  }, [session?.id, sessionId, completed, handlePaymentCompletion]);

  // Poll backend status while Direct UPI QR modal is open on Desktop so mobile completion auto-completes Desktop
  useEffect(() => {
    if (!showDirectUpiModal || completed) return;
    const poll = setInterval(() => {
      checkSessionStatus(true);
    }, 2500);
    return () => clearInterval(poll);
  }, [showDirectUpiModal, completed, checkSessionStatus]);

  const handleLaunchDirectUpiApp = useCallback((uri: string) => {
    setIsVerifyingPayment(true);
    setVerifyingText('Opening UPI application... Your purchase will automatically confirm upon completion.');

    // Return handler: check if backend/native bridge already captured, otherwise prompt for 12-digit UTR (never mark paid on Back press)
    let returnHandled = false;
    const handleReturnFromUpiApp = async () => {
      if (returnHandled) return;
      returnHandled = true;
      setVerifyingText('Checking payment status...');
      try {
        const alreadyPaid = await checkSessionStatus(true);
        if (alreadyPaid) return;
      } catch (_) {}
      setIsVerifyingPayment(false);
      setAwaitingUtr(true);
      setShowDirectUpiModal(true);
    };

    const handleFocusReturn = () => {
      window.removeEventListener('focus', handleFocusReturn);
      document.removeEventListener('visibilitychange', handleVisibilityReturn);
      setTimeout(handleReturnFromUpiApp, 700);
    };

    const handleVisibilityReturn = () => {
      if (document.visibilityState === 'visible') {
        window.removeEventListener('focus', handleFocusReturn);
        document.removeEventListener('visibilitychange', handleVisibilityReturn);
        setTimeout(handleReturnFromUpiApp, 700);
      }
    };

    window.addEventListener('focus', handleFocusReturn);
    document.addEventListener('visibilitychange', handleVisibilityReturn);

    // Launch OS native UPI intent (shows all installed UPI apps on phone)
    try {
      window.location.href = uri;
    } catch (_) {}
  }, [checkSessionStatus]);

  const handleSaveQrScreenshot = useCallback(async () => {
    const qrSrc = nativeUpiQrUrl || directUpiQrUrl;
    if (!qrSrc || !directUpiData) return;

    const triggerDownload = (href: string) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = `180pay-upi-qr-${directUpiData.amount}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('QR स्क्रीनशॉट सेव हो गया! अब UPI ऐप से स्कैन करके पेमेंट करें और UTR डालें।');
    };

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('QR image load failed'));
        img.src = qrSrc;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 580;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        triggerDownload(qrSrc);
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(session?.app?.name || '180 Pay', canvas.width / 2, 48);

      ctx.fillStyle = '#4f46e5';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(`₹${directUpiData.amount}`, canvas.width / 2, 88);

      ctx.drawImage(img, 70, 112, 340, 340);

      ctx.fillStyle = '#334155';
      ctx.font = '600 16px monospace';
      ctx.fillText(directUpiData.upiId, canvas.width / 2, 492);

      ctx.fillStyle = '#64748b';
      ctx.font = '14px sans-serif';
      ctx.fillText('Scan & Pay, then enter 12-digit UTR to confirm', canvas.width / 2, 528);

      triggerDownload(canvas.toDataURL('image/png'));
    } catch (_) {
      triggerDownload(qrSrc);
    }
  }, [nativeUpiQrUrl, directUpiQrUrl, directUpiData, session?.app?.name]);

  const handleConfirmCompletedPayment = useCallback(async (utrOverride?: string) => {
    const cleanUtr = (utrOverride ?? utrInput).trim().replace(/\D/g, '');
    if (cleanUtr && cleanUtr.length !== 12) {
      toast.error('Please enter a valid 12-digit UPI Reference / UTR number');
      return;
    }
    setIsVerifyingPayment(true);
    setVerifyingText('Verifying payment receipt with bank...');
    try {
      const targetId = session?.id || sessionId;
      const autoRes = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/auto-verify`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalRefNo: cleanUtr || undefined,
          status: 'SUCCESS',
          responseCode: '00',
          txnRef: targetId,
        }),
      });
      const autoData = await autoRes.json();
      if (autoRes.ok && autoData.success) {
        if (autoData.status === 'CAPTURED') {
          handlePaymentCompletion({
            transactionId: autoData.transactionId,
            customReturnUrl: autoData.returnUrl,
          });
          return;
        }
        setIsVerifyingPayment(false);
        setAwaitingUtr(true);
        toast('Enter your 12-digit UPI Reference / UTR number from your UPI app to finalize verification.');
        return;
      }
      setIsVerifyingPayment(false);
      toast.error(autoData.error || 'Payment receipt could not be verified yet. Please check your 12-digit UTR.');
    } catch (_) {
      setIsVerifyingPayment(false);
      toast.error('Payment verification failed. Please check your connection.');
    }
  }, [session?.id, sessionId, utrInput, handlePaymentCompletion]);

  const fetchSessionAndWallet = async () => {
    try {
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('platform_auth_token') ||
            localStorage.getItem('token') ||
            localStorage.getItem('accessToken')
          : null;
      const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

      const urlSearchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      if (clientSessionId && !urlSearchParams.has('clientSessionId')) {
        urlSearchParams.set('clientSessionId', clientSessionId);
      }
      const qs = urlSearchParams.toString();
      const sessionUrl = getCoreApiUrl(
        `/api/oauth/checkout/sessions/${sessionId}${qs ? `?${qs}` : ''}`
      );

      // 1. Fetch Session with resilient auto-retry (recovers from mobile webview cold-connect lag)
      let sessionRes: Response | null = null;
      let lastNetworkErr: any = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          sessionRes = await fetch(sessionUrl, {
            headers: {
              Accept: 'application/json',
              ...authHeaders,
            },
            credentials: 'include',
          });
          if (sessionRes) {
            break;
          }
        } catch (fErr: any) {
          lastNetworkErr = fErr;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          }
        }
      }

      if (!sessionRes) {
        throw lastNetworkErr || new Error('Network connection issue');
      }

      let sessionInfo: any = null;
      let caughtDomainError: any = null;
      let sessionErrorMessage: string = '';
      try {
        const sessionData = await sessionRes.json();
        if (sessionData && sessionData.success) {
          sessionInfo = sessionData.data || sessionData.session;
          setDomainError(null);
          if (sessionInfo.hasPlatformGateway !== undefined) {
            setHasPlatformGateway(sessionInfo.hasPlatformGateway);
          } else if (sessionInfo.app?.enablePlatformGateway !== undefined) {
            setHasPlatformGateway(sessionInfo.app.enablePlatformGateway);
          }
          if (sessionInfo.hasDirectUpi !== undefined) {
            setHasDirectUpi(sessionInfo.hasDirectUpi);
          } else if (sessionInfo.app?.enableDirectUpi !== undefined) {
            setHasDirectUpi(sessionInfo.app.enableDirectUpi);
          }
        } else if (sessionData && (sessionData.error === 'forbidden_origin' || sessionData.details?.type === 'ORIGIN_NOT_ALLOWED' || sessionData.details?.type === 'REDIRECT_URI_MISMATCH')) {
          const currentOrigin = typeof window !== 'undefined' ? window.location.origin.toLowerCase() : '';
          const isPlatformHost = currentOrigin.includes('localhost:') || currentOrigin.includes('127.0.0.1:') || currentOrigin.includes('180.app') || currentOrigin.includes('180profile.com') || currentOrigin.includes('180core.cloud');
          if (!isPlatformHost) {
            caughtDomainError = {
              type: sessionData.details?.type || 'ORIGIN_NOT_ALLOWED',
              origin: sessionData.details?.origin || currentOrigin,
              appName: sessionData.details?.appName || 'Merchant Application',
              clientId: sessionData.details?.clientId,
              allowedOrigins: sessionData.details?.allowedOrigins || [],
              registeredUris: sessionData.details?.registeredUris || [],
              message: sessionData.message || sessionData.error,
            };
            setDomainError(caughtDomainError);
          }
        } else if (sessionData) {
          sessionErrorMessage = sessionData.message || sessionData.error || '';
        }
      } catch (_) {}

      // If domain whitelist error occurred, DO NOT fallback to mock parameters
      if (caughtDomainError) {
        if (typeof window !== 'undefined') {
          const lockPayload = {
            type: '180_MODAL_LOCK_CLOSE',
            reason: 'DOMAIN_NOT_WHITELISTED',
            details: caughtDomainError,
          };
          try { window.postMessage(lockPayload, '*'); } catch (_) {}
          if (window.parent && window.parent !== window) {
            try { window.parent.postMessage(lockPayload, '*'); } catch (_) {}
          }
        }
        setLoading(false);
        return;
      }

      if (sessionInfo) {
        setSession(sessionInfo);
        if (sessionInfo.id && sessionInfo.id !== sessionId) {
          setSessionId(sessionInfo.id);
        }
        if (sessionInfo.status === 'COMPLETED' || sessionInfo.status === 'CAPTURED') {
          handlePaymentCompletion({
            transactionId: sessionInfo.metadata?.transactionId,
            fulfillment: sessionInfo.metadata?.fulfillment,
            customReturnUrl: sessionInfo.returnUrl,
          });
        }
      } else {
        throw new Error(sessionErrorMessage || 'Failed to load checkout details');
      }

      // 2. Fetch Wallet asynchronously (Never block or fail checkout session if wallet fails)
      if (token) {
        fetch(getCoreApiUrl('/api/oauth/wallet'), { headers: authHeaders, credentials: 'include' })
          .then((res) => (res.ok ? res.json() : null))
          .then((walletData) => {
            if (walletData && walletData.success && walletData.data) {
              setWallet(walletData.data);
            }
          })
          .catch(() => {});
      }
    } catch (err: any) {
      console.warn('[180 Pay] Session fetch error:', err);
      const rawMsg = err.message || '';
      let displayError = rawMsg;
      if (rawMsg === 'Failed to fetch' || rawMsg.includes('Network connection issue')) {
        displayError = 'Unable to connect to payment server. Please check your network connection.';
      } else if (rawMsg.includes('session not found')) {
        displayError = ''; // Auto-healing will synthesize session on direct-order
      }
      if (displayError && !displayError.includes('Network connection issue')) {
        toast.error(displayError);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionId) {
      fetchSessionAndWallet();
    }
  }, [sessionId]);

  // ─── Two-Stage Loading: 180 Pay bottom sheet loads FIRST, then Razorpay loads in background ───
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // CRITICAL: Prioritize 180 Pay bottom sheet load & render first!
    if (loading || !session) return;

    // 1. Preconnect DNS & SSL to Razorpay endpoints in background
    const addPreconnect = (href: string) => {
      if (!document.querySelector(`link[href="${href}"]`)) {
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.href = href;
        document.head.appendChild(link);
      }
    };
    addPreconnect('https://checkout.razorpay.com');
    addPreconnect('https://api.razorpay.com');

    // 2. Instantly start loading Razorpay Checkout SDK into DOM in background
    if (!window.Razorpay && !document.querySelector('script[src*="checkout.razorpay.com"]')) {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.head.appendChild(script);
    }
  }, [loading, session]);

  // ─── Speculative Order Pre-Warming (Starts immediately after 180 Pay finishes loading) ────
  useEffect(() => {
    const allowZeroTrialPrewarm = Boolean(
    isAutoPaySubscription &&
    !session?.couponCode &&
    (subscriptionTrialDays > 0 || rawRecurringAmount > 0)
  );
    if (loading || !session || session.status === 'COMPLETED' || session.status === 'CAPTURED') return;
    if (!activeFinalAmount && !allowZeroTrialPrewarm) return;

    const targetId = session?.id || sessionId;
    // Do not pre-warm if session is a pure mock/default or if amount is free/0
    const hasResolvedApp = Boolean(session?.app?.id || session?.appId);
    if (!targetId || targetId === 'default' || targetId.startsWith('sess_demo_') || (targetId.startsWith('sess_sandbox_') && !hasResolvedApp)) return;
    if ((activeFinalAmount <= 0 || chargeAmount <= 0) && !allowZeroTrialPrewarm) return;

    // If order already pre-warmed for current charge amount and gateway currency, reuse it
    if (
      prewarmedOrderRef.current &&
      prewarmedOrderRef.current.amount === chargeAmount &&
      prewarmedOrderRef.current.currency === chargeCurrency
    ) {
      return;
    }

    const prewarm = async () => {
      try {
        const res = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/direct-order`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currency: chargeCurrency,
            amount: chargeAmount,
            title: session?.title,
            description: session?.description,
            appId: session?.app?.id || session?.appId,
            returnUrl: session?.returnUrl,
            cancelUrl: session?.cancelUrl,
            metadata: session?.metadata,
          }),
        });
        const data = await res.json();
        if (data.success && (data.data || data.orderId)) {
          const orderInfo = data.data || data;
          const orderObj = {
            orderId: orderInfo.orderId,
            subscriptionId: orderInfo.subscriptionId,
            checkoutMode: orderInfo.checkoutMode,
            trialDays: orderInfo.trialDays,
            setupAmount: orderInfo.setupAmount,
            recurringAmount: orderInfo.recurringAmount,
            nextChargeAt: orderInfo.nextChargeAt,
            stripeCheckoutUrl: orderInfo.stripeCheckoutUrl,
            payuPaymentUrl: orderInfo.payuPaymentUrl,
            amountPaise: orderInfo.amountPaise,
            currency: orderInfo.currency || chargeCurrency,
            keyId: orderInfo.keyId,
            amount: chargeAmount,
            gatewayType: orderInfo.gatewayType,
            gatewayBrand: orderInfo.gatewayBrand,
            hasDirectUpi: orderInfo.hasDirectUpi,
            hasPlatformGateway: orderInfo.hasPlatformGateway,
            directUpi: orderInfo.directUpi,
            clientSecret: orderInfo.clientSecret,
          };
          prewarmedOrderRef.current = orderObj;
          if (orderInfo.directUpi && orderInfo.checkoutMode !== 'subscription_autopay') {
            setDirectUpiData(orderInfo.directUpi);
          }
          if (orderInfo.hasPlatformGateway !== undefined) {
            setHasPlatformGateway(orderInfo.hasPlatformGateway);
          }
          if (orderInfo.hasDirectUpi !== undefined) {
            setHasDirectUpi(orderInfo.hasDirectUpi);
          }
          return orderObj;
        }
      } catch (err) {
        console.warn('[180 Pay] Silent background pre-warm:', err);
      }
      return null;
    };

    prewarmingPromiseRef.current = prewarm();
  }, [loading, session, chargeAmount, chargeCurrency, sessionId, isProduction, activeFinalAmount, isAutoPaySubscription, subscriptionTrialDays]);

  const handlePay = async () => {
    setPaying(true);
    const toastId = toast.loading('Authorizing payment with 180 Profile...');

    try {
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('platform_auth_token') ||
            localStorage.getItem('token') ||
            localStorage.getItem('accessToken')
          : null;
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const targetId = session?.id || sessionId;
      const res = await fetch(getCoreApiUrl(`/api/oauth/checkout/sessions/${targetId}/pay`), {
        method: 'POST',
        headers: authHeaders,
        credentials: 'include',
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Payment failed');
      }

      toast.success('Payment completed successfully!', { id: toastId });
      handlePaymentCompletion({
        transactionId: data.data?.transactionId,
        fulfillment: data.data?.fulfillment,
        customReturnUrl: data.data?.returnUrl,
      });
      return;
    } catch (err: any) {
      toast.error(err.message || 'Payment authorization failed', { id: toastId });
    } finally {
      setPaying(false);
    }
  };

  const handleDirectPayment = async (preferredRail?: 'UPI' | 'QR' | 'GATEWAY' | React.MouseEvent | unknown) => {
    if (!session || topupLoading) return;

    // Free promotional checkout (100% off coupon / 0 one-time charge; NOT for AutoPay mandate authorization unless promo coupon applied)
    const isAutoPayMandate = Boolean(
      isAutoPaySubscription &&
      !session?.couponCode &&
      (subscriptionTrialDays > 0 || rawRecurringAmount > 0)
    );
    if (activeFinalAmount <= 0 && !isAutoPayMandate) {
      setTopupLoading(true);
      const toastId = 'direct-pay-action';
      toast.loading('Completing promotional free checkout...', { id: toastId });
      try {
        const targetId = session?.id || sessionId;
        const res = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/direct-execute`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentMethod: 'PROMO_FREE',
            customerEmail: session?.customerEmail || (wallet?.user as any)?.email,
          }),
        });
        const data = await res.json();
        if (data.success) {
          toast.success('Promotional checkout completed successfully!', { id: toastId });
          if (data.fulfillment || data.session?.metadata?.fulfillment) {
            setSession((prev: any) => ({
              ...prev,
              metadata: {
                ...(prev?.metadata || {}),
                fulfillment: data.fulfillment || data.session?.metadata?.fulfillment,
              },
            }));
          }
          const txId = data.transactionId || 'tx_free_' + Math.random().toString(36).substring(2, 10);
          handlePaymentCompletion({
            transactionId: txId,
            fulfillment: data.fulfillment || data.session?.metadata?.fulfillment,
            customReturnUrl: session?.returnUrl,
          });
          return;
        } else {
          throw new Error(data.error || 'Failed to complete free promotional checkout');
        }
      } catch (err: any) {
        toast.error(err.message || 'Free checkout error', { id: toastId });
        setTopupLoading(false);
        return;
      }
    }



    let orderInfo: any = prewarmedOrderRef.current;
    const directToastId = 'direct-pay-action';

    // Zero-Latency Path: If order was pre-warmed during user dwell time, consume immediately!
    // Otherwise fallback smoothly to awaiting in-flight prewarm or requesting order
    if (
      !orderInfo ||
      orderInfo.amount !== chargeAmount ||
      orderInfo.currency !== chargeCurrency
    ) {
      setTopupLoading(true);
      try {
        if (prewarmingPromiseRef.current) {
          orderInfo = await prewarmingPromiseRef.current;
        }
        if (
          !orderInfo ||
          orderInfo.amount !== chargeAmount ||
          orderInfo.currency !== chargeCurrency
        ) {
          const targetId = session?.id || sessionId;
          const res = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/direct-order`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              currency: chargeCurrency,
              amount: chargeAmount,
              title: session?.title,
              description: session?.description,
              appId: session?.app?.id || session?.appId,
              returnUrl: session?.returnUrl,
              cancelUrl: session?.cancelUrl,
              metadata: session?.metadata,
            }),
          });
          const data = await res.json();
          if (!data.success) {
            throw new Error(data.error || 'Failed to initialize payment gateway');
          }
          orderInfo = data.data || data;
          prewarmedOrderRef.current = {
            orderId: orderInfo.orderId,
            subscriptionId: orderInfo.subscriptionId,
            checkoutMode: orderInfo.checkoutMode,
            trialDays: orderInfo.trialDays,
            setupAmount: orderInfo.setupAmount,
            recurringAmount: orderInfo.recurringAmount,
            nextChargeAt: orderInfo.nextChargeAt,
            stripeCheckoutUrl: orderInfo.stripeCheckoutUrl,
            payuPaymentUrl: orderInfo.payuPaymentUrl,
            amountPaise: orderInfo.amountPaise,
            currency: orderInfo.currency || chargeCurrency,
            keyId: orderInfo.keyId,
            amount: chargeAmount,
            gatewayType: orderInfo.gatewayType,
            gatewayBrand: orderInfo.gatewayBrand,
            hasDirectUpi: orderInfo.hasDirectUpi,
            hasPlatformGateway: orderInfo.hasPlatformGateway,
            directUpi: orderInfo.directUpi,
            clientSecret: orderInfo.clientSecret,
          };
          if (orderInfo.directUpi) {
            setDirectUpiData(orderInfo.directUpi);
          }
          if (orderInfo.hasPlatformGateway !== undefined) {
            setHasPlatformGateway(orderInfo.hasPlatformGateway);
          }
          if (orderInfo.hasDirectUpi !== undefined) {
            setHasDirectUpi(orderInfo.hasDirectUpi);
          }
        }
      } catch (err: any) {
        console.error('[180 Pay] Gateway initialization error:', err);
        const rawMsg = err.message || '';
        let displayError = rawMsg;
        if (rawMsg === 'Failed to fetch' || rawMsg.includes('Network connection issue')) {
          displayError = 'Unable to connect to payment server. Please check your internet connection or tap Pay to try again.';
        } else if (rawMsg.includes('session not found')) {
          displayError = 'Payment session could not be verified with gateway. Please refresh to start a new payment.';
        } else if (rawMsg.includes('expired')) {
          displayError = 'This checkout session has expired. Please refresh the page to start a new payment.';
        }
        toast.error(displayError || 'Failed to prepare payment', { id: directToastId });
        setTopupLoading(false);
        return;
      }
    }

    // Direct Native UPI Route (Never intercept Razorpay AutoPay subscriptions—static UPI QR cannot register e-Mandates)
    const targetRail = typeof preferredRail === 'string' ? preferredRail : undefined;
    const isAutoPayGatewayOrder = Boolean(
      orderInfo?.checkoutMode === 'subscription_autopay' ||
      orderInfo?.subscriptionId
    );
    const effectiveUpi = orderInfo?.directUpi || directUpiData;
    const shouldRouteToUpi =
      !isAutoPayGatewayOrder && (
        ((targetRail === 'UPI' || targetRail === 'QR') && effectiveUpi) ||
        (orderInfo?.gatewayType === 'DIRECT_UPI' && !orderInfo?.hasPlatformGateway && effectiveUpi) ||
        (targetRail !== 'GATEWAY' && (orderInfo?.gatewayType === 'DIRECT_UPI' || (!orderInfo?.hasPlatformGateway && effectiveUpi)))
      );

    if (shouldRouteToUpi && effectiveUpi) {
      toast.dismiss(directToastId);
      setDirectUpiData(effectiveUpi);
      setTopupLoading(false);

      // Always show the focused QR + Copy UPI ID + UTR verification screen (avoids NPCI personal-VPA intent blocks on mobile)

      // Generate a standard web QR pointing to this 180 Pay checkout page (auto-replace localhost with LAN IP for phone scanning)
      const targetId = session?.id || sessionId;
      let qrBaseOrigin = process.env.NEXT_PUBLIC_PUBLIC_CHECKOUT_ORIGIN || '';
      if (!qrBaseOrigin && typeof window !== 'undefined') {
        const { protocol, hostname, port, origin } = window.location;
        const lanIp = orderInfo?.lanIp || session?.lanIp;
        if ((hostname === 'localhost' || hostname === '127.0.0.1') && lanIp) {
          qrBaseOrigin = `${protocol}//${lanIp}${port ? `:${port}` : ''}`;
        } else {
          qrBaseOrigin = origin;
        }
      }
      const mobilePageUrl = qrBaseOrigin
        ? `${qrBaseOrigin.replace(/\/$/, '')}/checkout/${encodeURIComponent(targetId)}?rail=upi`
        : effectiveUpi.qrPayload;

      setAwaitingUtr(false);
      setShowDirectUpiModal(true);
      if (effectiveUpi.qrPayload) {
        QRCode.toDataURL(effectiveUpi.qrPayload, {
          width: 360,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
          .then(setNativeUpiQrUrl)
          .catch(() => {});
      }
      if (mobilePageUrl) {
        QRCode.toDataURL(mobilePageUrl, {
          width: 360,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
          .then(setDirectUpiQrUrl)
          .catch(() => {});
      }
      return;
    }

    if (orderInfo?.hasPlatformGateway === false) {
      toast.error('Gateway payment is disabled for this app. Please pay via Direct UPI.', { id: directToastId });
      setTopupLoading(false);
      return;
    }

    if (orderInfo?.gatewayType === 'STRIPE' && orderInfo?.stripeCheckoutUrl) {
      toast.dismiss(directToastId);
      setTopupLoading(false);
      if (window.top && window.top !== window) {
        try {
          window.top.location.href = orderInfo.stripeCheckoutUrl;
          return;
        } catch {
          window.open(orderInfo.stripeCheckoutUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      }
      window.location.href = orderInfo.stripeCheckoutUrl;
      return;
    }

    if (orderInfo?.gatewayType === 'PAYU') {
      if (!orderInfo.payuPaymentUrl) {
        toast.error('PayU checkout link could not be generated. Please try again.', { id: directToastId });
        setTopupLoading(false);
        return;
      }
      if (window.top && window.top !== window) {
        try {
          window.top.location.href = orderInfo.payuPaymentUrl;
          return;
        } catch {
          window.open(orderInfo.payuPaymentUrl, '_blank', 'noopener,noreferrer');
          setTopupLoading(false);
          return;
        }
      }
      window.location.href = orderInfo.payuPaymentUrl;
      return;
    }

    // Ensure Razorpay SDK is available
    if (!window.Razorpay) {
      setTopupLoading(true);
      toast.loading('Opening payment gateway...', { id: directToastId });
      try {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector('script[src*="checkout.razorpay.com"]') as HTMLScriptElement;
          if (existing) {
            if ((window as any).Razorpay) return resolve();
            existing.addEventListener('load', () => resolve());
            existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay')));
            setTimeout(resolve, 1000);
          } else {
            const script = document.createElement('script');
            script.src = 'https://checkout.razorpay.com/v1/checkout.js';
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Failed to load Razorpay payment engine'));
            document.head.appendChild(script);
          }
        });
      } catch (err: any) {
        toast.error(err.message, { id: directToastId });
        setTopupLoading(false);
        return;
      }
    }

    try {
      const { orderId, subscriptionId, checkoutMode, amountPaise, keyId, currency: orderCurrency } = orderInfo!;
      const isRazorpaySubscriptionCheckout = Boolean(
        subscriptionId || checkoutMode === 'subscription_autopay' || orderId?.startsWith('sub_')
      );

      let storedUser: any = null;
      try {
        storedUser = JSON.parse(localStorage.getItem('user') || '{}');
      } catch (_) {}

      let rzpInstance: any = null;
      let pollInterval: any = null;
      let cleanupListeners: (() => void) | null = null;

      const stopPolling = () => {
        if (pollInterval) {
          clearInterval(pollInterval);
          pollInterval = null;
        }
        if (cleanupListeners) {
          cleanupListeners();
          cleanupListeners = null;
        }
      };

      const startPolling = () => {
        stopPolling();
        pollInterval = setInterval(async () => {
          const isDone = await checkSessionStatus(true);
          if (isDone) {
            stopPolling();
          }
        }, 2500);

        const onVisibilityChange = async () => {
          if (document.visibilityState === 'visible') {
            const isDone = await checkSessionStatus(true);
            if (isDone) {
              stopPolling();
            }
          }
        };

        const onWindowFocus = async () => {
          const isDone = await checkSessionStatus(true);
          if (isDone) {
            stopPolling();
          }
        };

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('focus', onWindowFocus);

        cleanupListeners = () => {
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('focus', onWindowFocus);
        };
      };

      const rawLogoUrl = typeof session.app?.logoUrl === 'string' ? session.app.logoUrl.trim() : '';
      const gatewayLogoUrl =
        rawLogoUrl &&
        rawLogoUrl.length <= 2048 &&
        (rawLogoUrl.startsWith('https://') || rawLogoUrl.startsWith('http://'))
          ? rawLogoUrl
          : undefined;

      // Exact parameter match: for Razorpay AutoPay subscriptions use subscription_id (never order_id/amount conflict)
      const options: any = {
        key: keyId,
        ...(isRazorpaySubscriptionCheckout
          ? {
              subscription_id: subscriptionId || orderId,
            }
          : {
              amount: amountPaise,
              currency: orderCurrency || chargeCurrency,
              order_id: orderId,
            }),
        name: session.app?.name || '180 Pay Secure Checkout',
        description: session.title || (isRazorpaySubscriptionCheckout ? 'AutoPay Subscription' : 'Direct Checkout'),
        image: gatewayLogoUrl,
        theme: { color: '#2563eb' },
        prefill: {
          name: storedUser?.name || undefined,
          email: storedUser?.email || session?.metadata?.customerEmail || undefined,
        },
        ...(!isIndia ? {
          method: {
            card: true,
            upi: false,
            netbanking: false,
            wallet: false,
            emi: false,
            paylater: false,
          },
        } : {}),
        handler: async function (response: any) {
          toast.dismiss(directToastId);
          setIsVerifyingPayment(true);
          setVerifyingText(
            isRazorpaySubscriptionCheckout
              ? 'Verifying AutoPay mandate and activating subscription...'
              : 'Verifying cryptographic signature and securing transaction...'
          );
          const verifyStart = Date.now();
          let verified = false;

          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 15000);

            const targetId = session?.id || sessionId;
            const verifyRes = await fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/direct-verify`), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                orderId: response.razorpay_order_id || (isRazorpaySubscriptionCheckout ? (subscriptionId || orderId) : orderId),
                subscriptionId: response.razorpay_subscription_id || (isRazorpaySubscriptionCheckout ? (subscriptionId || orderId) : undefined),
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              }),
            });
            clearTimeout(timeoutId);

            if (verifyRes.ok) {
              const verifyData = await verifyRes.json();
              if (verifyData.success) {
                verified = true;
                stopPolling();
                const elapsed = Date.now() - verifyStart;
                if (elapsed < 650) {
                  await new Promise((r) => setTimeout(r, 650 - elapsed));
                }
                setIsVerifyingPayment(false);
                handlePaymentCompletion({
                  transactionId: response.razorpay_payment_id,
                  creditedUserBalance: verifyData.creditedUserBalance,
                  fulfillment: verifyData.fulfillment || verifyData.session?.metadata?.fulfillment,
                  customReturnUrl: verifyData.returnUrl,
                  subscriptionId: verifyData.subscriptionId,
                  razorpaySubscriptionId: verifyData.razorpaySubscriptionId,
                  subscriptionStatus: verifyData.subscriptionStatus,
                });
                return;
              }
            }
          } catch (e: any) {
            console.warn('[180 Pay] Direct verify attempt warning, falling back to authoritative reconciliation:', e.message);
          }

          // Authoritative Fallback: Fast Reconciliation via Gateway Status
          if (!verified) {
            try {
              setVerifyingText('Confirming bank settlement status...');
              const isDone = await checkSessionStatus(true);
              if (isDone) {
                verified = true;
                stopPolling();
                setIsVerifyingPayment(false);
                return;
              }
              // Fast retry after 800ms in case gateway processing took a moment
              await new Promise((r) => setTimeout(r, 800));
              const isDoneRetry = await checkSessionStatus(true);
              if (isDoneRetry) {
                verified = true;
                stopPolling();
                setIsVerifyingPayment(false);
                return;
              }
            } catch (_) {}
          }

          setIsVerifyingPayment(false);
          if (!verified) {
            toast.error('Payment verification in progress. Please check status in a moment.');
          }
          setTopupLoading(false);
        },
        modal: {
          ondismiss: async () => {
            toast.dismiss(directToastId);
            setTopupLoading(false);
            if (completed) return;

            // When returning from UPI apps, the modal may dismiss while payment was authorized in PhonePe/Paytm
            setIsVerifyingPayment(true);
            setVerifyingText('Verifying payment confirmation from UPI application...');
            const dismissStart = Date.now();
            let verified = false;

            for (let attempt = 0; attempt < 3; attempt++) {
              const isDone = await checkSessionStatus(true);
              if (isDone) {
                verified = true;
                break;
              }
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 700));
              }
            }

            stopPolling();
            const elapsed = Date.now() - dismissStart;
            if (verified && elapsed < 650) {
              await new Promise((r) => setTimeout(r, 650 - elapsed));
            }
            setIsVerifyingPayment(false);

            const targetId = session?.id || sessionId;
            if (!verified && targetId && targetId !== 'default') {
              fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/track-event`), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: 'GATEWAY_DISMISSED', clientSessionId: clientSessionId || undefined }),
              }).catch(() => {});
            }
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzpInstance = rzp;
      rzp.on('payment.failed', function (resp: any) {
        stopPolling();
        const desc = resp.error?.description || resp.error?.reason || 'Payment failed or declined.';
        toast.error(desc);
        setTopupLoading(false);
      });
      rzp.open();
      startPolling();

      const targetId = session?.id || sessionId;
      if (targetId && targetId !== 'default') {
        fetch(getCoreApiUrl(`/api/v1/checkout/sessions/${targetId}/track-event`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'GATEWAY_OPENED', clientSessionId: clientSessionId || undefined }),
        }).catch(() => {});
      }
      toast.dismiss(directToastId);
      setTopupLoading(false);
    } catch (err: any) {
      toast.error(err.message || 'Payment gateway initialization failed', { id: directToastId });
      setTopupLoading(false);
    }
  };

  const autoPayTriggeredRef = React.useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !session || loading || completed || paying || topupLoading) return;
    if (autoPayTriggeredRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('stripe_session_id')) {
      autoPayTriggeredRef.current = true;
      checkSessionStatus(false);
      return;
    }
    if (params.get('autoPayGateway') === '1') {
      autoPayTriggeredRef.current = true;
      handleDirectPayment('GATEWAY');
    }
  }, [session, loading, completed, paying, topupLoading, checkSessionStatus]);


  // ─── 180 Pay Maintenance Lock Screen ────────────────────────────────────
  if (isMaintenance && !isMaintenanceBypassed) {
    return (
      <div className="w-full flex items-center justify-center p-2 sm:p-4 min-h-[380px]">
        <MaintenanceLockWall
          mode="payment"
          compact
          fullScreen={false}
          title="180 Pay Under Scheduled Maintenance"
          subtitle="Sovereign Payment Gateway Paused"
          description="Our payment clearing engine is currently undergoing routine sovereign maintenance. Payment checkouts, UPI captures, and automated debits are temporarily locked to protect your transactions."
          estimatedTime="Under 2 hours"
          allowBypass={true}
          onDismiss={() => {
            if (onClose) onClose();
            if (typeof window !== 'undefined') {
              try {
                window.parent.postMessage({ type: '180_PAYMENT_CLOSE' }, '*');
                window.parent.postMessage({ type: '180_PAY_CLOSE' }, '*');
                window.parent.postMessage({ type: '180_MODAL_CLOSE' }, '*');
              } catch (_) {}
            }
          }}
        />
      </div>
    );
  }

  if (!isMounted || loading) {
    return <AdaptiveSkeleton screen="checkout" />;
  }

  if (isVerifyingPayment) {
    return (
      <div 
        role="status" 
        aria-live="polite"
        className="w-full py-12 px-4 text-center space-y-6 animate-in fade-in zoom-in-95 duration-200 font-sans flex flex-col items-center justify-center min-h-[380px]"
      >
        <div className="relative flex items-center justify-center">
          {/* Revolving glowing aura */}
          <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-blue-500/20 via-blue-500/20 to-emerald-500/20 blur-xl animate-pulse" />
          
          {/* Spinning concentric progression rings */}
          <div className="relative w-24 h-24 flex items-center justify-center">
            {/* Outer track */}
            <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="42"
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="5"
                fill="none"
              />
              <circle
                cx="50"
                cy="50"
                r="42"
                className="stroke-blue-600 dark:stroke-blue-400"
                strokeWidth="5"
                strokeDasharray="264"
                strokeDashoffset="70"
                strokeLinecap="round"
                fill="none"
              >
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0 50 50"
                  to="360 50 50"
                  dur="1.2s"
                  repeatCount="indefinite"
                />
              </circle>
            </svg>

            {/* Inner 180 Core Icon */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-900 shadow-md border border-slate-100 dark:border-slate-800 flex items-center justify-center">
                <OneEightyCoreIcon className="w-7 h-7 text-blue-600 dark:text-blue-400 animate-pulse" />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2 max-w-xs">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
            Verifying Payment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
            {verifyingText}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping inline-block" />
          <span>Confirming with banking network...</span>
        </div>
      </div>
    );
  }

  if (completed) {
    const fulfillment = session?.metadata?.fulfillment;
    const hasRedirect = Boolean(session?.returnUrl || fulfillment?.redirectUrl);
    return (
      <div 
        role="alert" 
        aria-live="assertive"
        className="w-full py-10 px-4 text-center space-y-5 animate-in zoom-in-95 font-sans"
      >
        <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-sm">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">Payment Completed!</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {currencyService.format(activeFinalAmount, activeCurrency)} paid to <strong className="text-slate-900 dark:text-white">{session?.app?.name || 'Merchant'}</strong>.
          </p>
        </div>

        {/* Receipt Details Card */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/40 p-4 text-left space-y-2.5 max-w-sm mx-auto text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-800">
            <span className="text-slate-500 font-medium">Status</span>
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verified & Paid
            </span>
          </div>
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-800">
            <span className="text-slate-500 font-medium">Amount</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {currencyService.format(activeFinalAmount, activeCurrency)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-medium">Reference Code</span>
            <div className="flex items-center gap-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
              <span>{payReferenceCode}</span>
              <button
                type="button"
                onClick={handleCopyReferenceCode}
                className="p-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Copy Reference Code"
              >
                <Copy className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Fulfillment Secret Message / License Key */}
        {fulfillment?.fulfillmentMessage && (
          <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 p-4 text-left space-y-2 max-w-sm mx-auto">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Digital Access / License Key
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(fulfillment.fulfillmentMessage);
                  toast.success('Copied to clipboard');
                }}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 font-mono text-xs text-slate-800 dark:text-slate-200 select-all break-all border border-slate-200 dark:border-slate-800">
              {fulfillment.fulfillmentMessage}
            </div>
          </div>
        )}

        {/* Fulfillment Download File */}
        {fulfillment?.fulfillmentFileUrl && (
          <div className="pt-2 max-w-sm mx-auto">
            <a
              href={fulfillment.fulfillmentFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-all shadow-lg shadow-blue-600/20"
            >
              <Download className="w-4 h-4" />
              Download Digital Asset
            </a>
          </div>
        )}

        {/* Action / Redirect Status (auto-closes after 500ms, no Done button) */}
        {hasRedirect ? (
          <div className="pt-2 max-w-sm mx-auto space-y-2">
            <a
              href={session?.returnUrl || fulfillment?.redirectUrl}
              onClick={(e) => {
                e.preventDefault();
                notifyParentAndClose(undefined, undefined, session?.returnUrl || fulfillment?.redirectUrl);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 font-semibold text-xs transition-all shadow-sm cursor-pointer"
            >
              <span>Continue to {session?.app?.name || 'Merchant'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <p className="text-[11px] text-slate-500">Redirecting automatically...</p>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 pt-1">Closing automatically...</p>
        )}
      </div>
    );
  }

  // ─── STRICT UNWHITELISTED DOMAIN ERROR SCREEN (NO CLOSE OPTION) ─────────
  if (domainError) {
    return (
      <div 
        role="alert" 
        aria-live="assertive"
        className="w-full py-4 space-y-5 font-sans text-left animate-in zoom-in-95"
      >
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-slate-900 relative overflow-hidden">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0 text-amber-600">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700">
                  180 PAY DEV DIAGNOSTIC
                </span>
                <span className="text-[10px] font-mono text-slate-600">
                  {domainError.type || 'ORIGIN_NOT_ALLOWED'}
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                Domain / Origin Not Whitelisted
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                The domain &apos;{domainError.origin}&apos; is not registered for application &apos;{domainError.appName || 'Merchant'}&apos;{domainError.clientId ? ` (${domainError.clientId})` : ''}.
              </p>
            </div>
          </div>
        </div>

        {/* Diagnostics Summary */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/60">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-slate-500" />
              Diagnostics Summary
            </span>
            <button
              type="button"
              onClick={handleCopyErrorDetails}
              className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
            >
              {copiedDetails ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span className="text-emerald-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Details</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">REFERENCE CODE</span>
            <code className="bg-white px-2 py-1 rounded border border-slate-200 font-mono text-[11px] text-blue-700 font-bold break-all select-all">
              {payReferenceCode}
            </code>
          </div>

          {domainError.clientId && (
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">CLIENT ID</span>
              <code className="bg-white px-2 py-1 rounded border border-slate-200 font-mono text-[11px] text-slate-700 break-all select-all">
                {domainError.clientId}
              </code>
            </div>
          )}

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] uppercase tracking-wider text-rose-500 font-semibold">UNREGISTERED DOMAIN / ORIGIN</span>
            <code className="bg-rose-50/80 border border-rose-200 px-2 py-1 rounded font-mono text-[11px] text-rose-700 break-all select-all font-semibold">
              {domainError.origin || 'N/A'}
            </code>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">
              CURRENTLY ALLOWED DOMAINS ({domainError.allowedOrigins?.length || 0})
            </span>
            {domainError.allowedOrigins && domainError.allowedOrigins.length > 0 ? (
              <div className="bg-white rounded border border-slate-200 p-2 space-y-1">
                {domainError.allowedOrigins.map((ao: string, idx: number) => (
                  <div key={idx} className="font-mono text-[11px] text-slate-700 flex items-center gap-1.5">
                    <span className="text-slate-400">•</span> {ao}
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded border border-slate-200 p-2 font-mono text-[11px] text-slate-400 italic">
                None registered yet
              </div>
            )}
          </div>
        </div>

        {/* How to Fix This */}
        <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 flex items-start gap-2.5 text-xs text-blue-900">
          <HelpCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-blue-950">How to Fix This</p>
            <p className="text-blue-800/90 leading-relaxed text-[11px]">
              Add &apos;{domainError.origin}&apos; to the Allowed Web Origins list of &apos;{domainError.appName || 'Application'}&apos; in your 180 Developer Portal.
            </p>
          </div>
        </div>

        {/* Action Controls - STRICTLY NO CLOSE OPTION */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={fetchSessionAndWallet}
            className="flex-1 py-2 px-3 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-800 active:scale-[0.99] transition-all cursor-pointer shadow-xs min-h-[38px]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-verify</span>
          </button>

          <a
            href={isProduction ? 'https://developer.180core.cloud' : 'http://localhost:3008'}
            target="_blank"
            rel="noreferrer"
            className="flex-1 py-2 px-3 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-blue-700 active:scale-[0.99] transition-all cursor-pointer shadow-xs min-h-[38px]"
          >
            <span>Developer Console</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (!session) {
    // ─── 1. PRODUCTION MODE: Enterprise Clean Fallback Screen ───────────────
    if (isProduction && !showDevInspector) {
      return (
        <div 
          role="alert" 
          aria-live="assertive"
          className="w-full py-10 text-center space-y-6 font-sans animate-in zoom-in-95"
        >
          {/* Brand & Security Status */}
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 flex items-center justify-center mx-auto shadow-sm">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Unable to process payment
            </h2>
            <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
              Your card, wallet, or bank account has <strong className="text-slate-900 font-bold">NOT</strong> been charged. Please try again or return to the application.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={fetchSessionAndWallet}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-blue-700 active:scale-[0.99] transition-all cursor-pointer shadow-sm min-h-[42px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>

            <button
              type="button"
              onClick={handleReturnToApp}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-[0.99] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer min-h-[42px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Application</span>
            </button>
          </div>

          {/* Reference Code Telemetry Box */}
          <div className="pt-2 border-t border-slate-100">
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex items-center justify-between gap-3 text-left">
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-600 block">
                  Reference Code
                </span>
                <span className="text-xs font-mono font-bold text-slate-900 select-all">
                  {payReferenceCode}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyReferenceCode}
                className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 bg-white border border-slate-200 px-2.5 py-1.5 rounded-lg shadow-2xs transition-colors shrink-0 cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-600 font-bold">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Subtle Dev Expander */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowDevInspector(true)}
              className="text-[11px] font-medium text-slate-600 hover:text-slate-700 flex items-center justify-center gap-1 mx-auto transition-colors"
            >
              <span>Developer Diagnostics</span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        </div>
      );
    }

    // ─── 2. DEVELOPMENT MODE: Full Payment Diagnostic Inspector ────────────
    return (
      <div 
        role="alert" 
        aria-live="assertive"
        className="w-full py-4 space-y-5 font-sans text-left animate-in zoom-in-95"
      >
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-slate-900 relative overflow-hidden">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0 text-amber-600">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700">
                  180 Pay Dev Diagnostic
                </span>
                <span className="text-[10px] font-mono text-slate-600">
                  INVALID_SESSION
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                Checkout Session Not Found or Expired
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                The session identifier was not recognized or has exceeded its validity window.
              </p>
            </div>
          </div>
        </div>

        {/* Diagnostics Box */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/60">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-slate-500" />
              Session Diagnostics
            </span>
            <button
              type="button"
              onClick={handleCopyErrorDetails}
              className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
            >
              {copiedDetails ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span className="text-emerald-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Details</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">Reference Code</span>
            <code className="bg-white px-2 py-1 rounded border border-slate-200 font-mono text-[11px] text-blue-700 font-bold break-all select-all">
              {payReferenceCode}
            </code>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] uppercase tracking-wider text-rose-500 font-semibold">Session ID</span>
            <code className="bg-rose-50/80 border border-rose-200 px-2 py-1 rounded font-mono text-[11px] text-rose-700 break-all select-all font-semibold">
              {sessionId || 'N/A'}
            </code>
          </div>
        </div>

        {/* Resolution Guide Callout */}
        <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 flex items-start gap-2.5 text-xs text-blue-900">
          <HelpCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-blue-950">Local Testing Recommendation</p>
            <p className="text-blue-800/90 leading-relaxed text-[11px]">
              For local sandbox testing, ensure your session prefix starts with <code className="bg-white/80 px-1 py-0.5 rounded font-mono font-bold text-blue-900">sess_sandbox_</code> or verify your checkout server endpoint in the{' '}
              <a
                href={isProduction ? 'https://developer.180core.cloud' : 'http://localhost:3008'}
                target="_blank"
                rel="noreferrer"
                className="font-bold underline hover:text-blue-950 inline-flex items-center gap-0.5"
              >
                180 Developer Portal <ExternalLink className="w-2.5 h-2.5 inline" />
              </a>.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={fetchSessionAndWallet}
            className="flex-1 py-2 px-3 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-800 active:scale-[0.99] transition-all cursor-pointer shadow-xs min-h-[38px]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Fetch</span>
          </button>

          <a
            href={isProduction ? 'https://developer.180core.cloud' : 'http://localhost:3008'}
            target="_blank"
            rel="noreferrer"
            className="flex-1 py-2 px-3 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-blue-700 active:scale-[0.99] transition-all cursor-pointer shadow-xs min-h-[38px]"
          >
            <span>Developer Console</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={handleReturnToApp}
            className="py-2 px-3 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 active:scale-[0.99] font-bold text-xs transition-all cursor-pointer min-h-[38px]"
          >
            Close
          </button>
        </div>

        {isProduction && showDevInspector ? (
          <button
            type="button"
            onClick={() => setShowDevInspector(false)}
            className="text-[11px] font-medium text-slate-600 hover:text-slate-700 flex items-center justify-center gap-1 mx-auto transition-colors pt-1"
          >
            <ChevronUp className="w-3 h-3" />
            <span>Switch to Standard View</span>
          </button>
        ) : null}
      </div>
    );
  }

  const isSandbox = Boolean(
    sessionId && (
      sessionId.startsWith('sess_sandbox_') ||
      sessionId.startsWith('sess_demo_') ||
      sessionId.startsWith('sess_180pay_') ||
      sessionId.startsWith('sess_dev_') ||
      sessionId.startsWith('cs_') ||
      sessionId === 'default'
    )
  );

  const isDeveloperBilling = Boolean(
    sessionId?.startsWith('sess_dev_') ||
    session?.metadata?.source === 'DEVELOPER_PORTAL_BILLING' ||
    session?.title?.toLowerCase().includes('180 core') ||
    session?.title?.toLowerCase().includes('developer portal')
  );

  const vendorDisplayName = isTopUpSession
    ? '180 Pay'
    : isDeveloperBilling
    ? '180 Core'
    : (session.app?.name || 'Merchant');

  const vendorSubtitle = isTopUpSession
    ? 'Universal Prepaid Wallet'
    : isDeveloperBilling
    ? 'Official Platform Subscription'
    : 'Verified Merchant';

  return (
    <div className="w-full space-y-5 text-slate-900 dark:text-zinc-100 font-sans antialiased">
      {!showDirectUpiModal && (
        <>
          {/* Vendor Header */}
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-zinc-800/80 pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 min-w-[44px] min-h-[44px] max-w-[44px] max-h-[44px] rounded-2xl bg-gradient-to-tr from-blue-600 to-blue-600 p-[1px] shadow-xs shrink-0 overflow-hidden">
            <div className="w-full h-full bg-white dark:bg-zinc-900 rounded-2xl flex items-center justify-center font-bold text-blue-700 dark:text-blue-400 text-xs overflow-hidden">
              {session.app?.logoUrl && !logoFailed ? (
                <img
                  src={session.app.logoUrl}
                  alt={vendorDisplayName}
                  className="w-full h-full object-cover"
                  onError={() => setLogoFailed(true)}
                />
              ) : isTopUpSession ? (
                <div className="w-full h-full bg-gradient-to-tr from-blue-600 via-blue-600 to-emerald-500 rounded-2xl flex items-center justify-center text-white">
                  <Wallet className="w-5 h-5" />
                </div>
              ) : isDeveloperBilling ? (
                <div className="w-full h-full bg-gradient-to-tr from-blue-600 via-blue-600 to-blue-600 rounded-2xl flex items-center justify-center font-black text-white text-xs tracking-tighter">
                  180
                </div>
              ) : (
                <span>{session.app?.name ? session.app.name.slice(0, 2).toUpperCase() : 'ME'}</span>
              )}
            </div>
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 tracking-tight truncate">
              {vendorDisplayName}
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            </h1>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">{vendorSubtitle}</span>
          </div>
        </div>

        {/* Country & Currency Selector Trigger (In place of Verified badge) */}
        <button
          type="button"
          onClick={openCountrySheet}
          className="group px-2.5 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-bold text-slate-800 dark:text-zinc-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2 shadow-2xs shrink-0"
          title="Click to select billing country and currency"
        >
          <span className="text-base leading-none">{activeCountry.flag}</span>
          <span className="max-w-[100px] sm:max-w-[140px] truncate">{activeCountry.name}</span>
          <span className="font-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-700 text-blue-600 dark:text-blue-400">
            {activeCurrency}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 transition-colors shrink-0" />
        </button>
      </div>

      {/* Item Summary */}
      <div className="bg-white dark:bg-zinc-900/70 rounded-2xl p-4 border border-slate-200/80 dark:border-zinc-800/80 shadow-2xs space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 tracking-tight leading-snug">{session.title}</h2>
              {isSubscriptionSession && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shrink-0">
                  {isAutoPaySubscription ? 'AutoPay e-Mandate' : `Recurring ${session.billingInterval || 'Monthly'}`}
                </span>
              )}
            </div>
            {session.description && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">{session.description}</p>
            )}
            {isSubscriptionSession && (
              <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium mt-1">
                {subscriptionTrialDays > 0
                  ? `${subscriptionTrialDays}-day trial · ${currencyService.format(activeFinalAmount, activeCurrency)} today, then ${currencyService.format(displayRecurringAmount, activeCurrency)}/${billingCycleLabel}. Cancel anytime.`
                  : `Auto-debits ${currencyService.format(displayRecurringAmount, activeCurrency)} every ${billingCycleLabel === 'yr' ? 'year' : billingCycleLabel === 'wk' ? 'week' : 'month'}. Cancel anytime.`}
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="text-xl font-extrabold text-slate-900 dark:text-zinc-100 tracking-tight">
                {currencyService.format(activeFinalAmount, activeCurrency)}
              </span>
              {activeDiscountAmount > 0 && (
                <span className="text-xs text-slate-400 dark:text-zinc-500 line-through font-mono">
                  {currencyService.format(activeOriginalAmount, activeCurrency)}
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-mono mt-0.5">
              {activeCurrency} {isSubscriptionSession ? (subscriptionTrialDays > 0 ? 'DUE TODAY' : `/ ${billingCycleLabel}`) : ''}
            </div>
            {!isSupportedByGateway && (
              <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                Billed as {currencyService.format(chargeAmount, chargeCurrency)} via Card
              </div>
            )}
            {isSupportedByGateway && activeCurrency !== developerOriginalCurrency && (
              <div className="text-[10.5px] text-blue-600 dark:text-blue-400 font-medium mt-0.5">
                ≈ {currencyService.format(rawDeveloperOriginal, developerOriginalCurrency)}
              </div>
            )}
          </div>
        </div>
      </div>
        </>
      )}

      {/* Interactive Country Selection Bottom Sheet */}
      {showCountryModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center pointer-events-auto">
          {/* Backdrop with Fade In / Fade Out */}
          <div
            onClick={closeCountrySheet}
            className={`fixed inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs transition-opacity duration-300 ease-out ${
              isCountrySheetVisible ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Bottom Sheet Drawer with Smooth Slide Up / Slide Down Animation */}
          <div
            style={{
              transform: !isCountrySheetVisible
                ? 'translateY(100%)'
                : isDraggingCountry
                ? `translateY(${Math.max(0, countryDragY)}px)`
                : 'translateY(0)',
              transition: isDraggingCountry
                ? 'none'
                : isCountrySheetVisible
                ? 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1)'
                : 'transform 0.28s cubic-bezier(0.32, 0, 0.67, 0)',
              willChange: 'transform',
            }}
            className="relative z-10 w-full max-w-lg bg-white dark:bg-zinc-900 rounded-t-[32px] border-t border-slate-200/90 dark:border-zinc-800 shadow-2xl flex flex-col max-h-[85vh] sm:max-h-[80vh] overflow-hidden p-5 sm:p-6 pb-7 sm:pb-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-country-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Tactile Drag Handle Bar */}
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                countryDragStartY.current = e.clientY;
                setIsDraggingCountry(true);
              }}
              onTouchStart={(e) => {
                if (e.touches && e.touches[0]) {
                  countryDragStartY.current = e.touches[0].clientY;
                  setIsDraggingCountry(true);
                }
              }}
              className="flex justify-center -mt-2 pt-1 pb-3 cursor-grab active:cursor-grabbing touch-none select-none"
              title="Drag down to close"
            >
              <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-zinc-700 transition-all hover:bg-slate-400 dark:hover:bg-zinc-600" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-2xs">
                  <Globe className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 id="billing-country-sheet-title" className="text-sm font-bold text-slate-900 dark:text-white">
                    Select Billing Country
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Choose any country to convert prices and load regional payment methods.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCountrySheet}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative pt-3 pb-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Search country name, ISO code, or currency..."
                className="w-full pl-9 pr-12 py-2.5 bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 transition-all"
                autoFocus
              />
              {countrySearch && (
                <button
                  type="button"
                  onClick={() => setCountrySearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 font-medium"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Quick Pick Popular Regions */}
            {!countrySearch && (
              <div className="space-y-1.5 py-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Popular Regions
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500">Quick selection</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { code: 'IN', label: 'India' },
                    { code: 'NP', label: 'Nepal' },
                    { code: 'US', label: 'United States' },
                    { code: 'GB', label: 'United Kingdom' },
                    { code: 'AE', label: 'UAE' },
                    { code: 'CA', label: 'Canada' },
                    { code: 'AU', label: 'Australia' },
                    { code: 'DE', label: 'Germany' },
                    { code: 'SG', label: 'Singapore' },
                  ].map((pop) => {
                    const c = locationService.getCountryByCode(pop.code);
                    if (!c) return null;
                    const curr = currencyService.getCurrencyForCountry(c.code);
                    const isSelected = activeCountryCode === c.code;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => handleSelectCountry(c)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs ring-2 ring-blue-500/20'
                            : 'bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-slate-300 dark:hover:border-zinc-600 hover:bg-slate-100 dark:hover:bg-zinc-700/60'
                        }`}
                      >
                        <span>{c.flag}</span>
                        <span>{c.name}</span>
                        <span className={`text-[10px] font-mono ${isSelected ? 'text-blue-100 font-bold' : 'text-slate-400 dark:text-zinc-500'}`}>
                          ({curr})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scrollable List of All Countries */}
            <div className="overflow-y-auto flex-1 space-y-1 pr-1 divide-y divide-slate-100 dark:divide-zinc-800/60 min-h-[160px] max-h-[300px] sm:max-h-[340px] mt-1 overscroll-contain">
              {filteredCountries.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No countries found matching "{countrySearch}"
                </div>
              ) : (
                filteredCountries.map((c) => {
                  const curr = currencyService.getCurrencyForCountry(c.code);
                  const isSelected = activeCountryCode === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleSelectCountry(c)}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 font-bold border border-blue-200/60 dark:border-blue-900/40'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-800/60 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{c.flag}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate text-slate-900 dark:text-zinc-100">{c.name}</div>
                          <div className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                            {c.code} • Dial {c.dialCode}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                        }`}>
                          {curr}
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Purchasing Power Parity (PPP) Banner */}
      {!showDirectUpiModal && (session.metadata?.pppApplied || session.geoPricing || session.metadata?.isPpp) && (
        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-800/60 bg-gradient-to-r from-blue-50/90 to-blue-50/80 dark:from-blue-950/40 dark:to-blue-950/30 p-3.5 flex items-center justify-between text-xs text-blue-950 dark:text-blue-200 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-blue-600/10 dark:bg-blue-400/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <span className="font-bold block">Purchasing Power Parity</span>
              <span className="text-blue-800/90 dark:text-blue-300/80 text-[11px]">
                Regional fair price applied for your country
              </span>
            </div>
          </div>
          <span className="bg-blue-600 dark:bg-blue-500 text-white font-bold px-2 py-0.5 rounded-full text-[10px] tracking-wide">
            PPP ACTIVE
          </span>
        </div>
      )}

      {/* Wallet Balance Status for Top-Up */}
      {!showDirectUpiModal && isTopUpSession && (
        <div className="bg-slate-50 dark:bg-zinc-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-zinc-700/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                Current Available Balance:
              </span>
              <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-zinc-100 font-mono">
                {currencyService.format(userBalance, activeCurrency)} {activeCurrency}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
              Universal 180 Pay Ledger
            </span>
          </div>
        </div>
      )}

      {!showDirectUpiModal && (
        <>
          {/* Select Amount & Custom Amount Selector */}
          {isCustomAmountAllowed && (
        <div className="bg-white dark:bg-zinc-900/70 rounded-2xl p-4 border border-slate-200/80 dark:border-zinc-800/80 shadow-2xs space-y-3.5">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block mb-2">
              Select Amount ({activeCurrency})
            </label>
            <div className="grid grid-cols-4 gap-2">
              {quickPresets.map((amt) => {
                const isSelected =
                  (!customAmountInput && selectedPresetAmount === amt) ||
                  (!customAmountInput && selectedPresetAmount === null && activeOriginalAmount === amt);
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setSelectedPresetAmount(amt);
                      setCustomAmountInput('');
                      prewarmedOrderRef.current = null;
                      prewarmingPromiseRef.current = null;
                    }}
                    className={`py-2 px-1 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700 hover:border-blue-400'
                    }`}
                  >
                    +{currencyService.format(amt, activeCurrency)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block mb-1.5">
              Or Enter Custom Amount
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 dark:text-zinc-500 text-xs font-mono">
                {currencyService.getCurrencyMeta(activeCurrency).symbol || '₹'}
              </span>
              <input
                type="number"
                min="10"
                step="any"
                value={customAmountInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomAmountInput(val);
                  setSelectedPresetAmount(null);
                  prewarmedOrderRef.current = null;
                  prewarmingPromiseRef.current = null;
                }}
                placeholder="e.g. 1500"
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl text-xs font-bold text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-all font-mono"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-xs">
            <div>
              <span className="font-bold text-slate-800 dark:text-zinc-200 block">
                {isTopUpSession ? 'Total to Recharge' : 'Total to Pay'}
              </span>
              <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-medium">
                Zero platform processing fees
              </span>
            </div>
            <div className="text-right">
              <span className="text-base sm:text-lg font-extrabold text-blue-600 dark:text-blue-400 font-mono">
                {currencyService.format(activeFinalAmount, activeCurrency)} {activeCurrency}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Coupon / Promo Code Box */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-3.5 space-y-2 shadow-2xs">
        {session.couponCode ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
              <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Promo code: <strong className="font-mono text-emerald-950 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded">{session.couponCode}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
                -{currencyService.format(activeDiscountAmount, activeCurrency)}
              </span>
              <button
                type="button"
                onClick={handleRemoveCoupon}
                className="text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                title="Remove coupon"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div>
            {!showCouponInput ? (
              <button
                type="button"
                onClick={() => setShowCouponInput(true)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Have a coupon or promo code?</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 animate-in fade-in duration-150">
                <div className="relative flex-1">
                  <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="ENTER PROMO CODE"
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl text-xs font-mono text-slate-900 dark:text-zinc-100 uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyCoupon();
                      }
                    }}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={applyingCoupon || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-3 shrink-0 cursor-pointer"
                >
                  {applyingCoupon ? 'Applying...' : 'Apply'}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCouponInput(false);
                    setCouponInput('');
                  }}
                  className="text-slate-400 dark:text-zinc-500 hover:text-slate-600 dark:hover:text-zinc-300 text-xs px-1 cursor-pointer shrink-0"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Payment Options: Wallet (Only if Authenticated) */}
      {!isTopUpSession && isAuthenticatedWithWallet && (
        <div className="rounded-2xl p-4 border border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/60 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 font-medium">
              <Wallet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              180 Wallet Balance:
            </span>
            <span className="font-bold text-slate-900 dark:text-zinc-100">
              {currencyService.format(userBalance, activeCurrency)}
            </span>
          </div>

          {hasEnoughBalance ? (
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-zinc-800 text-slate-600 dark:text-zinc-400">
              <span>Balance after payment:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {currencyService.format(userBalance - activeFinalAmount, activeCurrency)}
              </span>
            </div>
          ) : (
            <div className="text-[11px] text-slate-600 dark:text-zinc-400 bg-slate-50 dark:bg-zinc-800/50 p-2.5 rounded-xl border border-slate-200/70 dark:border-zinc-700/60 flex items-center justify-between">
              <span>{isIndia ? 'Pay remaining with UPI / Cards:' : 'Pay remaining with Card:'}</span>
              <span className="font-bold text-slate-900 dark:text-zinc-200">
                {currencyService.format(Math.max(0, activeFinalAmount - userBalance), activeCurrency)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2.5 pt-1">
        {activeFinalAmount <= 0 && !(isAutoPaySubscription && !session?.couponCode && (subscriptionTrialDays > 0 || rawRecurringAmount > 0)) ? (
          <Button
            onClick={handleDirectPayment}
            disabled={topupLoading || paying}
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {topupLoading
                ? 'Activating Free Subscription...'
                : session.mode === 'subscription' || session.metadata?.isSubscription || sessionId?.startsWith('sess_dev_')
                ? 'Claim Free Subscription (100% Off)'
                : 'Complete Free Order'}
            </span>
          </Button>
        ) : isTopUpSession ? (
          <>
            <Button
              onClick={handleDirectPayment}
              disabled={topupLoading || paying || activeFinalAmount <= 0}
              className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-sm shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {topupLoading
                  ? 'Opening Payment Gateway...'
                  : `Pay ${currencyService.format(activeFinalAmount, activeCurrency)}`}
              </span>
            </Button>
            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
              <span className="flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                End-to-End Encrypted
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Razorpay Verified (UPI / Cards / Netbanking)
              </span>
            </div>
          </>
        ) : canPayWithWallet ? (
          <>
            <Button
              onClick={handlePay}
              disabled={paying || topupLoading}
              className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-sm shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              <Lock className="w-4 h-4" />
              <span>
                {paying
                  ? 'Processing Payment...'
                  : session.mode === 'subscription' || session.metadata?.isSubscription
                  ? `Authorize Subscription (${currencyService.format(activeFinalAmount, activeCurrency)})`
                  : `Pay ${currencyService.format(activeFinalAmount, activeCurrency)} with 180 Wallet`}
              </span>
            </Button>

            <button
              type="button"
              onClick={() => handleDirectPayment(isDirectUpiAvailable && !isGatewayAvailable ? 'UPI' : undefined)}
              disabled={paying || topupLoading}
              className="w-full py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800/60 text-slate-700 dark:text-zinc-300 font-semibold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
            >
              <CreditCard className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
              <span>
                {topupLoading
                  ? 'Opening Gateway...'
                  : isDirectUpiAvailable && !isGatewayAvailable
                  ? `Or Pay ${currencyService.format(activeFinalAmount, activeCurrency)} via UPI`
                  : isDirectUpiAvailable
                  ? `Or Pay ${currencyService.format(activeFinalAmount, activeCurrency)} via Direct UPI / Cards`
                  : `Or Pay ${currencyService.format(chargeAmount, chargeCurrency)} via External Payment`}
              </span>
            </button>
          </>
        ) : (
          <div className="space-y-3">
            {/* Direct Native UPI Rail (Omitted for AutoPay e-Mandate subscriptions) */}
            {isDirectUpiAvailable && !(isAutoPaySubscription && isGatewayAvailable) && (
              <div className="space-y-2">
                <Button
                  type="button"
                  onClick={() => handleDirectPayment('UPI')}
                  disabled={topupLoading || paying}
                  className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-sm shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <QrCode className="w-4 h-4" />
                  <span>
                    {topupLoading
                      ? 'Opening UPI...'
                      : `Pay ${currencyService.format(activeFinalAmount, activeCurrency)} via UPI`}
                  </span>
                </Button>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400 text-center px-1">
                  QR कोड से पेमेंट करें और पेमेंट कन्फर्मेशन के लिए वापस आकर UTR नंबर दर्ज करें।
                </p>
              </div>
            )}

            {/* Divider when both rails are enabled */}
            {isDirectUpiAvailable && isGatewayAvailable && !(isAutoPaySubscription && isGatewayAvailable) && (
              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-zinc-800" />
                </div>
                <div className="relative flex justify-center text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500 bg-white dark:bg-zinc-900 px-2.5">
                  Or pay with Cards / Netbanking
                </div>
              </div>
            )}

            {/* 180 Pay Gateway Rail */}
            {isGatewayAvailable && (
              <button
                type="button"
                onClick={() => handleDirectPayment('GATEWAY')}
                disabled={topupLoading || paying}
                className={`w-full min-h-[46px] rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] disabled:opacity-60 ${
                  isDirectUpiAvailable
                    ? 'border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20'
                }`}
              >
                {topupLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4" />
                )}
                <span>
                  {topupLoading
                    ? 'Processing...'
                    : activeGatewayBrand === 'STRIPE'
                    ? `Pay ${currencyService.format(chargeAmount, chargeCurrency)} via Stripe (Cards)`
                    : isAutoPaySubscription && subscriptionTrialDays > 0
                    ? `Authorize AutoPay (${currencyService.format(activeFinalAmount, activeCurrency)} today, then ${currencyService.format(displayRecurringAmount, activeCurrency)}/${billingCycleLabel})`
                    : isAutoPaySubscription
                    ? `Subscribe via AutoPay (${currencyService.format(activeFinalAmount, activeCurrency)}/${billingCycleLabel})`
                    : `Pay ${currencyService.format(activeFinalAmount, activeCurrency)} via 180 Pay`}
                </span>
              </button>
            )}

            {/* If neither was marked explicit, fallback safely to standard gateway pay */}
            {!showDirectUpiModal && !isDirectUpiAvailable && !isGatewayAvailable && (
              <Button
                onClick={() => handleDirectPayment('GATEWAY')}
                disabled={topupLoading || paying}
                className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-sm shadow-md shadow-blue-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {topupLoading
                    ? 'Opening Payment Gateway...'
                    : `Pay ${currencyService.format(activeFinalAmount, activeCurrency)}`}
                </span>
              </Button>
            )}
          </div>
        )}

      </div>
        </>
      )}

      {/* Inline Direct Native UPI View (part of the same bottom sheet: App Logo/Name/Amount + 15m Timer -> UTR -> QR) */}
      {showDirectUpiModal && directUpiData && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* 1. Top Row: Back + App Logo + App Name + Amount + 15-min Timer */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowDirectUpiModal(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label="Back to checkout options"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 flex items-center justify-center font-bold text-xs text-primary overflow-hidden shrink-0">
                {session.app?.logoUrl && !logoFailed ? (
                  <img
                    src={session.app.logoUrl}
                    alt={vendorDisplayName}
                    className="w-full h-full object-cover"
                    onError={() => setLogoFailed(true)}
                  />
                ) : (
                  <span>{session.app?.name ? session.app.name.slice(0, 2).toUpperCase() : '180'}</span>
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {vendorDisplayName}
                </h3>
                <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                  Paying ₹{directUpiData.amount}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end shrink-0">
              <span className="text-base font-extrabold font-mono text-slate-900 dark:text-white leading-tight">
                ₹{directUpiData.amount}
              </span>
              <span
                className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded mt-0.5 ${
                  paymentTimerSeconds <= 120
                    ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                    : 'bg-primary-subtle text-primary'
                }`}
              >
                {paymentTimerSeconds > 0 ? `Expires ${formattedPaymentTimer}` : 'Session Expired'}
              </span>
            </div>
          </div>

          {paymentTimerSeconds <= 0 ? (
            <div className="p-5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 text-center space-y-3">
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                This 15-minute payment session window has expired.
              </p>
              <Button
                type="button"
                onClick={() => {
                  setPaymentTimerSeconds(15 * 60);
                  setShowDirectUpiModal(false);
                }}
                className="min-h-[40px] px-5 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold"
              >
                Start New Session
              </Button>
            </div>
          ) : (
            <>
              {/* 2. Above QR Code: 12-Digit UTR Verification */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-200">
                  Enter 12-Digit UTR to Verify Payment
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="12-digit UTR (e.g. 633242074393)"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmCompletedPayment()}
                    disabled={utrInput.trim().length === 0 || isVerifyingPayment}
                    className={`min-h-[40px] px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shrink-0 ${
                      utrInput.trim().length > 0 && !isVerifyingPayment
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer active:scale-[0.99]'
                        : 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-not-allowed'
                    }`}
                  >
                    {isVerifyingPayment ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verify UTR</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* 3. Below UTR: Clean QR Code (plus Mobile UPI App button if on mobile) */}
              {isMobileDevice && directUpiData.genericUri && (
                <Button
                  type="button"
                  onClick={() => handleLaunchDirectUpiApp(directUpiData.genericUri)}
                  className="w-full min-h-[42px] rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Open Installed UPI Apps</span>
                </Button>
              )}

              {/* Hindi Payment Instructions */}
              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/40 text-left space-y-1">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  UPI से पेमेंट कैसे करें:
                </p>
                <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                  1. नीचे दिए गए बटन से QR कोड का स्क्रीनशॉट सेव करें या किसी भी UPI ऐप से स्कैन करके ₹{directUpiData.amount} का पेमेंट करें।
                  <br />
                  2. पेमेंट होने के बाद वापस आकर ऊपर 12-अंकों का UTR नंबर डालें और Verify UTR दबाएं — आपको तुरंत पेमेंट कन्फर्मेशन मिल जाएगा।
                </p>
              </div>

              {(nativeUpiQrUrl || directUpiQrUrl) && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 flex flex-col items-center text-center space-y-3">
                  <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={nativeUpiQrUrl || directUpiQrUrl} alt="UPI payment QR code" className="w-52 h-52 object-contain" />
                  </div>
                  <Button
                    type="button"
                    onClick={handleSaveQrScreenshot}
                    className="w-full max-w-xs min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>QR स्क्रीनशॉट सेव करें (Save QR)</span>
                  </Button>
                  <div className="flex items-center gap-2 w-full max-w-xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator.clipboard) {
                          navigator.clipboard.writeText(directUpiData.upiId);
                          setCopiedUpiId(true);
                          toast.success('UPI ID copied');
                          setTimeout(() => setCopiedUpiId(false), 2000);
                        }
                      }}
                      className="flex-1 py-2 px-3 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-[11px] font-mono font-semibold text-slate-800 dark:text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer hover:border-primary-border transition-colors"
                    >
                      {copiedUpiId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-primary" />}
                      <span className="truncate">{directUpiData.upiId}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-primary font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Listening for automatic bank verification...</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
export default CheckoutClient;

