import React from 'react';
import { cn } from '../utils';

export interface MetricCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  delta?: {
    text: string;
    tone?: 'success' | 'warning' | 'danger' | 'neutral';
  };
  className?: string;
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  delta,
  className,
}: MetricCardProps) {
  const deltaClasses: Record<string, string> = {
    success: 'text-emerald-700 dark:text-emerald-400',
    warning: 'text-amber-700 dark:text-amber-400',
    danger: 'text-red-700 dark:text-red-400',
    neutral: 'text-subtle-foreground',
  };

  return (
    <div
      className={cn(
        'rounded-none border border-border bg-surface p-5 flex flex-col justify-between gap-3 transition-colors',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-subtle-foreground">
          {label}
        </span>
        {icon && (
          <span className="text-subtle-foreground shrink-0">{icon}</span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <div className="text-2xl font-bold font-mono tabular-nums tracking-tight text-foreground">
          {value}
        </div>
        {delta && (
          <span
            className={cn(
              'text-xs font-mono font-medium',
              deltaClasses[delta.tone || 'neutral']
            )}
          >
            {delta.text}
          </span>
        )}
      </div>

      {sublabel && (
        <div className="text-xs text-muted-foreground">{sublabel}</div>
      )}
    </div>
  );
}
