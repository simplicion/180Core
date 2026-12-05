import React from 'react';
import { cn } from '../utils';

export interface DataTableShellProps {
  title?: string;
  description?: string;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function DataTableShell({
  title,
  description,
  toolbar,
  footer,
  children,
  className,
}: DataTableShellProps) {
  return (
    <div
      data-surface="table"
      className={cn(
        'border border-zinc-300 dark:border-zinc-800 bg-surface overflow-hidden',
        className
      )}
    >
      {(title || description || toolbar) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-border">
          {(title || description) && (
            <div>
              {title && (
                <h2 className="text-sm font-semibold text-foreground">
                  {title}
                </h2>
              )}
              {description && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {description}
                </p>
              )}
            </div>
          )}
          {toolbar && (
            <div className="flex items-center gap-2 flex-wrap">{toolbar}</div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">{children}</div>

      {footer && (
        <div className="px-5 py-3 border-t border-border bg-surface-muted/40">
          {footer}
        </div>
      )}
    </div>
  );
}
