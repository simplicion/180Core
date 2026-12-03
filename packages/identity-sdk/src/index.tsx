/**
 * @180core/identity-sdk / @workspace/identity-sdk
 * Official Universal Client SDK for 180 Identity (SSO/Auth) & 180 Pay (Checkout)
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { JwksVerifier } from './jwks-verifier';
import { TokenExchangeClient } from './token-exchange';
import { UserInfoClient } from './userinfo-client';
import { generatePkcePair } from './pkce';
import { Sovereign180Pay } from './pay-server';
import { startVerification, VerifyController } from './verify-client';
import type { VerifyClientError, VerifyClientResult, VerifyDocumentType } from './verify-types';


// ============================================================================
// 1. Types & Interfaces
// ============================================================================

export interface AuthResponse {
  code: string;
  state?: string;
  token?: string | null;
  id_token?: string | null;
  user?: any;
}

export type AuthUxMode = 'popup' | 'bottom_sheet' | 'fullscreen' | 'redirect' | 'auto';
export type PayUxMode = 'bottom_sheet' | 'full_page' | 'popup' | 'redirect' | 'auto';
export type EnvironmentMode = 'development' | 'production' | 'auto';

export interface AppClientConfig {
  clientId: string;
  name?: string;
  logoUrl?: string;
  authDesktopDefault?: 'popup' | 'bottom_sheet' | 'fullscreen' | 'redirect';
  authMobileDefault?: 'popup' | 'bottom_sheet' | 'fullscreen' | 'redirect';
  payDesktopDefault?: 'popup' | 'bottom_sheet' | 'full_page' | 'redirect';
  payMobileDefault?: 'popup' | 'bottom_sheet' | 'full_page' | 'redirect';
  enableGoogleAuth?: boolean;
  enableLinkedInAuth?: boolean;
  enableGitHubAuth?: boolean;
  enableEmailAuth?: boolean;
}

export interface OpenPopupOptions {
  clientId: string;
  authServerUrl?: string;
  redirectUri?: string;
  scope?: string;
  state?: string;
  responseType?: 'code' | 'token';
  uxMode?: AuthUxMode;
  environment?: EnvironmentMode;
  onSuccess?: (response: AuthResponse) => void;
  onError?: (error: Error) => void;
  onCancel?: () => void;
}

export type OpenAuthOptions = OpenPopupOptions;

export interface RenderButtonOptions extends OpenPopupOptions {
  theme?: 'obsidian' | 'dark' | 'light' | 'gradient';
  text?: string;
  subtitle?: string;
}

export interface CheckoutResponse {
  sessionId: string;
  transactionId?: string;
  amount?: number;
  currency?: string;
  isFree?: boolean;
}

export interface CheckoutOptions {
  clientId?: string;
  appId?: string;
  sessionId?: string;
  amount?: number;
  currency?: string;
  title?: string;
  description?: string;
  returnUrl?: string;
  cancelUrl?: string;
  customerEmail?: string;
  customerPhone?: string;
  couponCode?: string;
  appName?: string;
  orderId?: string;
  metadata?: Record<string, any>;
  checkoutServerUrl?: string;
  payServerUrl?: string;
  authServerUrl?: string;
  uxMode?: PayUxMode;
  environment?: EnvironmentMode;
  onSuccess?: (response: CheckoutResponse) => void;
  onError?: (error: Error) => void;
  onCancel?: () => void;
}

export interface ManageSubscriptionOptions {
  subscriptionId: string;
  checkoutServerUrl?: string;
  payServerUrl?: string;
  authServerUrl?: string;
  uxMode?: PayUxMode;
  environment?: EnvironmentMode;
  onCancelled?: (data: any) => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
}


// ============================================================================
// 2. Base URL Helpers & Autonomous Environment Detection Engine
// ============================================================================

/**
 * Autonomously resolves whether the current client is executing in development or production mode.
 * - Explicit override ('development' | 'production') is always respected.
 * - HTTP protocol or local hostnames (localhost, 127.0.0.1, 0.0.0.0, *.local, *.test, *.internal) resolve to 'development'.
 * - HTTPS protocol on non-local hostnames resolves to 'production'.
 */
export function resolveEnvironmentMode(customMode?: EnvironmentMode): 'development' | 'production' {
  if (customMode === 'development' || customMode === 'production') {
    return customMode;
  }
  if (typeof window !== 'undefined' && window.location) {
    const protocol = window.location.protocol;
    const host = (window.location.hostname || '').toLowerCase();
    const isLocalHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.test') ||
      host.endsWith('.internal') ||
      host.endsWith('.example');

    if (protocol === 'http:' || isLocalHost) {
      return 'development';
    }
    if (protocol === 'https:') {
      return 'production';
    }
  }
  if (typeof process !== 'undefined' && process.env?.NODE_ENV) {
    return process.env.NODE_ENV === 'production' ? 'production' : 'development';
  }
  return 'development';
}

/**
 * Generates an enterprise-grade, human-readable Reference Code for incident tracking
 * (e.g. 180-AUTH-7E4A1, 180-PAY-9B2F3).
 */
export function generateReferenceCode(domainPrefix: 'AUTH' | 'PAY' | 'CORE' = 'CORE'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 5; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `180-${domainPrefix}-${rand}`;
}

export const DEFAULT_PLATFORM_CLIENT_ID = '180_client_2d51a605038c38ffb6fa037688988a83';

const getAuthServerUrl = (customUrl?: string, envMode?: EnvironmentMode): string => {
  if (customUrl) return customUrl;
  const mode = resolveEnvironmentMode(envMode);
  if (mode === 'development') {
    if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_180_AUTH_DEV_URL) {
      return process.env.NEXT_PUBLIC_180_AUTH_DEV_URL;
    }
    if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_180_AUTH_URL && (process.env.NEXT_PUBLIC_180_AUTH_URL.includes('localhost') || process.env.NEXT_PUBLIC_180_AUTH_URL.includes('127.0.0.1'))) {
      return process.env.NEXT_PUBLIC_180_AUTH_URL;
    }
    return 'http://localhost:3009';
  }
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_180_AUTH_URL) {
    return process.env.NEXT_PUBLIC_180_AUTH_URL;
  }
  return 'https://profile.180core.cloud';
};

const getAuthApiServerUrl = (customUrl?: string, envMode?: EnvironmentMode): string => {
  if (customUrl) return customUrl;
  const mode = resolveEnvironmentMode(envMode);
  if (mode === 'development') {
    if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_CORE_BACKEND_URL) {
      return process.env.NEXT_PUBLIC_CORE_BACKEND_URL;
    }
    if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_IDENTITY_SERVER_URL) {
      return process.env.NEXT_PUBLIC_IDENTITY_SERVER_URL;
    }
    return 'http://localhost:4003';
  }
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_CORE_BACKEND_URL) {
    return process.env.NEXT_PUBLIC_CORE_BACKEND_URL;
  }
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_IDENTITY_SERVER_URL) {
    return process.env.NEXT_PUBLIC_IDENTITY_SERVER_URL;
  }
  return 'https://api.180core.cloud';
};

const getPayServerUrl = (customUrl?: string, envMode?: EnvironmentMode): string => {
  if (customUrl) {
    return /^https?:\/\/profile\.180core\.cloud\/?$/i.test(customUrl.trim())
      ? 'https://pay.vaishora.com'
      : customUrl;
  }
  const mode = resolveEnvironmentMode(envMode);
  if (mode === 'development') {
    if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_180_PAY_DEV_URL) {
      return process.env.NEXT_PUBLIC_180_PAY_DEV_URL;
    }
    if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_180_PAY_URL && (process.env.NEXT_PUBLIC_180_PAY_URL.includes('localhost') || process.env.NEXT_PUBLIC_180_PAY_URL.includes('127.0.0.1'))) {
      return process.env.NEXT_PUBLIC_180_PAY_URL;
    }
    return 'http://localhost:3009';
  }
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_180_PAY_URL) {
    return process.env.NEXT_PUBLIC_180_PAY_URL;
  }
  return 'https://pay.vaishora.com';
};

/**
 * Pre-establishes TCP/TLS sockets to 180 Identity server to eliminate popup opening latency
 */
export const preconnectAuthServer = (customUrl?: string) => {
  if (typeof document === 'undefined') return;
  const server = getAuthServerUrl(customUrl);
  try {
    const existing = document.querySelector(`link[data-180-origin="${server}"]`);
    if (!existing) {
      const link1 = document.createElement('link');
      link1.rel = 'preconnect';
      link1.href = server;
      link1.setAttribute('data-180-origin', server);
      document.head.appendChild(link1);

      const link2 = document.createElement('link');
      link2.rel = 'dns-prefetch';
      link2.href = server;
      document.head.appendChild(link2);
    }
  } catch (_) {}
};

// Auto-warm connection in browser environments
if (typeof window !== 'undefined') {
  preconnectAuthServer();
}

/**
 * Detects whether the current client is on a mobile device or screen
 */
export const isMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
};

// In-memory & session storage cache for fast, synchronous app UX resolution
const APP_CONFIG_CACHE = new Map<string, AppClientConfig>();

