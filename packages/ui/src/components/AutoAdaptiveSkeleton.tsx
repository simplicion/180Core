'use client';

import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';

export type AdaptiveSurfaceContext =
  | 'auto'
  | 'page'
  | 'modal'
  | 'bottom_sheet'
  | 'drawer'
  | 'side_menu'
  | 'table'
  | 'matrix'
  | 'form'
  | 'card';

export interface AutoAdaptiveSkeletonProps {
  /** Surface context. Defaults to 'auto', which inspects ancestor DOM & container width. */
  context?: AdaptiveSurfaceContext;
  /** Optional explicit screen hint for backward compatibility with existing callers. */
  screen?: string;
  /** Optional item/row count override. */
  count?: number;
  className?: string;
}

function detectAncestorSurface(el: HTMLElement | null): Exclude<AdaptiveSurfaceContext, 'auto'> {
  if (!el) return 'page';
  let cur: HTMLElement | null = el.parentElement;
  while (cur) {
    const surface = cur.getAttribute('data-surface');
    if (
      surface === 'modal' ||
      surface === 'bottom_sheet' ||
      surface === 'drawer' ||
      surface === 'side_menu' ||
      surface === 'table' ||
      surface === 'matrix' ||
      surface === 'form' ||
      surface === 'card'
    ) {
      return surface;
    }
    const role = cur.getAttribute('role');
    if (role === 'dialog') return 'modal';
    const tag = cur.tagName.toLowerCase();
    if (tag === 'aside' || tag === 'nav') return 'side_menu';
    if (tag === 'table') return 'table';
    if (tag === 'form') return 'form';
    cur = cur.parentElement;
  }
  return 'page';
}

function SkBlock({ className }: { className?: string }) {
  return (
    <div className={clsx('enterprise-skeleton-block', className)} aria-hidden="true">
      <div className="enterprise-skeleton-shimmer" />
    </div>
  );
}

/**
 * Centralized Auto-Adapting Skeleton System.
 * Automatically detects parent surface (page, modal, bottom_sheet, drawer, side_menu, table, form)
 * and container width via ResizeObserver, rendering crisp 1px-bordered enterprise placeholders.
 */
