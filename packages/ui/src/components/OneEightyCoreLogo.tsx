'use client';

import React from 'react';
import { clsx } from 'clsx';

export type OneEightyLogoVariant = 'full' | 'compact' | 'icon' | 'infinity';
export type OneEightyLogoTheme = 'auto' | 'light' | 'dark';

export interface OneEightyCoreLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: OneEightyLogoVariant;
  theme?: OneEightyLogoTheme;
  height?: number | string;
  width?: number | string;
  className?: string;
  imageClassName?: string;
  alt?: string;
  priority?: boolean;
}

export function OneEightyCoreLogo({
  variant = 'compact',
  theme = 'auto',
  height,
  width,
  className,
  imageClassName,
  alt = '180 Core',
  style,
  ...props
}: OneEightyCoreLogoProps) {
  const isIconOnly = variant === 'icon' || variant === 'infinity';
  const colorClass =
    theme === 'dark'
      ? 'text-white'
      : theme === 'light'
      ? 'text-zinc-950'
      : 'text-zinc-950 dark:text-white';

  const textSizeClass =
    variant === 'full' ? 'text-xl' : isIconOnly ? 'text-sm font-mono' : 'text-lg';

  return (
    <div
      className={clsx(
        'inline-flex items-center select-none shrink-0 font-bold tracking-tight leading-none',
        colorClass,
        textSizeClass,
        className
      )}
      style={style}
      aria-label={alt}
      {...props}
    >
      {isIconOnly ? (
        <span>180</span>
      ) : (
        <span>
          180 <span className="text-primary">Core</span>
        </span>
      )}
    </div>
  );
}

export function OneEightyCoreIcon({
  size = 24,
  className,
  ...props
}: Omit<OneEightyCoreLogoProps, 'variant' | 'height' | 'width'> & { size?: number }) {
  return (
    <OneEightyCoreLogo
      variant="icon"
      height={size}
      width={size}
      className={className}
      {...props}
    />
  );
}

export default OneEightyCoreLogo;
