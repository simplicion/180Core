import React from 'react';
import { cn } from '../utils';

export interface CorporateFooterColumn {
  title: string;
  links: Array<{
    label: string;
    href: string;
    external?: boolean;
  }>;
}

export interface CorporateFooterProps {
  columns: CorporateFooterColumn[];
  watermarkText?: string;
  copyrightText?: string;
  statusText?: string;
  className?: string;
}

export function CorporateFooter({
  columns,
  watermarkText = '180 CORE',
  copyrightText = `© ${new Date().getFullYear()} 180 Core Infrastructure. All rights reserved.`,
  statusText = 'All systems operational',
  className,
}: CorporateFooterProps) {
  return (
    <footer
      className={cn(
        'border-t border-border bg-surface text-foreground overflow-hidden',
        className
      )}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        {/* Directory Columns */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-8 pb-12">
          {columns.map((col) => (
            <div key={col.title} className="space-y-3">
              <h3 className="text-xs font-semibold text-foreground tracking-wide">
                {col.title}
              </h3>
              <ul className="space-y-2">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target={link.external ? '_blank' : undefined}
                      rel={link.external ? 'noopener noreferrer' : undefined}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Meta Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-6 border-t border-border text-xs text-subtle-foreground">
          <span>{copyrightText}</span>
          {statusText && (
            <span className="inline-flex items-center gap-2 font-mono">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              {statusText}
            </span>
          )}
        </div>

        {/* Oversized Muted Watermark Wordmark (Keitaro-inspired) */}
        {watermarkText && (
          <div
            aria-hidden="true"
            className="mt-8 select-none text-center font-bold tracking-tighter leading-[0.82] text-border/80 dark:text-white/[0.05] text-[clamp(3.5rem,14vw,11.5rem)]"
          >
            {watermarkText}
          </div>
        )}
      </div>
    </footer>
  );
}