export function AutoAdaptiveSkeleton({
  context = 'auto',
  screen,
  count,
  className,
}: AutoAdaptiveSkeletonProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [resolvedSurface, setResolvedSurface] = useState<Exclude<AdaptiveSurfaceContext, 'auto'>>(
    context === 'auto' ? 'page' : context
  );
  const [cols, setCols] = useState<number>(3);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    if (context !== 'auto') {
      setResolvedSurface(context);
    } else if (screen) {
      if (screen.includes('checkout')) setResolvedSurface('bottom_sheet');
      else if (screen.includes('table') || screen.includes('transactions') || screen.includes('ledger')) {
        setResolvedSurface('table');
      } else {
        setResolvedSurface(detectAncestorSurface(el));
      }
    } else {
      setResolvedSurface(detectAncestorSurface(el));
    }

    const updateWidth = (width: number) => {
      if (width < 520) setCols(1);
      else if (width < 900) setCols(2);
      else if (width < 1200) setCols(3);
      else setCols(4);
    };

    updateWidth(el.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200));

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          updateWidth(entry.contentRect.width);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [context, screen]);

  const itemCount = count ?? (resolvedSurface === 'side_menu' ? 6 : resolvedSurface === 'table' ? 6 : cols * 2);

  return (
    <div ref={rootRef} className={clsx('w-full', className)} aria-busy="true" aria-label="Loading">
      {resolvedSurface === 'modal' && (
        <div className="space-y-4">
          <SkBlock className="h-4 w-1/3" />
          <div className="space-y-3">
            <SkBlock className="h-10 w-full" />
            <SkBlock className="h-10 w-full" />
            <SkBlock className="h-20 w-full" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-300 dark:border-zinc-800">
            <SkBlock className="h-9 w-24" />
            <SkBlock className="h-9 w-28" />
          </div>
        </div>
      )}

      {resolvedSurface === 'bottom_sheet' && (
        <div className="space-y-4 p-4 border border-zinc-300 dark:border-zinc-800 bg-surface">
          <div className="flex items-center justify-between border-b border-zinc-300 dark:border-zinc-800 pb-3">
            <div className="flex items-center gap-3">
              <SkBlock className="h-9 w-9" />
              <div className="space-y-1.5">
                <SkBlock className="h-3.5 w-32" />
                <SkBlock className="h-2.5 w-20" />
              </div>
            </div>
            <SkBlock className="h-6 w-20" />
          </div>
          <div className="space-y-2.5">
            <SkBlock className="h-12 w-full" />
            <SkBlock className="h-12 w-full" />
          </div>
          <SkBlock className="h-11 w-full" />
        </div>
      )}

      {resolvedSurface === 'drawer' && (
        <div className="space-y-5">
          <div className="space-y-2 border-b border-zinc-300 dark:border-zinc-800 pb-4">
            <SkBlock className="h-3 w-24" />
            <SkBlock className="h-5 w-48" />
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <SkBlock className="h-3 w-28" />
              <SkBlock className="h-10 w-full" />
            </div>
          ))}
        </div>
      )}

      {resolvedSurface === 'side_menu' && (
        <div className="space-y-2 p-2">
          {Array.from({ length: itemCount }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5 p-2 border border-zinc-300 dark:border-zinc-800">
              <SkBlock className="h-7 w-7 shrink-0" />
              <SkBlock className="h-3 flex-1" />
            </div>
          ))}
        </div>
      )}

      {resolvedSurface === 'table' && (
        <div className="border border-zinc-300 dark:border-zinc-800 bg-surface">
          <div className="grid grid-cols-4 gap-3 p-3 border-b border-zinc-300 dark:border-zinc-800 bg-surface-muted">
            <SkBlock className="h-3 w-20" />
            <SkBlock className="h-3 w-24" />
            <SkBlock className="h-3 w-16" />
            <SkBlock className="h-3 w-20 ml-auto" />
          </div>
          {Array.from({ length: itemCount }).map((_, i) => (
            <div
              key={i}
              className="grid grid-cols-4 gap-3 p-3.5 border-b last:border-b-0 border-zinc-200 dark:border-zinc-800 items-center"
            >
              <SkBlock className="h-3.5 w-28" />
              <SkBlock className="h-3.5 w-36" />
              <SkBlock className="h-5 w-16" />
              <SkBlock className="h-3.5 w-20 ml-auto" />
            </div>
          ))}
        </div>
      )}

      {resolvedSurface === 'form' && (
        <div className="space-y-4 border border-zinc-300 dark:border-zinc-800 p-5 bg-surface">
          {Array.from({ length: count ?? 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <SkBlock className="h-3 w-24" />
              <SkBlock className="h-10 w-full" />
            </div>
          ))}
          <SkBlock className="h-10 w-36" />
        </div>
      )}

      {(resolvedSurface === 'page' || resolvedSurface === 'matrix' || resolvedSurface === 'card') && (
        <div className="space-y-5">
          {resolvedSurface === 'page' && (
            <div className="flex flex-col sm:flex-row gap-3">
              <SkBlock className="h-10 flex-1" />
              <SkBlock className="h-10 w-36" />
            </div>
          )}
          <div
            className={clsx('enterprise-matrix grid', {
              'grid-cols-1': cols === 1,
              'grid-cols-2': cols === 2,
              'grid-cols-3': cols === 3,
              'grid-cols-4': cols >= 4,
            })}
          >
            {Array.from({ length: resolvedSurface === 'card' ? 1 : itemCount }).map((_, i) => (
              <div key={i} className="enterprise-cell space-y-4">
                <div className="flex items-center justify-between">
                  <SkBlock className="h-9 w-9" />
                  <SkBlock className="h-5 w-16" />
                </div>
                <div className="space-y-2">
                  <SkBlock className="h-4 w-3/4" />
                  <SkBlock className="h-3 w-1/2" />
                </div>
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2">
                  <SkBlock className="h-8 flex-1" />
                  <SkBlock className="h-8 flex-1" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