export function getCachedAppConfig(clientId: string): AppClientConfig | null {
  if (!clientId) return null;
  if (APP_CONFIG_CACHE.has(clientId)) {
    return APP_CONFIG_CACHE.get(clientId)!;
  }
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const item = window.sessionStorage.getItem(`__180_app_config_${clientId}__`);
      if (item) {
        const parsed = JSON.parse(item);
        APP_CONFIG_CACHE.set(clientId, parsed);
        return parsed;
      }
    } catch (_) {}
  }
  return null;
}

export function setCachedAppConfig(clientId: string, config: AppClientConfig): void {
  if (!clientId) return;
  APP_CONFIG_CACHE.set(clientId, config);
  if (typeof window !== 'undefined') {
    try {
      if (window.sessionStorage) {
        window.sessionStorage.setItem(`__180_app_config_${clientId}__`, JSON.stringify(config));
      }
      if (window.localStorage) {
        window.localStorage.setItem(`180_oauth_app_${clientId}`, JSON.stringify(config));
      }
    } catch (_) {}
  }
}

/**
 * Asynchronously prefetches and caches the OAuth application's branding and UX defaults (authDesktopDefault / authMobileDefault)
 */
export async function prefetchAppConfig(clientId: string, customServerUrl?: string): Promise<AppClientConfig | null> {
  if (!clientId || typeof window === 'undefined') return null;
  const existing = getCachedAppConfig(clientId);
  if (existing && existing.authDesktopDefault && existing.authMobileDefault) {
    return existing;
  }

  const server = getAuthApiServerUrl(customServerUrl);
  try {
    const res = await fetch(`${server}/api/oauth/client/${encodeURIComponent(clientId)}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        const config: AppClientConfig = {
          clientId,
          name: data.name,
          logoUrl: data.logoUrl,
          authDesktopDefault: data.authDesktopDefault || 'popup',
          authMobileDefault: data.authMobileDefault || 'bottom_sheet',
          payDesktopDefault: data.payDesktopDefault || 'bottom_sheet',
          payMobileDefault: data.payMobileDefault || 'bottom_sheet',
          enableGoogleAuth: data.enableGoogleAuth !== false,
          enableLinkedInAuth: data.enableLinkedInAuth !== false,
          enableGitHubAuth: data.enableGitHubAuth !== false,
          enableEmailAuth: data.enableEmailAuth !== false,
        };
        setCachedAppConfig(clientId, config);
        return config;
      }
    } else {
      const fallbackRes = await fetch(`${server}/api/oauth/authorize/validate?client_id=${encodeURIComponent(clientId)}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      if (fallbackRes.ok) {
        const data = await fallbackRes.json();
        const app = data?.app || data?.client;
        if (app) {
          const config: AppClientConfig = {
            clientId,
            name: app.name,
            logoUrl: app.logoUrl,
            authDesktopDefault: app.authDesktopDefault || data?.authDesktopDefault || 'popup',
            authMobileDefault: app.authMobileDefault || data?.authMobileDefault || 'bottom_sheet',
            payDesktopDefault: app.payDesktopDefault || data?.payDesktopDefault || 'bottom_sheet',
            payMobileDefault: app.payMobileDefault || data?.payMobileDefault || 'bottom_sheet',
            enableGoogleAuth: (app as any).enableGoogleAuth !== false,
            enableLinkedInAuth: (app as any).enableLinkedInAuth !== false,
            enableGitHubAuth: (app as any).enableGitHubAuth !== false,
            enableEmailAuth: (app as any).enableEmailAuth !== false,
          };
          setCachedAppConfig(clientId, config);
          return config;
        }
      }
    }
  } catch (_) {
    // Non-blocking prefetch failure is gracefully ignored
  }
  return null;
}

/* ── Bottom Sheet CSS & Layout Injector ─────────────────────────────────── */

const BOTTOM_SHEET_STYLE_ID = '__180_bottom_sheet_styles__';

