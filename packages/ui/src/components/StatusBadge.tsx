import React from 'react';
import { cn } from '../utils';

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral' | 'brand';

export interface StatusBadgeProps {
  children: React.ReactNode;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

const toneStyles: Record<StatusTone, string> = {
  success:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  warning:
    'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
  danger:
    'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
  neutral:
    'bg-surface-muted text-muted-foreground border-border',
  brand:
    'bg-primary-subtle text-primary border-primary-border',
};

const dotColors: Record<StatusTone, string> = {
  success: 'bg-emerald-600 dark:bg-emerald-400',
  warning: 'bg-amber-600 dark:bg-amber-400',
  danger: 'bg-red-600 dark:bg-red-400',
  neutral: 'bg-zinc-500',
  brand: 'bg-primary',
};

export function StatusBadge({
  children,
  tone = 'neutral',
  dot = false,
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-none border px-2 py-0.5 text-[11px] font-semibold tracking-wide',
        toneStyles[tone],
        className
      )}
    >
      {dot && (
        <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotColors[tone])} />
      )}
      {children}
    </span>
  );
}
