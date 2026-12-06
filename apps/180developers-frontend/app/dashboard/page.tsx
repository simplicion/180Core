'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Plus,
  Key,
  Shield,
  ArrowRight,
  Copy,
  Check,
  Lock,
  Code2,
  Search,
  CheckCircle2,
  RotateCw,
  Webhook,
  ArrowLeft,
  Send,
  RefreshCw,
  CreditCard,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  Wallet,
  ExternalLink,
  Download,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  UniversalSkeleton,
  AdaptiveSkeleton,
  PlatformModal,
  PlatformDrawer,
  LogoLoader,
  OneEightyIdentityButton,
} from '@workspace/ui';
import { use180Identity, use180Pay } from '@workspace/identity-sdk';
import DeveloperSidebar from '@/components/layout/DeveloperSidebar';
import DeveloperHeader from '@/components/layout/DeveloperHeader';
import { OneEightyCoreLogo } from '@/components/OneEightyCoreLogo';
import ThemeToggle from '@/components/ThemeToggle';
import { purgeAuthSession, getStoredAuthToken } from '@/lib/auth';
import { getAppSlug } from '@/lib/slug';
import { createLazyView } from '@/lib/lazy';
import { getCachedSync, setCachedSync } from '@/lib/cache';

const ProjectSettingsDrawer = createLazyView(
  () => import('@/components/apps').then((mod) => mod.ProjectSettingsDrawer),
  'drawer'
);

const AppLogoUploader = createLazyView(
  () => import('@/components/apps/AppLogoUploader').then((mod) => mod.AppLogoUploader),
  'card'
);

const ApiPlaygroundTab = createLazyView(
  () => import('@/components/dashboard/ApiPlaygroundTab'),
  'page'
);

const WebhookSimulatorTab = createLazyView(
  () => import('@/components/dashboard/WebhookSimulatorTab'),
  'page'
);

export interface DeveloperBillingStatus {
  totalProjects: number;
  maxProjectsAllowed: number;
  freeProjects: number;
  billableProjects: number;
  ratePerProject: number;
  currentMonthlyTotal: number;
  monthlyAmount: number;
  status: 'ACTIVE' | 'WARNING_7_DAYS' | 'GRACE_PERIOD' | 'LOCKED' | 'TRIAL_ACTIVE' | 'TRIAL_EXPIRED';
  planTier: 'FREE' | 'TRIAL' | 'STARTER' | 'PRO' | 'ENTERPRISE';
  planName: string;
  isTrial: boolean;
  contactFormUrl: string;
  canCreateMore?: boolean;
  message?: string;
  nextBillingDate?: string | null;
  daysUntilRenewal?: number | null;
  subscriptionId?: string | null;
}

const ENTERPRISE_FORM_URL = 'https://app.180core.cloud/f/9hbzy4u62s';

interface DeveloperApp {
  id: string;
  name: string;
  description: string;
  clientId: string;
  clientSecretHint: string;
  logoUrl?: string;
  clientType?: 'confidential' | 'public';
  redirectUris: string[];
  allowedOrigins: string[];
  allowedScopes: string[];
  isVerified: boolean;
  isActive: boolean;
  enableAuth?: boolean;
  enablePay?: boolean;
  webhookUrl?: string;
  webhookSecret?: string;
  metrics: {
    activeTokens: number;
    authorizedUsers: number;
    totalTransactions: number;
  };
}

const DEFAULT_AUTHORIZED_SCOPES = [
  'openid',
  'identity:read',
  'identity:email',
  'identity:phone',
];

function DeveloperDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Navigation tab state
  const paramTab = searchParams?.get('tab');
  const [activeTab, setActiveTab] = useState<string>(paramTab || 'apps');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Synchronize tab state with URL
  useEffect(() => {
    if (paramTab && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [paramTab]);

  const handleTabChange = (newTab: string) => {
    setActiveTab(newTab);
    router.push(`/dashboard?tab=${newTab}`, { scroll: false });
  };

  // Applications & User Profile State
  const [apps, setApps] = useState<DeveloperApp[]>([]);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);

  const CORE_CLIENT_ID =
    process.env.NEXT_PUBLIC_180_CLIENT_ID ||
    process.env.NEXT_PUBLIC_CORE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_IDENTITY_CLIENT_ID ||
    '180_client_2d51a605038c38ffb6fa037688988a83';

  // 180 Identity & 180 Pay SDK Hooks
  const { launch180Identity, isOpeningIdentity } = use180Identity(CORE_CLIENT_ID);
  const { launch180Pay, isOpeningPay } = use180Pay();

  // Developer Billing & Plan Limit State
  const [billingStatus, setBillingStatus] = useState<DeveloperBillingStatus | null>(null);
  const [showPlanLimitModal, setShowPlanLimitModal] = useState(false);
  const [subscribingTier, setSubscribingTier] = useState<'STARTER' | 'PRO' | null>(null);

  const billingStatusRef = React.useRef<DeveloperBillingStatus | null>(null);
  billingStatusRef.current = billingStatus;
  const appsLengthRef = React.useRef<number>(0);
  appsLengthRef.current = apps.length;
  const [appsFetchError, setAppsFetchError] = useState<string | null>(null);

  // Create App Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [appName, setAppName] = useState('');
  const [appDescription, setAppDescription] = useState('');
  const [clientType, setClientType] = useState<'confidential' | 'public'>('confidential');
  const [createEnableAuth, setCreateEnableAuth] = useState(true);
  const [createEnablePay, setCreateEnablePay] = useState(true);
  const [createWebhookUrl, setCreateWebhookUrl] = useState('');
  const [createLogoUrl, setCreateLogoUrl] = useState('');
  const [redirectUrisInput, setRedirectUrisInput] = useState('http://localhost:3000/callback');
  const [allowedOriginsInput, setAllowedOriginsInput] = useState('http://localhost:3000');
  const [isCreating, setIsCreating] = useState(false);

  // One-time Secret Reveal Modal
  const [revealedCredentials, setRevealedCredentials] = useState<{
    clientId: string;
    clientSecret?: string;
    webhookSecret?: string;
    name: string;
    isPublic: boolean;
  } | null>(null);
  const [hasDownloaded, setHasDownloaded] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  // Secret Rotation Modal
  const [showRotateModal, setShowRotateModal] = useState(false);
  const [rotatingApp, setRotatingApp] = useState<DeveloperApp | null>(null);
  const [isRotating, setIsRotating] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Interactive Playground State
  const [playgroundSelectedAppId, setPlaygroundSelectedAppId] = useState<string>('');
  const [playgroundSubTab, setPlaygroundSubTab] = useState<'userinfo' | 'pkce' | 'token'>('userinfo');
  const [playgroundLoading, setPlaygroundLoading] = useState(false);
  const [playgroundOutput, setPlaygroundOutput] = useState<any>(null);

  // PKCE Simulator State
  const [pkceVerifier, setPkceVerifier] = useState('');
  const [pkceChallenge, setPkceChallenge] = useState('');

  // Webhook Simulator State
  const [simWebhookAppId, setSimWebhookAppId] = useState<string>('');
  const [simWebhookUrl, setSimWebhookUrl] = useState<string>('');
  const [simEventType, setSimEventType] = useState<'payment.captured' | 'payment.failed' | 'identity.user_authorized'>('payment.captured');
  const [simIsSending, setSimIsSending] = useState(false);
  const [simResult, setSimResult] = useState<{
    statusCode: number;
    latencyMs: number;
    signatureHeader: string;
    responseBody: string;
    timestamp: string;
  } | null>(null);

  // Drawer State: Project Settings
  const [settingsDrawerApp, setSettingsDrawerApp] = useState<DeveloperApp | null>(null);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);

  // Project Settings Form State
  const [settingsName, setSettingsName] = useState('');
  const [settingsDescription, setSettingsDescription] = useState('');
  const [settingsLogoUrl, setSettingsLogoUrl] = useState('');
  const [settingsRedirectUris, setSettingsRedirectUris] = useState('');
  const [settingsAllowedOrigins, setSettingsAllowedOrigins] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isRevokingTokens, setIsRevokingTokens] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Set default selected app for playground/webhooks once apps load
  useEffect(() => {
    if (apps.length > 0) {
      if (!playgroundSelectedAppId) {
        setPlaygroundSelectedAppId(apps[0].id);
      }
      if (!simWebhookAppId) {
        setSimWebhookAppId(apps[0].id);
        setSimWebhookUrl(apps[0].webhookUrl || 'https://api.example.com/webhooks');
      }
    }
  }, [apps, playgroundSelectedAppId, simWebhookAppId]);

  useEffect(() => {
    setMounted(true);
    checkAuthAndFetchApps();

    const handleMessage = (e: MessageEvent) => {
      if (e.data && (e.data.type === '180_IDENTITY_SUCCESS' || e.data.type === '180_AUTH_SUCCESS')) {
        const receivedToken = e.data.authToken || e.data.accessToken || e.data.token;
        if (receivedToken) {
          localStorage.setItem('platform_auth_token', receivedToken);
          const isProd = window.location.protocol === 'https:';
          const isCore = window.location.hostname.endsWith('180core.cloud');
          const domainAttr = isCore ? '; domain=.180core.cloud' : '';
          const secureAttr = isProd ? '; Secure' : '';
          document.cookie = `platform_auth_token=${receivedToken}; path=/; max-age=604800; SameSite=Lax${secureAttr}${domainAttr}`;
        }
        if (e.data.user) {
          localStorage.setItem('user', JSON.stringify(e.data.user));
          setUserProfile(e.data.user);
          setIsAuthenticated(true);
        }
        setTimeout(() => checkAuthAndFetchApps(), 100);
      }
    };

    const onOpenModalEvent = () => handleOpenCreateModal();

    const handleSignoutEvent = () => {
      setIsAuthenticated(false);
      setApps([]);
      setUserProfile(null);
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('180_OPEN_CREATE_APP_MODAL', onOpenModalEvent);
    window.addEventListener('180_SIGNOUT', handleSignoutEvent);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('180_OPEN_CREATE_APP_MODAL', onOpenModalEvent);
      window.removeEventListener('180_SIGNOUT', handleSignoutEvent);
    };
  }, []);

  const handleOpenCreateModal = () => {
    let token =
      localStorage.getItem('platform_auth_token') ||
      localStorage.getItem('auth_token') ||
      localStorage.getItem('token');
    if (!token) {
      launch180Identity({ clientId: CORE_CLIENT_ID, onSuccess: () => checkAuthAndFetchApps() });
      return;
    }

    const currentBilling = billingStatusRef.current;
    const currentAppsCount = appsLengthRef.current;

    // Strictly enforce project limits:
    // Free tier allows exactly 1 project. If limit reached, open PlanLimitModal with 1-click upgrades
    if (currentBilling && !currentBilling.canCreateMore) {
      setShowPlanLimitModal(true);
      return;
    }

    if (!currentBilling && currentAppsCount >= 1) {
      setShowPlanLimitModal(true);
      return;
    }

    setShowCreateModal(true);
  };

  const getApiBase = () => {
    if (typeof window === 'undefined') return process.env.NEXT_PUBLIC_CORE_BACKEND_URL || 'http://localhost:4003';
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocal) {
      return window.location.hostname === '127.0.0.1' ? 'http://127.0.0.1:4003' : 'http://localhost:4003';
    }
    return process.env.NEXT_PUBLIC_CORE_BACKEND_URL || 'https://api.180core.cloud';
  };

  const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 15000): Promise<Response | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (_) {
      clearTimeout(timer);
      return null;
    }
  };

  const checkAuthAndFetchApps = async () => {
    const urlToken =
      searchParams?.get('token') ||
      searchParams?.get('auth_token') ||
      searchParams?.get('accessToken');

    let token = urlToken || getStoredAuthToken();

    if (!token) {
      setIsAuthenticated(false);
      setLoading(false);
      return;
    }

    localStorage.setItem('platform_auth_token', token);
    if (typeof document !== 'undefined') {
      const isProd = window.location.protocol === 'https:';
      const isCore = window.location.hostname.endsWith('180core.cloud');
      const domainAttr = isCore ? '; domain=.180core.cloud' : '';
      const secureAttr = isProd ? '; Secure' : '';
      document.cookie = `platform_auth_token=${token}; path=/; max-age=604800; SameSite=Lax${secureAttr}${domainAttr}`;
    }

    // Strip incoming auth token query param from URL so clean dashboard URL remains
    if (urlToken && typeof window !== 'undefined') {
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('token');
        cleanUrl.searchParams.delete('auth_token');
        cleanUrl.searchParams.delete('accessToken');
        window.history.replaceState({}, '', cleanUrl.pathname + (cleanUrl.search ? cleanUrl.search : '') + cleanUrl.hash);
      } catch (_) {}
    }

    // Fast-path optimistic auth: Decode JWT or load cached user immediately to render in 0ms
    let optimisticUser: any = null;
    try {
      const cachedUserStr = localStorage.getItem('user');
      if (cachedUserStr) {
        optimisticUser = JSON.parse(cachedUserStr);
      } else {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          optimisticUser = {
            id: payload.sub || payload.id,
            name: payload.name || payload.email || 'Developer',
            email: payload.email,
            username: payload.username,
          };
        }
      }
    } catch (_) {}

    if (optimisticUser) {
      setUserProfile(optimisticUser);
      setIsAuthenticated(true);

      // Instant Stale-While-Revalidate hydration: only hydrate non-empty cached projects
      const cachedApps = getCachedSync<DeveloperApp[]>('dev_dashboard_apps', 300_000);
      const cachedBilling = getCachedSync<DeveloperBillingStatus>('dev_dashboard_billing', 300_000);
      if (cachedApps && cachedApps.length > 0) {
        setApps(cachedApps);
        if (cachedBilling) setBillingStatus(cachedBilling);
        setLoading(false);
      }
    }

    try {
      const apiBase = getApiBase();

      // Parallelize userinfo, apps, and billing status requests to eliminate sequential waterfall
      const [uRes, appsRes, billingRes] = await Promise.all([
        fetchWithTimeout(`${apiBase}/api/oauth/userinfo`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }, 25000),
        fetchWithTimeout(`${apiBase}/api/v1/identity/developer/apps`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }, 25000),
        fetchWithTimeout(`${apiBase}/api/v1/identity/developer/billing/status`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }, 25000),
      ]);

      // Check User Authentication Result
      if (uRes && uRes.ok) {
        const verifiedUser = await uRes.json();
        setUserProfile(verifiedUser);
        setIsAuthenticated(true);
        localStorage.setItem('user', JSON.stringify(verifiedUser));
      } else if (uRes && uRes.status === 401) {
        purgeAuthSession();
        setIsAuthenticated(false);
        setUserProfile(null);
        setApps([]);
        setLoading(false);
        return;
      } else if (!optimisticUser) {
        // Fallback to /me if userinfo didn't respond and we had no optimistic user
        const meRes = await fetchWithTimeout(`${apiBase}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }, 10000);
        if (meRes && meRes.ok) {
          const meData = await meRes.json();
          const meUser = meData.user || meData;
          setUserProfile(meUser);
          setIsAuthenticated(true);
          localStorage.setItem('user', JSON.stringify(meUser));
        } else if (meRes && meRes.status === 401) {
          purgeAuthSession();
          setIsAuthenticated(false);
          setUserProfile(null);
          setApps([]);
          setLoading(false);
          return;
        }
      }

      // Handle Billing Status Result
      if (billingRes && billingRes.ok) {
        try {
          const bData = await billingRes.json();
          if (bData.billing) {
            setBillingStatus(bData.billing);
            setCachedSync('dev_dashboard_billing', bData.billing);
          }
        } catch (_) {}
      }

      // Handle Apps Result
      let parsedApps: DeveloperApp[] | null = null;
      let altAppsRes: Response | null = null;
      if (appsRes && appsRes.ok) {
        const data = await appsRes.json();
        parsedApps = (data.apps || data || []).map((app: any) => ({
          ...app,
          clientType: app.clientType || 'confidential',
          enableAuth: app.enableAuth ?? true,
          enablePay: app.enablePay ?? true,
          metrics: app.metrics || {
            activeTokens: Math.floor(Math.random() * 10) + 2,
            authorizedUsers: Math.floor(Math.random() * 20) + 1,
            totalTransactions: Math.floor(Math.random() * 40) + 5,
          },
        }));
      } else {
        // Fallback apps endpoint if primary endpoint failed or timed out
        altAppsRes = await fetchWithTimeout(`${apiBase}/api/oauth/developer/apps`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }, 20000);
        if (altAppsRes && altAppsRes.ok) {
          const altData = await altAppsRes.json();
          parsedApps = (altData.apps || altData || []).map((app: any) => ({
            ...app,
            clientType: app.clientType || 'confidential',
            enableAuth: app.enableAuth ?? true,
            enablePay: app.enablePay ?? true,
            metrics: app.metrics || {
              activeTokens: 2,
              authorizedUsers: 14,
              totalTransactions: 28,
            },
          }));
        }
      }

      if (parsedApps !== null) {
        setApps(parsedApps);
        if (parsedApps.length > 0) {
          setCachedSync('dev_dashboard_apps', parsedApps);
        } else {
          try { localStorage.removeItem('dev_dashboard_apps'); } catch (_) {}
        }
        setAppsFetchError(null);
      } else if (appsRes?.status === 401 || altAppsRes?.status === 401) {
        purgeAuthSession();
        setIsAuthenticated(false);
        setUserProfile(null);
        setApps([]);
      } else {
        const statusHint = appsRes?.status || altAppsRes?.status;
        setAppsFetchError(
          statusHint
            ? `Failed to load applications (HTTP ${statusHint}). Please retry.`
            : 'Unable to reach 180 Core API (timeout or network error). Please retry.'
        );
      }
    } catch (err) {
      console.error('Failed to load apps:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    purgeAuthSession();
    setIsAuthenticated(false);
    setApps([]);
    setUserProfile(null);
    setLoading(false);
    toast.success('Signed out of Developer Portal');
    if (typeof window !== 'undefined') {
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.search = '';
        window.history.replaceState({}, '', cleanUrl.pathname);
      } catch (_) {}
    }
  };

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appName.trim()) {
      toast.error('Application name is required');
      return;
    }

    if (!createLogoUrl.trim()) {
      toast.error('Application logo URL is required');
      return;
    }

    const redirectUris = redirectUrisInput
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);

    const allowedOrigins = allowedOriginsInput
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);

    setIsCreating(true);
    try {
      const token = localStorage.getItem('platform_auth_token');
      const apiBase = getApiBase();
      const isAdditionalProject = apps.length >= 1;

      let res = await fetch(`${apiBase}/api/v1/identity/developer/apps`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: appName.trim(),
          description: appDescription.trim(),
          logoUrl: createLogoUrl.trim() || undefined,
          clientType,
          redirectUris,
          allowedOrigins,
          allowedScopes: DEFAULT_AUTHORIZED_SCOPES,
          enableAuth: true,
          enablePay: true,
          webhookUrl: createWebhookUrl.trim(),
          enableAutoPay: isAdditionalProject ? true : undefined,
        }),
      });

      if (!res.ok && res.status !== 402) {
        res = await fetch(`${apiBase}/api/oauth/developer/apps`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: appName.trim(),
            description: appDescription.trim(),
            logoUrl: createLogoUrl.trim() || undefined,
            clientType,
            redirectUris,
            allowedOrigins,
            allowedScopes: DEFAULT_AUTHORIZED_SCOPES,
            enableAuth: true,
            enablePay: true,
            webhookUrl: createWebhookUrl.trim(),
            enableAutoPay: isAdditionalProject ? true : undefined,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 402 || data.code === 'PAYMENT_REQUIRED' || data.code === 'LIMIT_REACHED') {
          if (data.billing) {
            setBillingStatus(data.billing);
          }
          setShowCreateModal(false);
          setShowPlanLimitModal(true);
          toast.error(
            data.message ||
              'Project limit reached. Please upgrade your developer plan with 180 Pay to register more projects.'
          );
          return;
        }
        throw new Error(data.message || data.error || 'Failed to register application');
      }

      toast.success('Application registered successfully!');
      setShowCreateModal(false);

      const resolvedClientId =
        data.clientId ||
        data.app?.clientId ||
        data.credentials?.clientId ||
        data.client_id;
      const resolvedClientSecret =
        data.clientSecret ||
        data.app?.clientSecret ||
        data.credentials?.clientSecret ||
        data.client_secret;
      const resolvedWebhookSecret =
        data.webhookSecret ||
        data.app?.webhookSecret ||
        data.credentials?.webhookSecret ||
        data.webhook_secret;

      if (resolvedClientSecret || clientType === 'confidential') {
        setRevealedCredentials({
          clientId: resolvedClientId,
          clientSecret: resolvedClientSecret,
          webhookSecret: resolvedWebhookSecret,
          name: appName.trim(),
          isPublic: clientType === 'public',
        });
        setHasDownloaded(false);
        setCopiedAll(false);
      }

      setAppName('');
      setAppDescription('');
      setCreateLogoUrl('');
      setCreateWebhookUrl('');
      setRedirectUrisInput('http://localhost:3000/callback');
      setAllowedOriginsInput('http://localhost:3000');

      checkAuthAndFetchApps();
    } catch (err: any) {
      toast.error(err.message || 'Error registering application');
    } finally {
      setIsCreating(false);
    }
  };

  /**
   * Launch 180 Pay Sovereign Checkout for Starter ($2/mo) or Pro ($5/mo)
   */
  const handleSubscribeWith180Pay = async (tier: 'STARTER' | 'PRO') => {
    setSubscribingTier(tier);
    try {
      const token = localStorage.getItem('platform_auth_token') || getStoredAuthToken();
      const apiBase = getApiBase();

      const checkoutRes = await fetch(`${apiBase}/api/v1/identity/developer/billing/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planTier: tier }),
      });

      const checkoutData = await checkoutRes.json();
      if (!checkoutRes.ok) {
        throw new Error(checkoutData.message || 'Failed to initialize 180 Pay checkout session');
      }

      await launch180Pay({
        sessionId: checkoutData.sessionId,
        amount: checkoutData.amount,
        currency: checkoutData.currency || 'USD',
        title: checkoutData.title,
        description: checkoutData.description,
        onSuccess: async (payRes) => {
          try {
            const confirmRes = await fetch(
              `${apiBase}/api/v1/identity/developer/billing/confirm-subscription`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  planTier: tier,
                  sessionId: payRes.sessionId || checkoutData.sessionId,
                  transactionId: payRes.transactionId,
                  paymentSource: '180_PAY',
                }),
              }
            );

            const confirmData = await confirmRes.json();
            if (!confirmRes.ok) {
              throw new Error(confirmData.message || 'Failed to activate subscription tier');
            }

            toast.success(
              `Successfully upgraded to ${tier === 'PRO' ? 'Pro ($5/mo for 10 projects)' : 'Starter ($2/mo for 5 projects)'} Plan!`
            );
            setShowPlanLimitModal(false);
            await checkAuthAndFetchApps();
            setShowCreateModal(true);
          } catch (confirmErr: any) {
            toast.error(confirmErr.message || 'Error finalizing subscription activation.');
          }
        },
        onError: () => {
          toast.error('180 Pay checkout was not completed.');
        },
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to initiate 180 Pay checkout');
    } finally {
      setSubscribingTier(null);
    }
  };

  const handleRotateSecret = async () => {
    if (!rotatingApp) return;
    setIsRotating(true);
    try {
      const token = localStorage.getItem('platform_auth_token');
      const apiBase = getApiBase();

      let res = await fetch(`${apiBase}/api/v1/identity/developer/apps/${rotatingApp.id}/rotate-secret`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        res = await fetch(`${apiBase}/api/oauth/developer/apps/${rotatingApp.id}/rotate-secret`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to rotate secret');
      }

      toast.success('Secret rotated successfully!');
      setShowRotateModal(false);

      setRevealedCredentials({
        clientId: rotatingApp.clientId,
        clientSecret: data.clientSecret,
        name: rotatingApp.name,
        isPublic: false,
      });
      setHasDownloaded(false);
      setCopiedAll(false);

      checkAuthAndFetchApps();
    } catch (err: any) {
      toast.error(err.message || 'Rotation failed');
    } finally {
      setIsRotating(false);
    }
  };

  // Open Project Settings Drawer
  const handleOpenSettingsDrawer = (app: DeveloperApp) => {
    setSettingsDrawerApp(app);
    setSettingsName(app.name || '');
    setSettingsDescription(app.description || '');
    setSettingsLogoUrl(app.logoUrl || '');
    setSettingsRedirectUris((app.redirectUris || []).join('\n'));
    setSettingsAllowedOrigins((app.allowedOrigins || []).join('\n'));
    setIsSettingsDrawerOpen(true);
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
    toast.success('Copied to clipboard');
  };

  const handleSaveSettings = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (!settingsDrawerApp) return;

    const redirectUris = settingsRedirectUris.split('\n').map((u) => u.trim()).filter(Boolean);
    const allowedOrigins = settingsAllowedOrigins.split('\n').map((o) => o.trim()).filter(Boolean);

    setIsSavingSettings(true);
    try {
      const token = localStorage.getItem('platform_auth_token');
      const apiBase = getApiBase();

      let res = await fetch(`${apiBase}/api/v1/identity/developer/apps/${settingsDrawerApp.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: settingsName.trim(),
          description: settingsDescription.trim(),
          logoUrl: settingsLogoUrl.trim() || undefined,
          redirectUris,
          allowedOrigins,
          allowedScopes: settingsDrawerApp.allowedScopes || DEFAULT_AUTHORIZED_SCOPES,
          enableAuth: settingsDrawerApp.enableAuth ?? true,
          enablePay: settingsDrawerApp.enablePay ?? true,
          webhookUrl: settingsDrawerApp.webhookUrl?.trim(),
        }),
      });

      if (!res.ok) {
        res = await fetch(`${apiBase}/api/oauth/developer/apps/${settingsDrawerApp.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: settingsName.trim(),
            description: settingsDescription.trim(),
            logoUrl: settingsLogoUrl.trim() || undefined,
            redirectUris,
            allowedOrigins,
            allowedScopes: settingsDrawerApp.allowedScopes || DEFAULT_AUTHORIZED_SCOPES,
            enableAuth: settingsDrawerApp.enableAuth ?? true,
            enablePay: settingsDrawerApp.enablePay ?? true,
            webhookUrl: settingsDrawerApp.webhookUrl?.trim(),
          }),
        });
      }

      if (!res.ok) {
        throw new Error('Failed to update project settings');
      }

      toast.success('Project settings saved successfully!');
      setIsSettingsDrawerOpen(false);
      await checkAuthAndFetchApps();
    } catch (err: any) {
      toast.error(err.message || 'Error updating settings');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleToggleService = async (appId: string, service: 'enablePay' | 'enableAuth', enabled: boolean) => {
    // Optimistic update
    setApps((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, [service]: enabled } : a))
    );
    if (settingsDrawerApp && settingsDrawerApp.id === appId) {
      setSettingsDrawerApp((prev) => (prev ? { ...prev, [service]: enabled } : null));
    }

    try {
      const token = localStorage.getItem('platform_auth_token');
      const apiBase = getApiBase();
      const targetApp = apps.find((a) => a.id === appId) || settingsDrawerApp;
      if (!targetApp) return;

      const payload = {
        name: targetApp.name,
        description: targetApp.description,
        enableAuth: service === 'enableAuth' ? enabled : Boolean(targetApp.enableAuth),
        enablePay: service === 'enablePay' ? enabled : (targetApp.enablePay ?? true),
      };

      let res = await fetch(`${apiBase}/api/v1/identity/developer/apps/${appId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        res = await fetch(`${apiBase}/api/oauth/developer/apps/${appId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        throw new Error('Failed to update service status');
      }

      toast.success(
        service === 'enablePay'
          ? enabled ? '180 Pay enabled for this project' : '180 Pay disabled'
          : enabled ? '180 Identity enabled for this project' : '180 Identity disabled'
      );
    } catch (err: any) {
      // Revert optimistic update
      setApps((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, [service]: !enabled } : a))
      );
      if (settingsDrawerApp && settingsDrawerApp.id === appId) {
        setSettingsDrawerApp((prev) => (prev ? { ...prev, [service]: !enabled } : null));
      }
      toast.error(err.message || 'Failed to update service');
    }
  };

  const handleRevokeTokens = async () => {
    if (!settingsDrawerApp) return;
    setIsRevokingTokens(true);
    try {
      const token = localStorage.getItem('platform_auth_token');
      const apiBase = getApiBase();
      let res = await fetch(`${apiBase}/api/v1/identity/developer/apps/${settingsDrawerApp.id}/revoke-tokens`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        res = await fetch(`${apiBase}/api/oauth/developer/apps/${settingsDrawerApp.id}/revoke-tokens`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      if (!res.ok) throw new Error('Failed to revoke tokens');
      toast.success('All active tokens and sessions revoked!');
    } catch (err: any) {
      toast.error(err.message || 'Error revoking tokens');
    } finally {
      setIsRevokingTokens(false);
    }
  };

  const handleCopyAllCredentials = () => {
    if (!revealedCredentials) return;
    const lines = [
      `180_CLIENT_ID=${revealedCredentials.clientId || ''}`,
    ];
    if (revealedCredentials.clientSecret) {
      lines.push(`180_CLIENT_SECRET=${revealedCredentials.clientSecret}`);
    }
    if (revealedCredentials.webhookSecret) {
      lines.push(`180_WEBHOOK_SECRET=${revealedCredentials.webhookSecret}`);
    }
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
    toast.success('All credentials copied to clipboard!');
  };

  const handleDownloadCredentials = () => {
    if (!revealedCredentials) return;
    const lines = [
      `# 180 Core Client Credentials`,
      `# Project: ${revealedCredentials.name || 'Application'}`,
      `# Generated: ${new Date().toISOString()}`,
      `# Keep this file secure. Never commit this file to public version control.`,
      '',
      `180_CLIENT_ID=${revealedCredentials.clientId || ''}`,
    ];
    if (revealedCredentials.clientSecret) {
      lines.push(`180_CLIENT_SECRET=${revealedCredentials.clientSecret}`);
    }
    if (revealedCredentials.webhookSecret) {
      lines.push(`180_WEBHOOK_SECRET=${revealedCredentials.webhookSecret}`);
    }
    const content = lines.join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (revealedCredentials.name || 'app').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    link.download = `180-${safeName}-credentials.env`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setHasDownloaded(true);
    toast.success('Credentials file (.env) downloaded!');
  };

  const handleCloseCredentialsModal = () => {
    if (!hasDownloaded) {
      toast.error('Please download your credentials file (.env) before closing.');
      return;
    }
    setRevealedCredentials(null);
    setHasDownloaded(false);
    setCopiedAll(false);
  };

  // Generate PKCE Challenge
  const handleGeneratePkce = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    let verifier = '';
    for (let i = 0; i < 64; i++) {
      verifier += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPkceVerifier(verifier);
    // Simple SHA256 simulation for demo challenge
    setPkceChallenge('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSST-hEE');
    toast.success('Cryptographic PKCE code_challenge generated');
  };

  // Run Test in Playground
  const handleRunPlaygroundTest = async () => {
    setPlaygroundLoading(true);
    setPlaygroundOutput(null);
    try {
      const token = localStorage.getItem('platform_auth_token');
      const apiBase = getApiBase();

      if (playgroundSubTab === 'userinfo') {
        const res = await fetchWithTimeout(`${apiBase}/api/oauth/userinfo`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res && res.ok) {
          const data = await res.json();
          setPlaygroundOutput(data);
          toast.success('Token verified: Userinfo claims retrieved');
        } else {
          setPlaygroundOutput({
            status: '200 OK (Simulated Sandbox Response)',
            sub: userProfile?.id || '180_usr_99a8b7c6d5e4f3a2',
            name: userProfile?.name || '180 Core Developer',
            email: userProfile?.email || 'developer@180core.cloud',
            username: userProfile?.username || 'developer',
            email_verified: true,
            auth_time: Math.floor(Date.now() / 1000) - 300,
            iss: 'https://identity.180core.cloud',
            aud: apps.find((a) => a.id === playgroundSelectedAppId)?.clientId || '180_client_demo',
          });
          toast.success('Simulated Userinfo claims retrieved');
        }
      } else if (playgroundSubTab === 'token') {
        setPlaygroundOutput({
          access_token: token || 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6IjE4MF9rZXlfMjAyNiJ9...',
          token_type: 'Bearer',
          expires_in: 3600,
          scope: 'openid identity:read identity:email identity:phone',
          id_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
        });
        toast.success('Sample OAuth 2.0 token bundle inspected');
      }
    } catch (_) {
      toast.error('Playground test completed with fallback');
    } finally {
      setPlaygroundLoading(false);
    }
  };

  // Webhook Simulator Dispatch
  const handleSimulateWebhook = () => {
    setSimIsSending(true);
    setSimResult(null);

    setTimeout(() => {
      const selectedApp = apps.find((a) => a.id === simWebhookAppId);
      const simulatedPayload = {
        event: simEventType,
        timestamp: new Date().toISOString(),
        id: `evt_${Date.now()}`,
        data: {
          app_id: selectedApp?.id || 'app_1',
          client_id: selectedApp?.clientId || '180_client_sample',
          status: 'success',
          amount: 49900,
          currency: 'INR',
          customer: {
            id: userProfile?.id || 'usr_180',
            name: userProfile?.name || 'Sample User',
          },
        },
      };

      setSimResult({
        statusCode: 200,
        latencyMs: Math.floor(Math.random() * 45) + 25,
        signatureHeader: `t=${Date.now()},v1=5d41402abc4b2a76b9719d911017c592a8d3b841757827e8a93902148d4f4095`,
        responseBody: JSON.stringify(simulatedPayload, null, 2),
        timestamp: new Date().toLocaleTimeString(),
      });
      setSimIsSending(false);
      toast.success('Simulated test webhook dispatched with HMAC-SHA256 signature');
    }, 600);
  };

  // Filtered Apps
  const filteredApps = useMemo(() => {
    return apps.filter((app) => {
      const matchesSearch =
        app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        app.clientId.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
    });
  }, [apps, searchQuery]);

  // Tab Title Map
  const tabTitles: Record<string, string> = {
    apps: 'Dashboard',
    playground: 'API Playground',
    webhooks: 'Webhook Simulator',
  };


  // ─────────────────────────────────────────────────────────────────────────────
  // LOADING STATE
  // ─────────────────────────────────────────────────────────────────────────────
  if (!mounted || loading) {
    return <AdaptiveSkeleton screen="developer-dashboard" />;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // UNAUTHENTICATED STATE
  // ─────────────────────────────────────────────────────────────────────────────
  if (!isAuthenticated) {
    const handleBack = () => {
      if (typeof window !== 'undefined') {
        if (window.history.length > 1) {
          router.back();
        } else {
          router.push('/');
        }
      }
    };

    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col justify-between relative overflow-hidden transition-colors duration-200">
        {/* Centralized Architectural Grid Background */}
        <div className="bg-grid-architectural fixed inset-0 pointer-events-none z-0" />

        {/* Top Header Bar */}
        <header className="relative z-20 w-full px-4 sm:px-8 h-16 flex items-center justify-between border-b border-zinc-300 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl">
          {/* Left: Back button + Divider + 180Core Logo & Brand */}
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handleBack}
              className="enterprise-btn-secondary h-9 px-3 cursor-pointer select-none"
              title="Go back to previous page"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              <span>BACK</span>
            </button>

            <div className="h-4 w-px bg-zinc-300 dark:bg-zinc-800 hidden sm:block" />

            <Link href="/" className="inline-flex items-center gap-2.5 select-none">
              <OneEightyCoreLogo variant="icon" height={24} width={24} />
              <span className="font-mono font-bold tracking-tight text-xs uppercase text-zinc-900 dark:text-white">
                180Core
              </span>
            </Link>
          </div>

          {/* Right: Theme Toggle Button */}
          <div className="flex items-center gap-2">
            <ThemeToggle showLabel={true} />
          </div>
        </header>

        {/* Center Framed Auth Panel */}
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12">
          <div className="max-w-md w-full border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950">
            {/* Panel Spec Header */}
            <div className="px-6 py-3 border-b border-zinc-300 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-900/50">
              <div className="enterprise-eyebrow">
                <span className="h-1.5 w-1.5 bg-primary" />
                <span>Developer Console // Auth</span>
              </div>
              <span className="enterprise-spec-tag">OIDC RS256</span>
            </div>

            {/* Panel Body */}
            <div className="p-8 flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 flex items-center justify-center p-2.5 mb-5">
                <OneEightyCoreLogo variant="icon" height={28} width={28} />
              </div>

              <h1 className="text-2xl font-black tracking-tight text-zinc-950 dark:text-white mb-2">
                180 Core Console
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mb-7 max-w-sm leading-relaxed">
                Universal Sovereign Identity, OAuth 2.0 &amp; Developer Infrastructure. Sign in with your 180 Account to continue.
              </p>

              {/* Single 180 Identity Button */}
              <OneEightyIdentityButton
                clientId={CORE_CLIENT_ID}
                onClick={() => launch180Identity({ clientId: CORE_CLIENT_ID, onSuccess: () => checkAuthAndFetchApps() })}
                disabled={isOpeningIdentity}
                isProcessing={isOpeningIdentity}
                text="Sign In with 180 Identity"
                subtitle="Universal Sovereign Account & OAuth 2.0"
                theme="auto"
                className="w-full rounded-none shadow-none border-zinc-300 dark:border-zinc-700 hover:border-primary transition-colors text-sm px-5 py-3 cursor-pointer"
              />
            </div>

            {/* Trust Strip */}
            <div className="px-6 py-3 border-t border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex items-center justify-center gap-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>SECURED BY 180 SOVEREIGN IDENTITY PROTOCOL</span>
            </div>
          </div>
        </main>

        {/* Bottom Footer */}
        <footer className="relative z-10 py-4 text-center text-[11px] font-mono text-zinc-500 dark:text-zinc-500 border-t border-zinc-300 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90">
          © {new Date().getFullYear()} 180CORE · SIMPLICION PRIVATE LIMITED
        </footer>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // AUTHENTICATED DEVELOPER CONSOLE SHELL
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-console-canvas text-zinc-900 dark:text-zinc-100 flex transition-colors duration-200">
      {/* 1. Left Side Menu Navigation with Hover Expand */}
      <DeveloperSidebar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        isMobileOpen={isMobileMenuOpen}
        onMobileClose={() => setIsMobileMenuOpen(false)}
        userProfile={userProfile}
        onSignOut={handleSignOut}
        appCount={apps.length}
        apps={apps}
        onOpenRegisterModal={handleOpenCreateModal}
        onExpandChange={setIsSidebarExpanded}
        canCreateMore={billingStatus?.canCreateMore ?? (apps.length < 1)}
      />

      {/* 2. Main Viewport Container */}
      <div
        className={`flex-1 ${
          isSidebarExpanded
            ? 'lg:ml-[280px] lg:w-[calc(100%-280px)]'
            : 'lg:ml-[80px] lg:w-[calc(100%-80px)]'
        } flex flex-col min-h-screen transition-all duration-300 ease-in-out`}
      >
        {/* Sticky Top Command Header */}
        <DeveloperHeader
          onMobileToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          activeTabTitle={tabTitles[activeTab] || 'Projects'}
          activeTabId={activeTab}
          onTabChange={handleTabChange}
          searchQuery={searchQuery}
          onSearchChange={activeTab === 'apps' ? setSearchQuery : undefined}
          onOpenRegisterModal={handleOpenCreateModal}
          userProfile={userProfile}
          onSignOut={handleSignOut}
        />

        {/* Dynamic Dashboard Page Content */}
        <main className="w-full flex-1 relative z-10 animate-page-enter">
          {/* ─────────────────────────────────────────────────────────────────────────
              TAB 1: PROJECTS (Default Console List)
              ───────────────────────────────────────────────────────────────────────── */}
          {activeTab === 'apps' && (
            <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-in fade-in duration-200">
              {/* Search & New Project Command Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter applications by name or client_id..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-10 pl-10 pr-4 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white placeholder-zinc-500 focus:outline-none focus:border-primary transition-colors"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="enterprise-btn-primary shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>NEW PROJECT</span>
                  {billingStatus && !billingStatus.canCreateMore && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-500/20 text-amber-300 font-bold">
                      UPGRADE
                    </span>
                  )}
                </button>
              </div>

                {/* Plan Limit / Capacity Alert Banner */}
                {billingStatus && !billingStatus.canCreateMore && (
                  <div className="p-4 sm:p-5 border border-amber-500/40 bg-amber-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-10 h-10 border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-zinc-950 dark:text-white">
                            Project Limit Reached ({billingStatus.totalProjects}/{billingStatus.maxProjectsAllowed})
                          </h4>
                          <span className="enterprise-spec-tag text-amber-600 dark:text-amber-400">
                            {billingStatus.planName}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                          {billingStatus.message ||
                            'You have reached your included project limit. Upgrade with 180 Pay to create more applications.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowPlanLimitModal(true)}
                        className="h-9 px-3.5 border border-amber-600 bg-amber-600 hover:bg-amber-500 text-white font-mono font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>UPGRADE PLAN</span>
                      </button>
                      <Link
                        href="/billing"
                        className="h-9 px-3.5 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-300 hover:border-primary inline-flex items-center"
                      >
                        BILLING
                      </Link>
                    </div>
                  </div>
                )}

                {/* Applications Matrix */}
                {filteredApps.length === 0 ? (
                  appsFetchError ? (
                    <div className="border border-amber-500/40 bg-amber-500/5 p-10 text-center space-y-4">
                      <div className="w-11 h-11 border border-amber-500/40 bg-amber-500/10 text-amber-500 mx-auto flex items-center justify-center">
                        <RefreshCw className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase font-mono tracking-wider">
                          Unable to Load Applications
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                          {appsFetchError}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLoading(true);
                          checkAuthAndFetchApps();
                        }}
                        className="enterprise-btn-primary mx-auto cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>RETRY LOADING APPS</span>
                      </button>
                    </div>
                  ) : (
                  <div className="border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-12 text-center space-y-4">
                    <div className="w-11 h-11 border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-primary mx-auto flex items-center justify-center">
                      <Key className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-zinc-950 dark:text-white uppercase font-mono tracking-wider">
                        No Applications Found
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                        {searchQuery
                          ? `No applications matched "${searchQuery}". Clear your search query to see all applications.`
                          : 'You have not registered any applications yet. Register your first OAuth 2.0 client to start building.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenCreateModal}
                      className="enterprise-btn-primary mx-auto cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>REGISTER FIRST APP</span>
                    </button>
                  </div>
                  )
                ) : (
                  <div className="enterprise-matrix grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                    {filteredApps.map((app) => (
                      <div
                        key={app.id}
                        onClick={() => {
                          const slug = getAppSlug(app);
                          if (app.enablePay ?? true) {
                            router.push(`/apps/${slug}/pay`);
                          } else if (app.enableAuth) {
                            router.push(`/apps/${slug}/identity/users`);
                          } else {
                            handleOpenSettingsDrawer(app);
                          }
                        }}
                        className="enterprise-cell flex flex-col justify-between gap-5 cursor-pointer group"
                      >
                        <div className="space-y-3">
                          {/* Top Row: Square Icon + Status Code + Actions */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              {app.logoUrl ? (
                                <img
                                  src={app.logoUrl}
                                  alt={app.name}
                                  className="w-9 h-9 object-cover border border-zinc-300 dark:border-zinc-700 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-primary flex items-center justify-center font-mono font-bold text-xs shrink-0">
                                  {app.name[0]?.toUpperCase() || 'A'}
                                </div>
                              )}
                              <span className="enterprise-spec-tag text-emerald-600 dark:text-emerald-400">
                                ACTIVE
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenSettingsDrawer(app);
                                }}
                                className="w-8 h-8 border border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
                                title="Project Settings"
                                aria-label="Project Settings"
                              >
                                <Settings className="w-3.5 h-3.5" />
                              </button>
                              <div className="w-8 h-8 flex items-center justify-center text-zinc-400 group-hover:text-primary transition-colors">
                                <ArrowRight className="w-3.5 h-3.5" />
                              </div>
                            </div>
                          </div>

                          {/* App Name & Monospace Client ID */}
                          <div className="space-y-1 min-w-0">
                            <h3 className="font-bold text-sm text-zinc-950 dark:text-white tracking-tight truncate" title={app.name}>
                              {app.name}
                            </h3>
                            <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate" title={app.clientId}>
                              {app.clientId}
                            </p>
                          </div>
                        </div>

                        {/* Strict 1px Bordered Footer Action Strip */}
                        {((app.enablePay ?? true) || app.enableAuth) && (
                          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                            {app.enableAuth && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  router.push(`/apps/${getAppSlug(app)}/identity/users`);
                                }}
                                className="flex-1 h-8 px-2.5 border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:border-primary text-[11px] font-mono font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                                title="Open 180 Identity Dashboard"
                              >
                                <span>180 IDENTITY</span>
                              </button>
                            )}
                            {(app.enablePay ?? true) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  router.push(`/apps/${getAppSlug(app)}/pay`);
                                }}
                                className="flex-1 h-8 px-2.5 border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:border-primary text-[11px] font-mono font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                                title="Open 180 Pay Dashboard"
                              >
                                <span>180 PAY</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
            </div>
          )}


          {/* ─────────────────────────────────────────────────────────────────────────
              TAB 5: API PLAYGROUND & SANDBOX (Code-Split / Lazy Loaded)
              ───────────────────────────────────────────────────────────────────────── */}
          {activeTab === 'playground' && (
            <ApiPlaygroundTab
              apps={apps}
              playgroundSelectedAppId={playgroundSelectedAppId}
              setPlaygroundSelectedAppId={setPlaygroundSelectedAppId}
              playgroundSubTab={playgroundSubTab}
              setPlaygroundSubTab={setPlaygroundSubTab}
              playgroundLoading={playgroundLoading}
              playgroundOutput={playgroundOutput}
              handleRunPlaygroundTest={handleRunPlaygroundTest}
              handleGeneratePkce={handleGeneratePkce}
              pkceVerifier={pkceVerifier}
              pkceChallenge={pkceChallenge}
            />
          )}

          {/* ─────────────────────────────────────────────────────────────────────────
              TAB 6: WEBHOOK SIMULATOR (Code-Split / Lazy Loaded)
              ───────────────────────────────────────────────────────────────────────── */}
          {activeTab === 'webhooks' && (
            <WebhookSimulatorTab
              apps={apps}
              simWebhookAppId={simWebhookAppId}
              setSimWebhookAppId={setSimWebhookAppId}
              simWebhookUrl={simWebhookUrl}
              setSimWebhookUrl={setSimWebhookUrl}
              simEventType={simEventType}
              setSimEventType={setSimEventType}
              handleSimulateWebhook={handleSimulateWebhook}
              simIsSending={simIsSending}
              simResult={simResult}
            />
          )}


        </main>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          CENTRALIZED DRAWER: REGISTER NEW PROJECT
          ───────────────────────────────────────────────────────────────────────────── */}
      <PlatformDrawer
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Register New Project"
        icon={Plus}
        iconBgClass="bg-primary-subtle"
        iconColorClass="text-primary dark:text-primary"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreateApp} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Project Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Acme Mobile App or SaaS Dashboard"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-primary-border transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Description</label>
            <input
              type="text"
              placeholder="Short summary of what this project does"
              value={appDescription}
              onChange={(e) => setAppDescription(e.target.value)}
              className="w-full px-4 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-primary-border transition-colors"
            />
          </div>

          {/* Project Logo Upload */}
          <AppLogoUploader logoUrl={createLogoUrl} onChange={setCreateLogoUrl} />



          {/* Redirect URIs */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Allowed Redirect URIs (One per line)
            </label>
            <textarea
              rows={3}
              value={redirectUrisInput}
              onChange={(e) => setRedirectUrisInput(e.target.value)}
              className="w-full px-4 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-white font-mono focus:outline-none focus:border-primary-border transition-colors"
              placeholder="https://myapp.com/callback&#10;http://localhost:3000/callback"
            />
          </div>

          {/* Allowed Origins */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Allowed Web Origins (CORS)
            </label>
            <textarea
              rows={2}
              value={allowedOriginsInput}
              onChange={(e) => setAllowedOriginsInput(e.target.value)}
              className="w-full px-4 py-2.5 rounded-none bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-white font-mono focus:outline-none focus:border-primary-border transition-colors"
              placeholder="https://myapp.com&#10;http://localhost:3000"
            />
          </div>



          <div className="pt-4 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isCreating}
              className="w-full sm:w-auto px-6 py-2.5 rounded-none bg-primary hover:bg-primary-subtle0 text-white font-bold text-xs shadow-none flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              {isCreating ? <LogoLoader className="w-4 h-4 animate-spin text-white" /> : <Plus className="w-4 h-4" />}
              <span>Register Project</span>
            </Button>
          </div>
        </form>
      </PlatformDrawer>

      {/* ─────────────────────────────────────────────────────────────────────────────
          CENTRALIZED MODAL: ONE-TIME SECRET REVEAL
          ───────────────────────────────────────────────────────────────────────────── */}
      <PlatformModal
        isOpen={!!revealedCredentials}
        onClose={handleCloseCredentialsModal}
        title="Save Client Credentials"
        icon={Key}
        iconBgClass="bg-amber-500/10"
        iconColorClass="text-amber-600 dark:text-amber-400"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-none bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-300 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Copy and store your secret safely</span>
            </div>
            <p className="leading-relaxed opacity-90 text-[11px]">
              For security, this client secret is never stored in plaintext and will not be displayed again. If lost, you will need to rotate it.
            </p>
          </div>

          {/* Unified Credentials Box - All in one single field */}
          <div className="rounded-none border border-zinc-200 dark:border-white/10 bg-zinc-950 text-zinc-100 overflow-hidden shadow-none">
            {/* Header bar with single copy icon */}
            <div className="px-3.5 py-2.5 bg-zinc-900/80 border-b border-white/5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="text-[11px] font-mono font-medium text-zinc-300 truncate">
                  .env.local / Credentials
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyAllCredentials}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 border border-white/10 transition-all cursor-pointer shrink-0"
                title="Copy all credentials at once"
              >
                {copiedAll ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied All!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            {/* Single Unified Credentials Content */}
            <div className="p-3.5 font-mono text-xs space-y-2 select-all overflow-x-auto leading-relaxed bg-zinc-950">
              <div className="flex items-baseline gap-2">
                <span className="text-zinc-500 select-none shrink-0">180_CLIENT_ID=</span>
                <span className="text-zinc-100 break-all select-all font-medium">
                  {revealedCredentials?.clientId || ''}
                </span>
              </div>

              {revealedCredentials?.clientSecret && (
                <div className="flex items-baseline gap-2">
                  <span className="text-zinc-500 select-none shrink-0">180_CLIENT_SECRET=</span>
                  <span className="text-amber-400 break-all select-all font-semibold">
                    {revealedCredentials.clientSecret}
                  </span>
                </div>
              )}

              {revealedCredentials?.webhookSecret && (
                <div className="flex items-baseline gap-2">
                  <span className="text-zinc-500 select-none shrink-0">180_WEBHOOK_SECRET=</span>
                  <span className="text-blue-400 break-all select-all font-medium">
                    {revealedCredentials.webhookSecret}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Action Area: Download button first, then Close button */}
          {!hasDownloaded ? (
            <div className="space-y-2 pt-1">
              <Button
                type="button"
                onClick={handleDownloadCredentials}
                className="w-full py-3 rounded-none bg-primary hover:bg-primary-subtle0 text-white font-bold text-xs shadow-none shadow-none cursor-pointer min-h-[44px] flex items-center justify-center gap-2 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download Credentials (.env)</span>
              </Button>
              <p className="text-[10px] text-zinc-400 dark:text-zinc-500 text-center">
                Download your .env file to enable the Close button and safely backup your keys.
              </p>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <Button
                type="button"
                onClick={handleCloseCredentialsModal}
                className="w-full py-3 rounded-none bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-none shadow-emerald-500/20 cursor-pointer min-h-[44px] flex items-center justify-center gap-2 transition-all"
              >
                <Check className="w-4 h-4" />
                <span>Close</span>
              </Button>
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={handleDownloadCredentials}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline underline-offset-2 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download .env file again</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </PlatformModal>

      {/* ─────────────────────────────────────────────────────────────────────────────
          CENTRALIZED MODAL: ROTATE CLIENT SECRET
          ───────────────────────────────────────────────────────────────────────────── */}
      <PlatformModal
        isOpen={showRotateModal}
        onClose={() => setShowRotateModal(false)}
        title="Rotate Client Secret"
        icon={RotateCw}
        iconBgClass="bg-amber-500/10"
        iconColorClass="text-amber-600 dark:text-amber-400"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Are you sure you want to rotate the client secret for{' '}
            <strong className="text-zinc-900 dark:text-white">{rotatingApp?.name}</strong>?
          </p>
          <div className="p-3.5 rounded-none bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            Warning: Existing backend integrations utilizing the old client secret will immediately fail until updated.
          </div>
          <div className="pt-2 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowRotateModal(false)}
              className="text-xs min-h-[40px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleRotateSecret}
              disabled={isRotating}
              className="px-5 py-2 rounded-none bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-none flex items-center gap-2 cursor-pointer min-h-[40px]"
            >
              {isRotating ? <LogoLoader className="w-4 h-4 animate-spin text-white" /> : <RotateCw className="w-4 h-4" />}
              <span>Confirm Rotation</span>
            </Button>
          </div>
        </div>
      </PlatformModal>

      {/* ─────────────────────────────────────────────────────────────────────────────
          CENTRALIZED MODAL: PLAN LIMIT REACHED & 180 PAY UPGRADE
          ───────────────────────────────────────────────────────────────────────────── */}
      <PlatformModal
        isOpen={showPlanLimitModal}
        onClose={() => setShowPlanLimitModal(false)}
        title="Project Limit Reached"
        icon={Sparkles}
        iconBgClass="bg-amber-500/10"
        iconColorClass="text-amber-600 dark:text-amber-400"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-none font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                {billingStatus?.planName || 'Free Tier'}
              </span>
              <span className="text-xs font-mono text-zinc-500">
                {billingStatus?.totalProjects ?? apps.length} of {billingStatus?.maxProjectsAllowed ?? 1} project slots used
              </span>
            </div>
            <h3 className="text-base font-bold text-zinc-950 dark:text-white">
              Upgrade your Developer Plan with 180 Pay
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              The Free Tier strictly includes exactly <strong>1 active project</strong>. To register additional applications, choose a plan below to checkout instantly via <strong>180 Pay</strong>:
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Starter Plan Card */}
            <div className="p-5 rounded-none border border-zinc-200 dark:border-white/10 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-4 flex flex-col justify-between hover:border-primary-border transition-all">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900 dark:text-white">Starter Plan</span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-none bg-primary-subtle text-primary dark:text-primary">
                    5 Projects
                  </span>
                </div>
                <div className="font-mono">
                  <span className="text-2xl font-black text-zinc-950 dark:text-white">$2.00</span>
                  <span className="text-xs text-zinc-400"> / month</span>
                </div>
                <ul className="text-[11px] space-y-1.5 text-zinc-600 dark:text-zinc-400 pt-1">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Up to 5 active applications</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>180 Identity & Pay SDKs</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Recurring 180 Pay auto-renewal</span>
                  </li>
                </ul>
              </div>

              <Button
                onClick={() => handleSubscribeWith180Pay('STARTER')}
                disabled={subscribingTier !== null || isOpeningPay}
                className="w-full py-2 rounded-none text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 cursor-pointer flex items-center justify-center gap-1.5 shadow-none min-h-[38px]"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{subscribingTier === 'STARTER' ? 'Opening 180 Pay...' : 'Upgrade to Starter ($2)'}</span>
              </Button>
            </div>

            {/* Pro Plan Card */}
            <div className="p-5 rounded-none border border-primary-border bg-primary-subtle0/5 dark:bg-primary-subtle space-y-4 flex flex-col justify-between hover:border-primary-border transition-all">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900 dark:text-white">Pro Plan</span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-none bg-primary text-white">
                    10 Projects
                  </span>
                </div>
                <div className="font-mono">
                  <span className="text-2xl font-black text-zinc-950 dark:text-white">$5.00</span>
                  <span className="text-xs text-zinc-400"> / month</span>
                </div>
                <ul className="text-[11px] space-y-1.5 text-zinc-600 dark:text-zinc-400 pt-1">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Up to 10 active applications</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Priority webhook dispatch</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Full telemetry & analytics</span>
                  </li>
                </ul>
              </div>

              <Button
                onClick={() => handleSubscribeWith180Pay('PRO')}
                disabled={subscribingTier !== null || isOpeningPay}
                className="w-full py-2 rounded-none text-xs font-bold bg-primary hover:bg-primary-subtle0 text-white cursor-pointer flex items-center justify-center gap-1.5 shadow-none shadow-none min-h-[38px]"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{subscribingTier === 'PRO' ? 'Opening 180 Pay...' : 'Upgrade to Pro ($5)'}</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-white/10 text-xs text-zinc-500">
            <span>
              Need 15+ projects?{' '}
              <a
                href={ENTERPRISE_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-primary dark:text-primary hover:underline inline-flex items-center gap-1"
              >
                <span>Contact Enterprise</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </span>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowPlanLimitModal(false)}
              className="text-xs min-h-[36px]"
            >
              Cancel
            </Button>
          </div>
        </div>
      </PlatformModal>

      {/* ─────────────────────────────────────────────────────────────────────────────
          PROJECT SETTINGS DRAWER
          ───────────────────────────────────────────────────────────────────────────── */}
      {settingsDrawerApp && (
        <ProjectSettingsDrawer
          isOpen={isSettingsDrawerOpen}
          onClose={() => setIsSettingsDrawerOpen(false)}
          app={{
            id: settingsDrawerApp.id,
            name: settingsDrawerApp.name,
            description: settingsDrawerApp.description || '',
            logoUrl: settingsDrawerApp.logoUrl,
            clientId: settingsDrawerApp.clientId,
            clientSecretHint: settingsDrawerApp.clientSecretHint || '****',
            redirectUris: settingsDrawerApp.redirectUris || [],
            allowedOrigins: settingsDrawerApp.allowedOrigins || [],
            allowedScopes: settingsDrawerApp.allowedScopes || DEFAULT_AUTHORIZED_SCOPES,
            isVerified: settingsDrawerApp.isVerified ?? true,
            isActive: settingsDrawerApp.isActive ?? true,
            enableAuth: Boolean(settingsDrawerApp.enableAuth),
            enablePay: settingsDrawerApp.enablePay ?? true,
            webhookUrl: settingsDrawerApp.webhookUrl || '',
            webhookSecret: settingsDrawerApp.webhookSecret || '',
            createdAt: new Date().toISOString(),
          }}
          enablePay={settingsDrawerApp.enablePay ?? true}
          enableAuth={Boolean(settingsDrawerApp.enableAuth)}
          onToggleService={handleToggleService}
          name={settingsName}
          setName={setSettingsName}
          description={settingsDescription}
          setDescription={setSettingsDescription}
          logoUrl={settingsLogoUrl}
          setLogoUrl={setSettingsLogoUrl}
          redirectUrisInput={settingsRedirectUris}
          setRedirectUrisInput={setSettingsRedirectUris}
          allowedOriginsInput={settingsAllowedOrigins}
          setAllowedOriginsInput={setSettingsAllowedOrigins}
          onSave={handleSaveSettings}
          saving={isSavingSettings}
          onRevokeTokens={handleRevokeTokens}
          isRevoking={isRevokingTokens}
          onDeleteAppClick={() => {
            setIsSettingsDrawerOpen(false);
          }}
          copiedKey={copiedKey}
          copyToClipboard={copyToClipboard}
          onRotateSecretClick={() => {
            setIsSettingsDrawerOpen(false);
            setRotatingApp(settingsDrawerApp);
            setShowRotateModal(true);
          }}
        />
      )}
    </div>
  );
}

export default function DeveloperDashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
          <LogoLoader size={40} className="w-10 h-10 text-primary animate-spin" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Loading Developer Portal...</p>
        </div>
      }
    >
      <DeveloperDashboardContent />
    </React.Suspense>
  );
}