const injectBottomSheetCSS = () => {
  if (typeof document === 'undefined') return;
  if (document.getElementById(BOTTOM_SHEET_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = BOTTOM_SHEET_STYLE_ID;
  style.textContent = `
    @keyframes one-eighty-fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes one-eighty-fade-out {
      from { opacity: 1; }
      to { opacity: 0; }
    }
    @keyframes one-eighty-slide-up {
      from { transform: translateY(100%); }
      to { transform: translateY(0); }
    }
    @keyframes one-eighty-slide-down {
      from { transform: translateY(0); }
      to { transform: translateY(100%); }
    }
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(style);
};

interface BottomSheetRunnerOptions<T> {
  url: string;
  title: string;
  successTypes: string[];
  closeTypes?: string[];
  mapSuccess: (data: any) => T;
  onSuccess?: (res: T) => void;
  onError?: (err: Error) => void;
  onCancel?: () => void;
  onDefaultCancelResult: () => T;
}

/* ── High-Performance Pre-Warmed Resident Sheet Architecture ─────────── */

interface ResidentSheetElements {
  root: HTMLDivElement;
  backdrop: HTMLDivElement;
  sheet: HTMLDivElement;
  header: HTMLDivElement;
  titleText: HTMLDivElement;
  iframeWrapper: HTMLDivElement;
  skeleton: HTMLDivElement;
  iframe: HTMLIFrameElement;
  closeBtn: HTMLButtonElement;
  cleanupListeners?: () => void;
  currentUrl?: string;
  isLoaded: boolean;
}

let residentInstance: ResidentSheetElements | null = null;

function getOrCreateResidentSheet(): ResidentSheetElements {
  if (residentInstance && typeof document !== 'undefined' && document.body.contains(residentInstance.root)) {
    return residentInstance;
  }

  injectBottomSheetCSS();

  const isMobile = isMobileDevice();
  const root = document.createElement('div');
  root.id = '__180_resident_bottom_sheet__';
  root.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 999999;
    display: flex;
    flex-direction: column;
    justify-content: ${isMobile ? 'flex-end' : 'center'};
    align-items: center;
    pointer-events: none;
    opacity: 0;
    font-family: 'Satoshi', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    transition: opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  `;

  const backdrop = document.createElement('div');
  backdrop.style.cssText = `
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.72);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    opacity: 0;
    transition: opacity 0.22s ease;
    cursor: pointer;
  `;

  const sheet = document.createElement('div');
  sheet.style.cssText = `
    position: relative;
    z-index: 1000000;
    width: 100%;
    max-width: ${isMobile ? '100%' : '480px'};
    height: ${isMobile ? '90vh' : '700px'};
    max-height: 94vh;
    margin: 0;
    background: #09090b;
    color: #fafafa;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: ${isMobile ? '24px 24px 0 0' : '24px'};
    box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.65), 0 20px 48px rgba(0, 0, 0, 0.85);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transform: ${isMobile ? 'translateY(100%)' : 'scale(0.96)'};
    transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    will-change: transform;
  `;

  const header = document.createElement('div');
  header.style.cssText = `
    flex-shrink: 0;
    padding: 10px 16px 8px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    background: #09090b;
    position: relative;
    cursor: grab;
    touch-action: none;
  `;

  const grabBar = document.createElement('div');
  grabBar.style.cssText = `
    width: 44px;
    height: 4px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.22);
    margin-bottom: 8px;
  `;
  header.appendChild(grabBar);

  const bar = document.createElement('div');
  bar.style.cssText = `
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
  `;

  const titleWrap = document.createElement('div');
  titleWrap.style.cssText = 'display: flex; align-items: center; gap: 8px; min-width: 0;';
  titleWrap.innerHTML = `
    <img src="/black icon.svg" alt="180" style="width: 18px; height: 18px; object-fit: contain; filter: invert(1);" onerror="this.onerror=null;this.src='/black-icon.svg';" />
    <div class="__180_title_text__" style="font-size: 13px; font-weight: 700; color: #f4f4f5; letter-spacing: -0.01em;">180 Sovereign Protocol</div>
  `;
  bar.appendChild(titleWrap);
  header.appendChild(bar);

  const titleText = titleWrap.querySelector('.__180_title_text__') as HTMLDivElement;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.title = 'Close';
  closeBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  `;
  closeBtn.style.cssText = `
    position: absolute;
    right: 14px;
    top: 10px;
    background: transparent;
    border: none;
    color: #a1a1aa;
    cursor: pointer;
    padding: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    transition: color 0.15s ease, background 0.15s ease;
  `;
  closeBtn.onmouseenter = () => { closeBtn.style.color = '#fafafa'; closeBtn.style.background = 'rgba(255, 255, 255, 0.08)'; };
  closeBtn.onmouseleave = () => { closeBtn.style.color = '#a1a1aa'; closeBtn.style.background = 'transparent'; };
  header.appendChild(closeBtn);

  const iframeWrapper = document.createElement('div');
  iframeWrapper.style.cssText = `
    flex: 1;
    width: 100%;
    height: 100%;
    position: relative;
    background: #09090b;
    overflow: hidden;
  `;

  const skeleton = document.createElement('div');
  skeleton.style.cssText = `
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    color: #71717a;
    font-size: 12px;
    background: #09090b;
    z-index: 1;
    transition: opacity 0.2s ease;
  `;
  skeleton.innerHTML = `
    <div style="width: 24px; height: 24px; border: 2.5px solid rgba(255, 255, 255, 0.15); border-top-color: #f4f4f5; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
    <span>Connecting to Sovereign Protocol…</span>
  `;

  const iframe = document.createElement('iframe');
  iframe.title = '180 Sovereign Surface';
  iframe.allow = 'clipboard-write; payment; geolocation';
  iframe.style.cssText = `
    width: 100%;
    height: 100%;
    border: none;
    background: #ffffff;
    opacity: 1;
    transition: opacity 0.2s ease;
  `;

  iframeWrapper.appendChild(skeleton);
  iframeWrapper.appendChild(iframe);

  sheet.appendChild(header);
  sheet.appendChild(iframeWrapper);

  root.appendChild(backdrop);
  root.appendChild(sheet);
  document.body.appendChild(root);

  residentInstance = {
    root,
    backdrop,
    sheet,
    header,
    titleText,
    iframeWrapper,
    skeleton,
    iframe,
    closeBtn,
    isLoaded: false,
  };

  return residentInstance;
}

/**
 * Prewarms the 180 resident iframe surface in the background during browser idle time.
 * Preloads the Next.js bundle, React components, and CSS styles so the bottom sheet
 * opens in < 30ms with 60 FPS upon user interaction.
 */
export function prewarm180(options?: { url?: string; authServer?: string; payServer?: string }): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const sheet = getOrCreateResidentSheet();
    const targetUrl = options?.url || (options?.payServer ? `${options.payServer}/checkout/default` : (options?.authServer ? `${options.authServer}/auth/login` : ''));
    if (targetUrl && sheet.iframe.src !== targetUrl) {
      sheet.iframe.src = targetUrl;
      sheet.currentUrl = targetUrl;
      sheet.iframe.onload = () => {
        sheet.isLoaded = true;
        sheet.iframe.style.opacity = '1';
        sheet.skeleton.style.display = 'none';
      };
    }
  } catch (_) {
    // Non-blocking prewarm failure is silently ignored
  }
}

// Proactive idle prewarm: trigger during browser idle time
if (typeof window !== 'undefined') {
  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(() => {
      prewarm180();
    }, { timeout: 3000 });
  } else {
    setTimeout(() => {
      prewarm180();
    }, 1500);
  }
}

function openInBottomSheet<T>(opts: BottomSheetRunnerOptions<T>): Promise<T> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('[180 SDK] Bottom sheet can only be rendered in a browser environment'));
  }

  const resident = getOrCreateResidentSheet();
  const isMobile = isMobileDevice();

  // If there's an active cleanup from a prior invocation, call it
  if (resident.cleanupListeners) {
    resident.cleanupListeners();
    resident.cleanupListeners = undefined;
  }

  // Update title
  if (resident.titleText) {
    resident.titleText.textContent = opts.title;
  }

  // Update iframe URL if changed
  const needsNavigation = resident.iframe.src !== opts.url;
  if (needsNavigation) {
    resident.skeleton.style.display = 'flex';
    resident.skeleton.style.opacity = '1';
    resident.iframe.style.opacity = '1';
    resident.isLoaded = false;
    resident.currentUrl = opts.url;

    const revealIframe = () => {
      resident.isLoaded = true;
      resident.iframe.style.opacity = '1';
      resident.skeleton.style.opacity = '0';
      setTimeout(() => {
        if (resident.isLoaded) resident.skeleton.style.display = 'none';
      }, 200);
    };

    resident.iframe.onload = revealIframe;
    resident.iframe.src = opts.url;

    // Safety fallback: never leave the modal stuck on a black/loading overlay
    setTimeout(() => {
      if (!resident.isLoaded) {
        revealIframe();
      }
    }, 2500);
  } else {
    resident.skeleton.style.display = 'none';
    resident.iframe.style.opacity = '1';
  }

  // Animate in immediately on Frame 1 (< 16ms)
  requestAnimationFrame(() => {
    resident.root.style.pointerEvents = 'auto';
    resident.root.style.opacity = '1';
    resident.backdrop.style.opacity = '1';
    resident.sheet.style.transform = isMobile ? 'translateY(0)' : 'scale(1)';
  });

  return new Promise((resolve, reject) => {
    let isResolved = false;

    const closeSheet = (dismissedByUser = false) => {
      if (resident.cleanupListeners) {
        resident.cleanupListeners();
        resident.cleanupListeners = undefined;
      }

      // Slide down / scale out with 60 FPS CSS transition
      resident.sheet.style.transform = isMobile ? 'translateY(100%)' : 'scale(0.96)';
      resident.backdrop.style.opacity = '0';
      resident.root.style.opacity = '0';
      resident.root.style.pointerEvents = 'none';

      if (dismissedByUser && !isResolved) {
        opts.onCancel?.();
        resolve(opts.onDefaultCancelResult());
      }
    };

    resident.closeBtn.onclick = () => closeSheet(true);
    resident.backdrop.onclick = () => closeSheet(true);

    const messageListener = (event: MessageEvent) => {
      if (!event.data) return;
      let data = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || typeof data !== 'object') return;

      if (data.type === '180_IDENTITY_ERROR' || data.type === '180_AUTH_ERROR' || data.type === '180_PAY_ERROR' || data.type === '180_PAYMENT_ERROR') {
        const errMessage = data.error_description || data.error || data.message || 'Operation failed';
        const err = new Error(errMessage);
        (err as any).data = data;
        opts.onError?.(err);
        closeSheet(true);
        return;
      }
      if (opts.closeTypes && opts.closeTypes.includes(data.type)) {
        closeSheet(true);
        return;
      }
      if (opts.successTypes.includes(data.type)) {
        isResolved = true;
        const result = opts.mapSuccess(data);
        opts.onSuccess?.(result);
        resolve(result);
        closeSheet(false);
      }
    };

    const keydownListener = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSheet(true);
      }
    };

    // Drag to dismiss physics
    let isDragging = false;
    let startY = 0;
    let currentDeltaY = 0;

    const onDragStart = (clientY: number) => {
      isDragging = true;
      startY = clientY;
      currentDeltaY = 0;
      resident.sheet.style.transition = 'none';
      resident.header.style.cursor = 'grabbing';
    };

    const onDragMove = (clientY: number) => {
      if (!isDragging) return;
      const delta = clientY - startY;
      currentDeltaY = delta < 0 ? delta * 0.22 : delta;
      resident.sheet.style.transform = `translateY(${currentDeltaY}px)`;
    };

    const onDragEnd = () => {
      if (!isDragging) return;
      isDragging = false;
      resident.header.style.cursor = 'grab';
      resident.sheet.style.transition = 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1)';
      if (currentDeltaY > 75) {
        closeSheet(true);
      } else {
        resident.sheet.style.transform = 'translateY(0)';
      }
    };

    const touchStartHandler = (e: TouchEvent) => {
      if (e.touches && e.touches[0]) onDragStart(e.touches[0].clientY);
    };
    const touchMoveHandler = (e: TouchEvent) => {
      if (isDragging && e.touches && e.touches[0]) onDragMove(e.touches[0].clientY);
    };
    const touchEndHandler = () => { if (isDragging) onDragEnd(); };

    const mouseDownHandler = (e: MouseEvent) => {
      e.preventDefault();
      onDragStart(e.clientY);
    };
    const mouseMoveHandler = (e: MouseEvent) => {
      if (isDragging) onDragMove(e.clientY);
    };
    const mouseUpHandler = () => { if (isDragging) onDragEnd(); };

    resident.header.addEventListener('touchstart', touchStartHandler, { passive: true });
    window.addEventListener('touchmove', touchMoveHandler, { passive: true });
    window.addEventListener('touchend', touchEndHandler);

    resident.header.addEventListener('mousedown', mouseDownHandler);
    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mouseup', mouseUpHandler);

    window.addEventListener('message', messageListener);
    window.addEventListener('keydown', keydownListener);

    resident.cleanupListeners = () => {
      resident.header.removeEventListener('touchstart', touchStartHandler);
      window.removeEventListener('touchmove', touchMoveHandler);
      window.removeEventListener('touchend', touchEndHandler);
      resident.header.removeEventListener('mousedown', mouseDownHandler);
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mouseup', mouseUpHandler);
      window.removeEventListener('message', messageListener);
      window.removeEventListener('keydown', keydownListener);
    };
  });
}

// ============================================================================
// 3. Core JavaScript Vanilla API: OneEightyIdentity
// ============================================================================

export const OneEightyIdentity = {
  version: '1.0.0',
  JwksVerifier,
  TokenExchangeClient,
  UserInfoClient,
  generatePkcePair,
  preconnect: preconnectAuthServer,
  prefetch: prefetchAppConfig,
  prefetchAppConfig,
  getCachedAppConfig,
  setCachedAppConfig,
  isMobileDevice,
  prewarm: prewarm180,

  /**
   * Opens 180 Identity Sovereign Auth with the configured UX mode (bottom_sheet, popup, or fullscreen/redirect)
   */
  openAuth(options: OpenAuthOptions): Promise<AuthResponse> {
    const clientId =
      options.clientId ||
      (typeof window !== 'undefined' && (window as any).__180_CLIENT_ID) ||
      (typeof process !== 'undefined' ? (process.env?.NEXT_PUBLIC_CORE_CLIENT_ID || process.env?.NEXT_PUBLIC_180_CLIENT_ID || process.env?.NEXT_PUBLIC_IDENTITY_CLIENT_ID) : undefined) ||
      DEFAULT_PLATFORM_CLIENT_ID;

    const env = resolveEnvironmentMode(options.environment);
    const authServer = getAuthServerUrl(options.authServerUrl, env);
    preconnectAuthServer(authServer);
    const redirectUri = options.redirectUri || (typeof window !== 'undefined' ? window.location.origin + '/oauth/callback' : '');
    const scope = options.scope || 'openid identity:read identity:email';
    const state = options.state || Math.random().toString(36).substring(2, 15);
    const responseType = options.responseType || 'code';

    // Always use adaptive in-DOM bottom sheet (bottom sheet on mobile, centered modal card on desktop)
    const cachedConfig = getCachedAppConfig(clientId);
    let authUrl = `${authServer}/auth/login?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}&state=${encodeURIComponent(state)}&response_type=${encodeURIComponent(responseType)}&ux_mode=bottom_sheet&env=${encodeURIComponent(env)}&app=auth`;
    if (cachedConfig) {
      if (cachedConfig.name) authUrl += `&appName=${encodeURIComponent(cachedConfig.name)}`;
      if (cachedConfig.logoUrl && !cachedConfig.logoUrl.startsWith('data:') && cachedConfig.logoUrl.length < 500) {
        authUrl += `&appLogo=${encodeURIComponent(cachedConfig.logoUrl)}`;
      }
      if (cachedConfig.enableGoogleAuth !== undefined) authUrl += `&google=${cachedConfig.enableGoogleAuth ? '1' : '0'}`;
      if (cachedConfig.enableLinkedInAuth !== undefined) authUrl += `&linkedin=${cachedConfig.enableLinkedInAuth ? '1' : '0'}`;
      if (cachedConfig.enableGitHubAuth !== undefined) authUrl += `&github=${cachedConfig.enableGitHubAuth ? '1' : '0'}`;
      if (cachedConfig.enableEmailAuth !== undefined) authUrl += `&email=${cachedConfig.enableEmailAuth ? '1' : '0'}`;
    }

    return openInBottomSheet<AuthResponse>({
      url: authUrl,
      title: '180 Sovereign Identity',
      successTypes: ['180_IDENTITY_SUCCESS', '180_AUTH_SUCCESS'],
      closeTypes: ['180_IDENTITY_CLOSE'],
      mapSuccess: (data) => {
        const bestToken = data.authToken || data.accessToken || data.token || null;
        const result: AuthResponse = {
          code: data.code,
          state: data.state || state,
          token: bestToken,
          id_token: data.id_token || null,
          user: data.user || null,
        };
        if (typeof window !== 'undefined') {
          try {
            if (bestToken) {
              localStorage.setItem('platform_auth_token', bestToken);
              localStorage.setItem('token', bestToken);
              const isProd = window.location.protocol === 'https:';
              const isCore = window.location.hostname.endsWith('180core.cloud');
              const domainAttr = isCore ? '; domain=.180core.cloud' : '';
              const secureAttr = isProd ? '; Secure' : '';
              document.cookie = `platform_auth_token=${bestToken}; path=/; max-age=604800; SameSite=Lax${secureAttr}${domainAttr}`;
            }
            if (result.user) {
              localStorage.setItem('user', JSON.stringify(result.user));
            }
          } catch (_) {}
        }
        return result;
      },
      onSuccess: options.onSuccess,
      onError: options.onError,
      onCancel: options.onCancel,
      onDefaultCancelResult: () => ({
        code: '',
        state,
        token: null,
        id_token: null,
        user: null,
      }),
    });
  },

  /**
   * Opens 180 Identity Dynamic Sovereign Auth in an adaptive in-DOM sheet
   */
  openPopup(options: OpenPopupOptions): Promise<AuthResponse> {
    return OneEightyIdentity.openAuth(options);
  },

  /**
   * Opens 180 Identity directly in an in-DOM slide-up bottom sheet
   */
  openBottomSheet(options: OpenPopupOptions): Promise<AuthResponse> {
    return OneEightyIdentity.openAuth(options);
  },

  /**
   * Cryptographically verifies an RS256 OpenID Connect ID Token using public JWKS keyring
   */
  async verifyIdToken(idToken: string, expectedAudience?: string) {
    const verifier = new JwksVerifier();
    return verifier.verifyToken(idToken, expectedAudience);
  },

  /**
   * Plain Vanilla DOM Button Renderer
   */
  renderButton(target: HTMLElement | string, options: RenderButtonOptions): void {
    const element = typeof target === 'string' ? document.getElementById(target) : target;
    if (!element) {
      throw new Error('[180 Identity] Target element not found');
    }

    injectShimmerCSS();

    const text = options.text || 'Continue with 180 Profile';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'one-eighty-identity-button one-eighty-btn-clean identity-btn-shimmer';
    btn.style.cssText = `
      position: relative;
      display: flex;
      align-items: center;
      gap: 11px;
      width: 100%;
      min-height: 44px;
      padding: 7px 13px;
      border-radius: 14px;
      border: 1.5px solid transparent;
      background: linear-gradient(#ffffff, #ffffff) padding-box,
                  linear-gradient(135deg, #2563eb, #4f46e5, #3b82f6, #1d4ed8) border-box;
      background-size: 100% 100%, 250% 250%;
      animation: identity-border-flow 4s ease infinite;
      box-shadow: 0 2px 8px -1px rgba(37, 99, 235, 0.15), 0 1px 3px rgba(0, 0, 0, 0.04);
      cursor: pointer;
      outline: none;
      user-select: none;
      overflow: hidden;
      box-sizing: border-box;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      font-family: 'Satoshi', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      text-decoration: none;
    `;

    // Brand mark badge with Black Capricorn icon
    const iconBadge = document.createElement('div');
    iconBadge.style.cssText = `
      position: relative;
      flex-shrink: 0;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease;
    `;

    const img = document.createElement('img');
    img.src = '/black icon.svg';
    img.alt = '180 Profile';
    img.style.cssText = 'width: 17px; height: 17px; object-fit: contain;';
    img.onerror = () => {
      img.onerror = null;
      img.src = '/black-icon.svg';
    };
    iconBadge.appendChild(img);

    // Live pulsing green dot
    const dotWrapper = document.createElement('span');
    dotWrapper.style.cssText = 'position: absolute; top: -1.5px; right: -1.5px; width: 7px; height: 7px; display: flex;';
    dotWrapper.innerHTML = `
      <span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background: #10b981; opacity: 0.7; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
      <span style="position: relative; width: 7px; height: 7px; border-radius: 50%; background: #10b981; border: 1px solid #ffffff;"></span>
    `;
    iconBadge.appendChild(dotWrapper);

    // Text container
    const textWrap = document.createElement('div');
    textWrap.style.cssText = 'flex: 1; text-align: left; min-width: 0;';

    const title = document.createElement('div');
    title.style.cssText = 'font-size: 12.5px; font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; color: #0f172a;';
    title.innerText = text;

    textWrap.appendChild(title);

    if (options.subtitle) {
      const subtitle = document.createElement('div');
      subtitle.style.cssText = 'font-size: 9.5px; font-weight: 500; margin-top: 1px; line-height: 1.2; color: #64748b;';
      subtitle.innerText = options.subtitle;
      textWrap.appendChild(subtitle);
    }

    // Arrow
    const arrow = document.createElement('div');
    arrow.style.cssText = `
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #f8fafc;
      color: #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s ease;
    `;
    arrow.innerHTML = '<svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/></svg>';

    btn.appendChild(iconBadge);
    btn.appendChild(textWrap);
    btn.appendChild(arrow);

    btn.onmouseenter = () => {
      btn.style.transform = 'translateY(-1px)';
      btn.style.boxShadow = '0 6px 18px -2px rgba(37, 99, 235, 0.25), 0 2px 6px rgba(0, 0, 0, 0.06)';
      iconBadge.style.transform = 'scale(1.05)';
      arrow.style.background = '#eff6ff';
      arrow.style.color = '#2563eb';
    };

    btn.onmouseleave = () => {
      btn.style.transform = 'none';
      btn.style.boxShadow = '0 2px 8px -1px rgba(37, 99, 235, 0.15), 0 1px 3px rgba(0, 0, 0, 0.04)';
      iconBadge.style.transform = 'none';
      arrow.style.background = '#f8fafc';
      arrow.style.color = '#94a3b8';
    };

    btn.onclick = () => {
      OneEightyIdentity.openPopup(options);
    };

    element.innerHTML = '';
    element.appendChild(btn);
  },

  /**
   * Universal Sign-In alias (opens auth in adaptive presentation)
   */
  signIn(options?: OpenAuthOptions): Promise<AuthResponse> {
    return OneEightyIdentity.openAuth(options || { clientId: '180-core' });
  },

  /**
   * Modal alias for backward compatibility
   */
  openAuthModal(options?: OpenAuthOptions): Promise<AuthResponse> {
    return OneEightyIdentity.openAuth(options || { clientId: '180-core' });
  },

  /**
   * Sovereign Sign Out
   */
  signOut(): void {
    if (typeof window !== 'undefined') {
      try {
        const keysToRemove = [
          'platform_auth_token',
          'platform_refresh_token',
          'auth_token',
          'token',
          'accessToken',
          'access_token',
          'id_token',
          '180_access_token',
          '180_refresh_token',
          '180_id_token',
          'user',
          '180_user',
          'platform_user',
          'user_profile',
          'developer_profile',
        ];
        for (const k of keysToRemove) {
          try { localStorage.removeItem(k); } catch (_) {}
          try { sessionStorage.removeItem(k); } catch (_) {}
        }

        const host = window.location.hostname;
        const hostParts = host.split('.');
        const domainsToClear: (string | undefined)[] = [undefined, host, `.${host}`];
        if (hostParts.length >= 2) {
          const root2 = hostParts.slice(-2).join('.');
          domainsToClear.push(root2, `.${root2}`);
        }
        domainsToClear.push('180core.cloud', '.180core.cloud');
        const uniqueDomains = Array.from(new Set(domainsToClear));

        const cookieNames = [
          'platform_auth_token',
          'platform_refresh_token',
          'auth_token',
          'token',
          'accessToken',
          'access_token',
          '180_access_token',
          'session',
          '180_session',
        ];

        for (const name of cookieNames) {
          for (const dom of uniqueDomains) {
            const domainAttr = dom ? `; domain=${dom}` : '';
            document.cookie = `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${domainAttr}`;
            document.cookie = `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=None; Secure${domainAttr}`;
          }
        }

        try {
          window.dispatchEvent(new Event('180_SIGNOUT'));
        } catch (_) {}

        try {
          if (typeof BroadcastChannel !== 'undefined') {
            const channel = new BroadcastChannel('180_auth_sync');
            channel.postMessage({ type: '180_SIGNOUT' });
            channel.close();
          }
        } catch (_) {}
      } catch (_) {}
    }
  },

  /**
   * Retrieves active authenticated user
   */
  getUser(): any | null {
    if (typeof window === 'undefined') return null;
    try {
      const u = localStorage.getItem('180_user') || localStorage.getItem('user');
      return u ? JSON.parse(u) : null;
    } catch (_) {
      return null;
    }
  },

  /**
   * Retrieves active access token
   */
  getAccessToken(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem('180_access_token') || localStorage.getItem('platform_auth_token') || localStorage.getItem('token') || null;
    } catch (_) {
      return null;
    }
  },

  resolveEnvironmentMode,
  generateReferenceCode,
};

// Automatic cross-window / cross-app real-time revocation sync
if (typeof window !== 'undefined') {
  try {
    const handleRevoked = (revokedClientId?: string) => {
      if (!revokedClientId) return;
      const currentClientId =
        (window as any).__180_CLIENT_ID ||
        (typeof process !== 'undefined' ? (process.env?.NEXT_PUBLIC_180_CLIENT_ID || process.env?.NEXT_PUBLIC_IDENTITY_CLIENT_ID) : undefined) ||
        '';

      const normRevoked = revokedClientId.toLowerCase().trim();
      const normCurrent = (currentClientId || '').toLowerCase().trim();

      const isCurrentApp =
        normCurrent &&
        (normCurrent === normRevoked ||
          (normRevoked.includes('social') && normCurrent.includes('social')) ||
          (normRevoked.includes('developer') && normCurrent.includes('developer')) ||
          (normRevoked.includes('workspace') && normCurrent.includes('workspace')));

      if (isCurrentApp) {
        OneEightyIdentity.signOut();
        window.dispatchEvent(new Event('180_SIGNOUT'));
        window.dispatchEvent(new CustomEvent('180_SESSION_REVOKED', { detail: { clientId: revokedClientId } }));
        if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
          window.location.reload();
        }
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('180_auth_sync');
      channel.onmessage = (ev) => {
        if (ev.data?.type === 'APP_REVOKED') {
          handleRevoked(ev.data.clientId);
        }
      };
    }

    window.addEventListener('storage', (ev) => {
      if (ev.key === '180_revoked_app_event' && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue);
          handleRevoked(parsed.clientId);
        } catch (_) {}
      }
    });
  } catch (_) {}
}

// ============================================================================
// 4. Core JavaScript Vanilla API: OneEightyPay
// ============================================================================

export const OneEightyPay = {
  version: '1.0.0',
  resolveEnvironmentMode,
  generateReferenceCode,
  prewarm: prewarm180,

  /**
   * Opens 180 Profile Sovereign Checkout with the configured UX mode (bottom_sheet, popup, or full_page/redirect)
   */
  checkout(options: CheckoutOptions): Promise<CheckoutResponse> {
    const env = resolveEnvironmentMode(options.environment);
    const isSandboxOpt = Boolean(
      options.description?.toLowerCase().includes('sandbox') ||
      options.description?.toLowerCase().includes('demo') ||
      options.title?.toLowerCase().includes('sandbox') ||
      options.title?.toLowerCase().includes('demo') ||
      env !== 'production'
    );
    const sessionId = options.sessionId || (
      isSandboxOpt
        ? `sess_sandbox_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`
        : `sess_${Math.random().toString(36).substring(2, 12)}_${Date.now()}`
    );
    const payServer = getPayServerUrl(options.checkoutServerUrl || options.payServerUrl, env);
    const returnUrl = options.returnUrl || (options as any).return_url;
    const cancelUrl = options.cancelUrl || (options as any).cancel_url;
    const customerEmail = options.customerEmail || (options as any).customer_email || (options as any).email;
    const customerPhone = options.customerPhone || (options as any).customer_phone || (options as any).phone;
    const coupon = options.couponCode || (options as any).coupon_code || (options as any).coupon;
    const appId = options.appId || (options as any).app_id;

    const query = [
      (options.amount !== undefined && options.amount !== null) ? `amount=${encodeURIComponent(options.amount)}` : '',
      options.currency ? `currency=${encodeURIComponent(options.currency.toUpperCase())}` : 'currency=USD',
      options.title ? `title=${encodeURIComponent(options.title)}` : '',
      options.description ? `description=${encodeURIComponent(options.description)}` : '',
      coupon ? `coupon=${encodeURIComponent(coupon)}` : '',
      coupon ? `couponCode=${encodeURIComponent(coupon)}` : '',
      returnUrl ? `returnUrl=${encodeURIComponent(returnUrl)}` : '',
      returnUrl ? `return_url=${encodeURIComponent(returnUrl)}` : '',
      cancelUrl ? `cancelUrl=${encodeURIComponent(cancelUrl)}` : '',
      cancelUrl ? `cancel_url=${encodeURIComponent(cancelUrl)}` : '',
      customerEmail ? `customerEmail=${encodeURIComponent(customerEmail)}` : '',
      customerEmail ? `customer_email=${encodeURIComponent(customerEmail)}` : '',
      customerPhone ? `customerPhone=${encodeURIComponent(customerPhone)}` : '',
      options.clientId ? `client_id=${encodeURIComponent(options.clientId)}` : '',
      options.clientId ? `clientId=${encodeURIComponent(options.clientId)}` : '',
      appId ? `appId=${encodeURIComponent(appId)}` : '',
      appId ? `app_id=${encodeURIComponent(appId)}` : '',
      options.appName ? `appName=${encodeURIComponent(options.appName)}` : '',
      options.orderId ? `order_id=${encodeURIComponent(options.orderId)}` : '',
      options.orderId ? `orderId=${encodeURIComponent(options.orderId)}` : '',
      options.metadata ? `metadata=${encodeURIComponent(typeof options.metadata === 'string' ? options.metadata : JSON.stringify(options.metadata))}` : '',
      'app=pay',
      'ux_mode=bottom_sheet',
      `env=${encodeURIComponent(env)}`,
    ].filter(Boolean).join('&');

    const checkoutUrl = `${payServer}/checkout/${encodeURIComponent(sessionId)}${query ? `?${query}` : ''}`;

    // Always use adaptive in-DOM bottom sheet (bottom sheet on mobile, centered modal card on desktop)
    return openInBottomSheet<CheckoutResponse>({
      url: checkoutUrl,
      title: options.title || 'Secure Payment',
      successTypes: ['180_PAYMENT_SUCCESS', '180_PAY_SUCCESS'],
      closeTypes: ['180_PAYMENT_CLOSE', '180_PAY_CLOSE', '180_IDENTITY_CLOSE', '180_MODAL_CLOSE'],
      mapSuccess: (data) => ({
        sessionId: data.sessionId || sessionId,
        transactionId: data.transactionId,
        amount: data.amount ?? options.amount,
        currency: data.currency || options.currency,
        isFree: Boolean(data.isFree),
      }),
      onSuccess: options.onSuccess,
      onError: options.onError,
      onCancel: options.onCancel,
      onDefaultCancelResult: () => ({
        sessionId,
        transactionId: undefined,
        amount: options.amount,
        currency: options.currency,
        isFree: false,
      }),
    });
  },

  /**
   * Opens 180 Profile Sovereign Checkout in an adaptive in-DOM sheet (bottom sheet on mobile, modal on desktop)
   */
  openPopup(options: CheckoutOptions): Promise<CheckoutResponse> {
    return OneEightyPay.checkout(options);
  },

  /**
   * Opens 180 Profile Sovereign Checkout directly in an in-DOM slide-up bottom sheet
   */
  openBottomSheet(options: CheckoutOptions): Promise<CheckoutResponse> {
    return OneEightyPay.checkout(options);
  },

  /**
   * Opens 180 Pay Sovereign Checkout in an in-DOM sheet
   */
  openFullPage(options: CheckoutOptions): Promise<CheckoutResponse> {
    return OneEightyPay.checkout(options);
  },

  /**
   * Opens 180 Pay Sovereign Subscription Manager in a slide-up bottom sheet
   * Enables user to review subscription, next billing date, and cancel with dual-mandate revocation
   */
  manageSubscription(options: ManageSubscriptionOptions): Promise<{ cancelled: boolean; subscriptionId: string }> {
    const payServer = getPayServerUrl(options.checkoutServerUrl);
    const url = `${payServer}/checkout/manage-subscription/${encodeURIComponent(options.subscriptionId)}`;

    return openInBottomSheet<{ cancelled: boolean; subscriptionId: string }>({
      url,
      title: 'Manage 180 Pay Subscription',
      successTypes: ['180_SUBSCRIPTION_CANCELLED'],
      closeTypes: ['180_SUBSCRIPTION_CLOSE'],
      mapSuccess: (data) => {
        options.onCancelled?.(data);
        return { cancelled: true, subscriptionId: data.subscriptionId || options.subscriptionId };
      },
      onSuccess: (res) => options.onCancelled?.(res),
      onError: options.onError,
      onCancel: () => {
        options.onClose?.();
      },
      onDefaultCancelResult: () => ({
        cancelled: false,
        subscriptionId: options.subscriptionId,
      }),
    });
  },

  /**
   * Alias for manageSubscription
   */
  openSubscriptionManager(options: ManageSubscriptionOptions): Promise<{ cancelled: boolean; subscriptionId: string }> {
    return OneEightyPay.manageSubscription(options);
  },


  /**
   * Webhook HMAC Verification Helper
   */
  webhooks: {
    constructEvent<T = any>(
      rawBody: string | Buffer | any,
      signature: string,
      secret: string,
      timestamp?: string | number
    ): T {
      const isValid = verifyWebhookSignature({
        rawBody,
        signature,
        secret,
        timestamp,
      });
      if (!isValid) {
        throw new Error('[180 Pay Webhook Verification] Cryptographic signature mismatch or expired replay window.');
      }
      const bodyString = Buffer.isBuffer(rawBody)
        ? rawBody.toString('utf8')
        : typeof rawBody === 'string'
          ? rawBody
          : JSON.stringify(rawBody);
      return JSON.parse(bodyString);
    },
    verifySignature(options: VerifyWebhookOptions): boolean {
      return verifyWebhookSignature(options);
    },
    createMiddleware(options: {
      secret: string;
      toleranceSeconds?: number;
      onEvent: (event: any, req: any, res: any) => Promise<void> | void;
      onError?: (err: Error, req: any, res: any) => void;
    }) {
      return async (req: any, res: any) => {
        try {
          const rawBody = req.body;
          const signature = (req.headers['x-180-signature'] || req.headers['X-180-Signature']) as string;
          const timestamp = (req.headers['x-180-timestamp'] || req.headers['X-180-Timestamp']) as string;
          const event = OneEightyPay.webhooks.constructEvent(rawBody, signature, options.secret, timestamp);
          await options.onEvent(event, req, res);
          if (!res.headersSent) {
            res.status(200).json({ received: true });
          }
        } catch (err: any) {
          if (options.onError) {
            options.onError(err, req, res);
          } else {
            res.status(401).json({ error: err.message });
          }
        }
      };
    }
  }
};

export interface VerifyWebhookOptions {
  payload?: string | Buffer | any;
  rawBody?: string | Buffer | any;
  signature?: string;
  timestamp?: string | number;
  headers?: Record<string, any>;
  secret: string;
  toleranceSeconds?: number;
}

export function verifyWebhookSignature(options: VerifyWebhookOptions): boolean {
  return Sovereign180Pay.verifyWebhookSignature({
    rawBody: options.rawBody !== undefined ? options.rawBody : options.payload,
    signature: options.signature,
    timestamp: options.timestamp,
    headers: options.headers,
    secret: options.secret,
    toleranceSeconds: options.toleranceSeconds,
  });
}

// ============================================================================
// 4B. 180 Verify: KYC documents, bank account & face match drop-in
// ============================================================================

/**
 * Options for `OneEightyVerify.launch()` / `use180Verify()` / `<OneEightyVerify />`.
 *
 * ⚠️ SECURITY: `onSuccess` only receives `{ sessionId, status }` and is NOT proof of
 * verification (anything in the browser can be forged). Send `sessionId` to your backend
 * and call `fetchVerificationResult()` from `@workspace/identity-sdk/verify-server` to get
 * the signed result and the verified profile.
 */
export interface OneEightyVerifyOptions {
  /** Your 180 Core app client id. Falls back to `window.__180_CLIENT_ID` / `NEXT_PUBLIC_180_CLIENT_ID`. */
  clientId?: string;
  documents: VerifyDocumentType[];
  strictNameMatching?: boolean;
  /** 180 Core API base URL. Defaults to the same backend resolution used by 180 Identity. */
  apiBaseUrl?: string;
  environment?: EnvironmentMode;
  /** Sheet / modal title. */
  title?: string;
  /** APPROVED or MANUAL_REVIEW. NOT proof — verify server-side. */
  onSuccess?: (result: VerifyClientResult) => void;
  /** Errors, including REJECTED → `{ code: 'VERIFICATION_REJECTED' }`. */
  onError?: (error: VerifyClientError) => void;
  /** Surface dismissed without completing. */
  onClose?: () => void;
}

const resolveVerifyClientId = (clientId?: string): string =>
  clientId ||
  (typeof window !== 'undefined' && (window as any).__180_CLIENT_ID) ||
  (typeof process !== 'undefined' ? (process.env?.NEXT_PUBLIC_CORE_CLIENT_ID || process.env?.NEXT_PUBLIC_180_CLIENT_ID) : undefined) ||
  '';

/**
 * Starts a 180 Verify session and opens the hosted flow in an adaptive surface
 * (80vh bottom sheet on mobile, centered modal on desktop). Returns a controller with
 * `promise` (resolves `{ sessionId, status }` or `null`) and `close()`.
 */
export function launchOneEightyVerify(options: OneEightyVerifyOptions): VerifyController {
  return startVerification({
    clientId: resolveVerifyClientId(options.clientId),
    documents: options.documents,
    strictNameMatching: options.strictNameMatching,
    apiBaseUrl: getAuthApiServerUrl(options.apiBaseUrl, options.environment),
    title: options.title || '180 Verify',
    onSuccess: options.onSuccess,
    onError: options.onError,
    onClose: options.onClose,
  });
}

/** Vanilla API surface, attached as statics to the `<OneEightyVerify />` component. */
const OneEightyVerifyApi = {
  version: '1.0.0',
  /** Promise-based launch. Resolves `{ sessionId, status }` (NOT proof) or `null`. */
  launch(options: OneEightyVerifyOptions): Promise<VerifyClientResult | null> {
    return launchOneEightyVerify(options).promise;
  },
  /** Like `launch` but returns the controller (with `close()`). */
  start: launchOneEightyVerify,
};

// ============================================================================
// 5. Universal React Hooks: use180Identity & use180Pay
// ============================================================================

export function use180Identity(defaultClientId?: string) {
  const [isOpeningIdentity, setIsOpeningIdentity] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const id =
      defaultClientId ||
      (typeof window !== 'undefined' && (window as any).__180_CLIENT_ID) ||
      (typeof process !== 'undefined' ? (process.env?.NEXT_PUBLIC_CORE_CLIENT_ID || process.env?.NEXT_PUBLIC_180_CLIENT_ID || process.env?.NEXT_PUBLIC_IDENTITY_CLIENT_ID) : undefined) ||
      DEFAULT_PLATFORM_CLIENT_ID;
    if (id) {
      prefetchAppConfig(id).catch(() => {});
    }
  }, [defaultClientId]);

  const launch180Identity = useCallback(
    async (options?: Partial<OpenPopupOptions> | ((response?: any) => void)) => {
      setIsOpeningIdentity(true);
      try {
        const opts: Partial<OpenPopupOptions> =
          typeof options === 'function' ? { onSuccess: options } : options || {};
        const clientId =
          opts.clientId ||
          defaultClientId ||
          (typeof window !== 'undefined' && (window as any).__180_CLIENT_ID) ||
          (typeof process !== 'undefined' ? (process.env?.NEXT_PUBLIC_CORE_CLIENT_ID || process.env?.NEXT_PUBLIC_180_CLIENT_ID || process.env?.NEXT_PUBLIC_IDENTITY_CLIENT_ID) : undefined) ||
          DEFAULT_PLATFORM_CLIENT_ID;

        const res = await OneEightyIdentity.openAuth({
          clientId,
          ...opts,
        });

        if (res && res.token) {
          setIsOpeningIdentity(false);
          setIsProcessing(true);
        } else {
          setIsOpeningIdentity(false);
          setIsProcessing(false);
        }
        return res;
      } catch (err: any) {
        console.error('[180 Identity] Launch error:', err);
        setIsOpeningIdentity(false);
        setIsProcessing(false);
        return null;
      }
    },
    [defaultClientId]
  );

  return {
    launch180Identity,
    isOpeningIdentity,
    isProcessing,
    setIsProcessing,
    isLoading: isOpeningIdentity || isProcessing,
  };
}

export function use180Pay() {
  const [isOpeningPay, setIsOpeningPay] = useState(false);

  const launch180Pay = useCallback(
    async (options: CheckoutOptions) => {
      setIsOpeningPay(true);
      try {
        const res = await OneEightyPay.checkout(options);
        return res;
      } catch (err: any) {
        return null;
      } finally {
        setIsOpeningPay(false);
      }
    },
    []
  );

  return {
    launch180Pay,
    isOpeningPay,
    isLoading: isOpeningPay,
  };
}

export type Use180VerifyOptions = OneEightyVerifyOptions & {
  onSuccess: (result: VerifyClientResult) => void;
  onError: (error: VerifyClientError) => void;
};

/**
 * React hook for 180 Verify.
 *
 * ```tsx
 * const { launchVerification, isVerifying } = use180Verify({
 *   clientId: '180_client_...',
 *   documents: ['PAN', 'DRIVING_LICENSE', 'BANK_ACCOUNT', 'FACE_MATCH'],
 *   strictNameMatching: true,
 *   onSuccess: ({ sessionId, status }) => fetch('/api/kyc/confirm', { method: 'POST', body: JSON.stringify({ sessionId }) }),
 *   onError: (err) => console.error(err.code, err.message),
 * });
 * ```
 *
 * ⚠️ `onSuccess` is NOT proof of verification and never contains the verified profile.
 * Your server must call `fetchVerificationResult({ sessionId, clientId, clientSecret })`.
 *
 * The latest callbacks are always used (no need to memoize options). The surface is closed
 * silently when the component unmounts.
 */
export function use180Verify(options: Use180VerifyOptions) {
  const [isVerifying, setIsVerifying] = useState(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const controllerRef = useRef<VerifyController | null>(null);

  useEffect(() => {
    return () => {
      const ctrl = controllerRef.current;
      controllerRef.current = null;
      ctrl?.close({ silent: true });
    };
  }, []);

  const launchVerification = useCallback((): Promise<VerifyClientResult | null> => {
    if (controllerRef.current) return controllerRef.current.promise;
    const opts = optionsRef.current;
    setIsVerifying(true);
    const ctrl = launchOneEightyVerify({
      ...opts,
      onSuccess: (result) => optionsRef.current.onSuccess?.(result),
      onError: (error) => optionsRef.current.onError?.(error),
      onClose: () => optionsRef.current.onClose?.(),
    });
    controllerRef.current = ctrl;
    ctrl.promise.then(() => {
      if (controllerRef.current === ctrl) {
        controllerRef.current = null;
        setIsVerifying(false);
      }
    });
    return ctrl.promise;
  }, []);

  const close = useCallback(() => {
    controllerRef.current?.close();
  }, []);

  return { launchVerification, isVerifying, close };
}

// ============================================================================
// 6. Universal React Component: OneEightyIdentityButton (like GoogleLogin)
// ============================================================================

export interface OneEightyIdentityButtonProps {
  clientId?: string;
  redirectUri?: string;
  scope?: string;
  state?: string;
  /** Visual theme for the button.
   *  - `'light'` — White background, subtle border (default for light pages)
   *  - `'dark'` — Dark zinc background, subtle border
   *  - `'obsidian'` — Deep black background with gradient accent border
   *  - `'gradient'` — Full gradient wrapper (marketing / hero sections)
   */
  theme?: 'obsidian' | 'dark' | 'light' | 'gradient';
  /** Primary CTA label */
  text?: string;
  /** Secondary description line beneath the CTA */
  subtitle?: string;
  /** Label while popup is active */
  loadingText?: string;
  /** Label after popup closes while parent authenticates/redirects */
  processingText?: string;
  /** Additional Tailwind classes on the outer wrapper */
  className?: string;
  onSuccess?: (res: AuthResponse) => void | Promise<void>;
  onError?: (err: Error) => void;
  onCancel?: () => void;
  disabled?: boolean;
  /** UX mode to open auth: 'popup' | 'bottom_sheet' | 'fullscreen' | 'redirect' | 'auto' */
  uxMode?: AuthUxMode;
  /** Manually control the processing / logging-in state */
  isProcessing?: boolean;
}

/* ── Inline SVG Icons (zero external deps) ────────────────────────────────── */

const ChevronRightIcon = ({ className = '' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
  </svg>
);

const LoadingSpinner = ({ className = '' }: { className?: string }) => (
  <svg className={`animate-spin ${className}`} fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
  </svg>
);

/* ── Shimmer & Border Flow CSS (injected once) ────────────────────────────── */

const SHIMMER_STYLE_ID = '__180_identity_shimmer__';

const injectShimmerCSS = () => {
  if (typeof document === 'undefined') return;
  if (document.getElementById(SHIMMER_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = SHIMMER_STYLE_ID;
  style.textContent = `
    @keyframes identity-border-flow {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    @keyframes identity-shimmer {
      0% { transform: translateX(-150%) skewX(-15deg); }
      100% { transform: translateX(250%) skewX(-15deg); }
    }
    @keyframes identity-pulse-glow {
      0%, 100% { box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.25), 0 4px 14px -1px rgba(37, 99, 235, 0.25); }
      50% { box-shadow: 0 0 0 4.5px rgba(37, 99, 235, 0.45), 0 6px 22px 0px rgba(37, 99, 235, 0.35); }
    }
    .identity-btn-shimmer::before {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(
        90deg,
        transparent 0%,
        rgba(37,99,235,0.04) 25%,
        rgba(59,130,246,0.12) 50%,
        rgba(37,99,235,0.04) 75%,
        transparent 100%
      );
      animation: identity-shimmer 2.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      pointer-events: none;
      border-radius: inherit;
    }
    .identity-processing-active {
      animation: identity-border-flow 2s ease infinite, identity-pulse-glow 2s ease-in-out infinite !important;
    }
  `;
  document.head.appendChild(style);
};

if (typeof window !== 'undefined') {
  injectShimmerCSS();
}

export const OneEightyIdentityButton: React.FC<OneEightyIdentityButtonProps> = ({
  clientId = (typeof process !== 'undefined' ? (process.env?.NEXT_PUBLIC_180_CLIENT_ID || process.env?.NEXT_PUBLIC_IDENTITY_CLIENT_ID) : undefined) || '',
  redirectUri,
  scope,
  state,
  theme = 'obsidian',
  text = 'Continue with 180 Profile',
  subtitle,
  loadingText = 'Opening 180 Profile…',
  processingText = 'Logging into 180 Core…',
  className = '',
  onSuccess,
  onError,
  onCancel,
  disabled = false,
  uxMode,
  isProcessing: controlledProcessing,
}) => {
  const [internalProcessing, setInternalProcessing] = useState(false);
  const { launch180Identity, isOpeningIdentity, isProcessing: hookProcessing, setIsProcessing } = use180Identity();

  const isProcessing = controlledProcessing !== undefined ? controlledProcessing : (internalProcessing || hookProcessing);
  const isBusy = isOpeningIdentity || isProcessing;

  const handleClick = async () => {
    if (isBusy) return;
    try {
      await launch180Identity({
        clientId,
        redirectUri,
        scope,
        state,
        uxMode,
        onSuccess: async (res) => {
          setInternalProcessing(true);
          setIsProcessing(true);
          try {
            if (onSuccess) {
              await onSuccess(res);
            }
          } catch (e: any) {
            setInternalProcessing(false);
            setIsProcessing(false);
            onError?.(e);
          }
        },
        onError: (err) => {
          setInternalProcessing(false);
          setIsProcessing(false);
          onError?.(err);
        },
        onCancel: () => {
          setInternalProcessing(false);
          setIsProcessing(false);
          onCancel?.();
        },
      });
    } catch (err: any) {
      setInternalProcessing(false);
      setIsProcessing(false);
      onError?.(err);
    }
  };

  React.useEffect(() => {
    injectShimmerCSS();
  }, []);

  return (
    <button
      type="button"
      disabled={disabled || isBusy}
      onClick={handleClick}
      className={`
        identity-btn-shimmer
        w-full group relative
        flex items-center gap-3
        min-h-[44px]
        px-3.5 py-1.5
        rounded-2xl
        shadow-sm hover:shadow-md hover:shadow-blue-500/20
        transition-all duration-200 ease-out
        hover:scale-[1.006] active:scale-[0.99]
        disabled:opacity-90 disabled:cursor-wait
        cursor-pointer select-none overflow-hidden
        ${isBusy ? 'identity-processing-active' : ''}
        ${className}
      `}
      style={{
        border: '1.5px solid transparent',
        background: 'linear-gradient(#ffffff, #ffffff) padding-box, linear-gradient(135deg, #2563eb, #4f46e5, #3b82f6, #1d4ed8) border-box',
        backgroundSize: '100% 100%, 250% 250%',
        animation: isBusy ? undefined : 'identity-border-flow 4s ease infinite',
        boxShadow: isBusy
          ? '0 0 0 2px rgba(37, 99, 235, 0.25), 0 4px 14px -1px rgba(37, 99, 235, 0.25)'
          : '0 2px 8px -1px rgba(37, 99, 235, 0.15), 0 1px 3px rgba(0, 0, 0, 0.04)',
      }}
    >
      {/* ── Black Capricorn Logo Mark ─────────────────────────────── */}
      <div className={`
        relative shrink-0 w-7 h-7 rounded-lg
        border transition-all duration-200
        flex items-center justify-center
        ${isBusy 
          ? 'bg-blue-50/80 border-blue-200 shadow-sm shadow-blue-500/10' 
          : 'bg-slate-50 border-slate-200/70 group-hover:scale-105'
        }
      `}>
        <img
          src="/black icon.svg"
          alt="180 Profile"
          className="w-4 h-4 object-contain"
          onError={(e) => {
            const target = e.currentTarget as HTMLImageElement;
            target.onerror = null;
            if (!target.src.includes('black-icon')) {
              target.src = '/black-icon.svg';
            }
          }}
        />
        {/* Live Status Dot */}
        {!isBusy && (
          <span className="absolute -top-1 -right-1 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-70" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 border border-white" />
          </span>
        )}
      </div>

      {/* ── Text Content ────────────────────────────────────────────── */}
      <div className="flex-1 text-left min-w-0">
        <div className="text-[13px] font-bold leading-tight tracking-[-0.01em] text-gray-900 flex items-center gap-1.5">
          {isProcessing ? (
            <span className="text-blue-900">{processingText}</span>
          ) : isOpeningIdentity ? (
            <span className="text-blue-900">{loadingText}</span>
          ) : (
            text
          )}
        </div>
        {(isProcessing || isOpeningIdentity || subtitle) && (
          <div className="text-[10px] font-medium mt-0.5 leading-tight text-gray-500">
            {isProcessing ? 'Verifying sovereign session…' : isOpeningIdentity ? 'Authenticate in the secure sheet' : subtitle}
          </div>
        )}
      </div>

      {/* ── Arrow / Single Loading Spinner ───────────────────────────── */}
      <div className={`
        shrink-0 w-5 h-5 rounded-full
        flex items-center justify-center
        transition-colors duration-200
        ${isBusy ? 'text-blue-600' : 'text-gray-400 group-hover:text-blue-600'}
      `}>
        {isBusy ? (
          <LoadingSpinner className="w-3.5 h-3.5 text-blue-600" />
        ) : (
          <ChevronRightIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
        )}
      </div>
    </button>
  );
};

// ============================================================================
// 6B. Universal React Component: <OneEightyVerify /> (+ vanilla statics)
// ============================================================================

export interface OneEightyVerifyProps extends Use180VerifyOptions {
  /** Button label (ignored when `children` is a render function). */
  text?: string;
  /** Label while the verification surface is open. */
  loadingText?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  /** Custom trigger: `({ launchVerification, isVerifying, close }) => <MyButton … />` */
  children?: React.ReactNode | ((api: ReturnType<typeof use180Verify>) => React.ReactNode);
}

const OneEightyVerifyComponent: React.FC<OneEightyVerifyProps> = ({
  text = 'Verify with 180',
  loadingText = 'Verifying…',
  className = '',
  style,
  disabled = false,
  children,
  ...verifyOptions
}) => {
  const api = use180Verify(verifyOptions);
  if (typeof children === 'function') {
    return <>{(children as (a: ReturnType<typeof use180Verify>) => React.ReactNode)(api)}</>;
  }
  return (
    <button
      type="button"
      disabled={disabled || api.isVerifying}
      aria-busy={api.isVerifying}
      onClick={() => {
        void api.launchVerification();
      }}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 44,
        padding: '8px 16px',
        borderRadius: 14,
        border: '1px solid rgba(255, 255, 255, 0.12)',
        background: '#09090b',
        color: '#fafafa',
        fontSize: 13,
        fontWeight: 700,
        cursor: disabled || api.isVerifying ? 'wait' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        ...style,
      }}
    >
      {api.isVerifying ? <LoadingSpinner className="w-3.5 h-3.5" /> : null}
      {children ?? (api.isVerifying ? loadingText : text)}
    </button>
  );
};

/**
 * 180 Verify drop-in.
 * - React: `<OneEightyVerify clientId=… documents={[…]} onSuccess={…} onError={…} />`
 * - Vanilla: `OneEightyVerify.launch({ … })` / `OneEightyVerify.start({ … })`
 *
 * ⚠️ The client result is NOT proof. Verify server-side with `fetchVerificationResult()`.
 */
export const OneEightyVerify = Object.assign(OneEightyVerifyComponent, OneEightyVerifyApi);

// ============================================================================
// 7. Global Window Exports & Sovereign Namespace (180 Core SDK)
// ============================================================================

export const OneEighty = {
  version: '1.0.0-sovereign',
  auth: OneEightyIdentity,
  pay: OneEightyPay,
  webhooks: OneEightyPay.webhooks,
  verifyWebhook: (options: VerifyWebhookOptions) => verifyWebhookSignature(options),
  verifyIdToken: (idToken: string, expectedAudience?: string) => OneEightyIdentity.verifyIdToken(idToken, expectedAudience),
  signIn: (opts?: any) => OneEightyIdentity.openAuthModal(opts),
  signOut: () => OneEightyIdentity.signOut(),
  getUser: () => OneEightyIdentity.getUser(),
  getAccessToken: () => OneEightyIdentity.getAccessToken(),
  checkout: (opts?: any) => OneEightyPay.checkout(opts),
  verify: OneEightyVerify,
};

export const OneEightyAuth = OneEightyIdentity;

export const OneEightyCore = OneEighty;

export const OneEightyProfile = {
  auth: OneEightyIdentity,
  pay: OneEightyPay,
  verify: OneEightyVerify,
};

/**
 * Dynamically loads the 180 Core SDK client into the browser.
 * Safe for Next.js App Router ('use client'), Vite, Remix, Nuxt, and React SPAs.
 */
export async function init180Sdk(options?: {
  cdnUrl?: string;
  timeoutMs?: number;
}): Promise<any> {
  if (typeof window === 'undefined') return null;

  const existing =
    (window as any).OneEightyIdentity ||
    (window as any).OneEightyAuth ||
    (window as any).OneEighty?.auth;
  if (existing) return existing;

  const cdnUrl =
    options?.cdnUrl || 'https://profile.180core.cloud/sdk/v1/180-core-sdk.js';

  if (!document.querySelector('script[src*="180-core-sdk.js"]')) {
    const s = document.createElement('script');
    s.src = cdnUrl;
    s.async = true;
    document.body.appendChild(s);
  }

  const timeout = Date.now() + (options?.timeoutMs || 4000);
  while (Date.now() < timeout) {
    const inst =
      (window as any).OneEightyIdentity ||
      (window as any).OneEightyAuth ||
      (window as any).OneEighty?.auth;
    if (inst) return inst;
    await new Promise((r) => setTimeout(r, 60));
  }

  throw new Error(
    '[180 Core SDK] 180 Core SDK script failed to load within ' +
      (options?.timeoutMs || 4000) +
      'ms from ' +
      cdnUrl
  );
}

export const load180CoreSdk = init180Sdk;

if (typeof window !== 'undefined') {
  (window as any).OneEighty = OneEighty;
  (window as any).OneEightyCore = OneEightyCore;
  (window as any).OneEightyIdentity = OneEightyIdentity;
  (window as any).OneEightyAuth = OneEightyAuth;
  (window as any).OneEightyPay = OneEightyPay;
  (window as any).OneEightyVerify = OneEightyVerify;
  (window as any).OneEightyProfile = OneEightyProfile;
}

// ============================================================================
// 8. Server-Side OIDC & Token Verification (JwksVerifier, TokenExchange, PKCE)
// ============================================================================

export * from './jwks-verifier';
export * from './token-exchange';
export * from './token-lifecycle';
export * from './userinfo-client';
export * from './pkce';
export * from './pay-server';
export * from './verify-types';
export * from './verify-client';
export * from './verify-server';

// 9. Client Components, Hooks & Web Components
export * from './hooks/useGeoPricing';
export * from './components/GeoBanner';
export * from './components/PricingTable';
export * from './web-components/register';

// ============================================================================
// 10. Universal Turnkey Convenience Helpers for Backend Integrations
// ============================================================================

export const verifyWebhookDetailed = Sovereign180Pay.verifyWebhookDetailed.bind(Sovereign180Pay);
export const constructWebhookEvent = Sovereign180Pay.constructEvent.bind(Sovereign180Pay);

export async function verifyIdToken(
  token: string,
  options?: { jwksUrl?: string; issuer?: string; audience?: string } | string
) {
  const jwksUrl =
    typeof options === 'object' && options?.jwksUrl
      ? options.jwksUrl
      : 'https://api.180core.cloud/certs/jwks.json';
  const verifier = new JwksVerifier(jwksUrl);
  return verifier.verifyToken(token, options);
}

export async function exchangeAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  codeVerifier?: string;
  tokenEndpoint?: string;
}) {
  return TokenExchangeClient.exchangeCode({
    tokenEndpoint: params.tokenEndpoint || 'https://api.180core.cloud/api/oauth/token',
    clientId: params.clientId,
    clientSecret: params.clientSecret,
    code: params.code,
    redirectUri: params.redirectUri,
    codeVerifier: params.codeVerifier,
  });
}

export async function getUserInfo(
  accessToken: string,
  userInfoEndpoint: string = 'https://api.180core.cloud/api/oauth/userinfo'
) {
  return UserInfoClient.fetchProfile(userInfoEndpoint, accessToken);
}

export default OneEightyIdentity;

