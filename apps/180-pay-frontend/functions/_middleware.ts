interface Env {
  ASSETS: {
    fetch: typeof fetch;
  };
}

type PagesFunction<T = any> = (context: {
  request: Request;
  env: T;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  data: Record<string, any>;
  waitUntil: (promise: Promise<any>) => void;
  passThroughOnException: () => void;
}) => Promise<Response> | Response;

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const pathname = url.pathname;

  // Bypass static assets, scripts, images, and RSC .txt payloads
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.')
  ) {
    return context.next();
  }

  // Strictly separate Auth/Profile routes back to profile.180core.cloud
  if (
    pathname.startsWith('/auth') ||
    pathname === '/wallet' ||
    pathname === '/security' ||
    pathname === '/activity' ||
    pathname === '/settings' ||
    pathname === '/connected-apps' ||
    pathname === '/profile' ||
    pathname === '/transactions'
  ) {
    return Response.redirect(`https://profile.180core.cloud${pathname}${url.search}`, 307);
  }

  const respondWithPayHeaders = async (assetUrl: URL) => {
    try {
      const response = await context.env.ASSETS.fetch(assetUrl);
      const newHeaders = new Headers(response.headers);
      newHeaders.set('Access-Control-Allow-Origin', '*');
      newHeaders.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
      newHeaders.set('Access-Control-Allow-Headers', '*');
      newHeaders.delete('X-Frame-Options');
      newHeaders.set('Content-Security-Policy', 'frame-ancestors *');
      newHeaders.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    } catch (_) {
      return context.next();
    }
  };

  if (pathname.startsWith('/checkout/manage-subscription')) {
    return respondWithPayHeaders(new URL('/checkout/manage-subscription/default', context.request.url));
  }
  if (pathname.startsWith('/checkout/')) {
    return respondWithPayHeaders(new URL('/checkout/default', context.request.url));
  }
  if (pathname.startsWith('/link/')) {
    return respondWithPayHeaders(new URL('/link/default', context.request.url));
  }
  if (pathname.startsWith('/pay/l/')) {
    return respondWithPayHeaders(new URL('/pay/l/default', context.request.url));
  }
  if (pathname.startsWith('/embed/pricing/')) {
    return respondWithPayHeaders(new URL('/embed/pricing/default', context.request.url));
  }
  if (pathname.startsWith('/portal/session/')) {
    return respondWithPayHeaders(new URL('/portal/session/default', context.request.url));
  }
  if (pathname.startsWith('/portal/')) {
    return respondWithPayHeaders(new URL('/portal/default', context.request.url));
  }
  if (
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/pay') ||
    pathname.startsWith('/link') ||
    pathname.startsWith('/portal') ||
    pathname.startsWith('/embed') ||
    pathname.startsWith('/thankyou')
  ) {
    return respondWithPayHeaders(new URL(pathname, context.request.url));
  }
  if (pathname === '/' || pathname === '') {
    return respondWithPayHeaders(new URL('/', context.request.url));
  }

  // Fallback for direct /:sessionId paths
  return respondWithPayHeaders(new URL('/checkout/default', context.request.url));
};
