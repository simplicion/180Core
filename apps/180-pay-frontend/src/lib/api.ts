/**
 * 180 Pay Dedicated API Gateway Helper
 * Routes all checkout, payment link, and verification calls to api.180core.cloud
 * regardless of which payment domain (e.g. pay.vaishora.com, *.pages.dev, or future pay.* domain)
 * hosts this frontend.
 */

export function isLocalOrIpHost(host: string): boolean {
  if (!host) return false;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '10.0.2.2' ||
    /^192\.168\.\d+\.\d+$/.test(host) ||
    /^10\.\d+\.\d+\.\d+$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host)
  );
}

const envCoreUrl =
  process.env.NEXT_PUBLIC_CORE_BACKEND_URL ||
  process.env.NEXT_PUBLIC_CORE_API_URL ||
  process.env.NEXT_PUBLIC_API_URL;

export const CORE_BACKEND_URL =
  envCoreUrl && !envCoreUrl.includes(':4004')
    ? envCoreUrl
    : typeof window !== 'undefined' && isLocalOrIpHost(window.location.hostname)
      ? `http://${window.location.hostname}:4003`
      : 'https://api.180core.cloud';

export function isPlatformPaymentHost(host: string): boolean {
  const cleanHost = (host || '').toLowerCase();
  const platformPaymentSuffixes = [
    '180core.cloud',
    '180trafficdirector.pro',
    '180pay.com',
    '180profile.com',
    'vaishora.com',
    'pages.dev',
  ];
  return (
    cleanHost.startsWith('pay.') ||
    cleanHost.startsWith('180pay.') ||
    platformPaymentSuffixes.some((s) => cleanHost === s || cleanHost.endsWith(`.${s}`))
  );
}

export function getCoreApiUrl(path: string): string {
  if (!path) return CORE_BACKEND_URL;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${CORE_BACKEND_URL}${cleanPath}`;
}
