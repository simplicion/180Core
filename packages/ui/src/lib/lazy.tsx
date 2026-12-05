'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  AutoAdaptiveSkeleton,
  type AdaptiveSurfaceContext,
} from '../components/AutoAdaptiveSkeleton';

export interface LazySectionProps {
  children: React.ReactNode;
  context?: AdaptiveSurfaceContext;
  rootMargin?: string;
  minHeight?: number | string;
  className?: string;
}

/**
 * Viewport-aware LazySection using IntersectionObserver.
 * Defers mounting heavy below-the-fold sections and automatically renders
 * an AutoAdaptiveSkeleton matching the container until scrolled near the viewport.
 */
export function LazySection({
  children,
  context = 'auto',
  rootMargin = '200px',
  minHeight = 160,
  className,
}: LazySectionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={!isVisible && minHeight ? { minHeight } : undefined}
    >
      {isVisible ? children : <AutoAdaptiveSkeleton context={context} />}
    </div>
  );
}

/**
 * Centralized React.lazy + Suspense wrapper paired with AutoAdaptiveSkeleton.
 */
export function createLazyView<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  context: AdaptiveSurfaceContext = 'auto'
): React.FC<React.ComponentProps<T>> {
  const LazyComp = React.lazy(loader);
  return function LazyWrappedView(props: React.ComponentProps<T>) {
    return (
      <Suspense fallback={<AutoAdaptiveSkeleton context={context} />}>
        <LazyComp {...props} />
      </Suspense>
    );
  };
}
