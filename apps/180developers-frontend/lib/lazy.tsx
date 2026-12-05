'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { AdaptiveSkeleton, type AdaptiveSurfaceContext } from '@workspace/ui';

/**
 * Centralized Next.js lazy-loading factory for heavy tabs, drawers, modals, and bottom sheets.
 * Automatically pairs `ssr: false` with the container-aware `AdaptiveSkeleton` fallback.
 */
export function createLazyView<P extends object>(
  importer: () => Promise<{ default: React.ComponentType<P> } | React.ComponentType<P>>,
  context: AdaptiveSurfaceContext = 'auto'
) {
  return dynamic(
    async () => {
      const mod = await importer();
      return typeof mod === 'function' ? { default: mod } : mod;
    },
    {
      loading: () => <AdaptiveSkeleton context={context} />,
      ssr: false,
    }
  );
}
