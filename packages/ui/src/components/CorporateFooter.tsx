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

export interface CorporateFooterContactInfo {
  legalName: string;
  cin?: string;
  address: string;
  phone: string;
  email: string;
}

export interface CorporateFooterProps {
  columns: CorporateFooterColumn[];
  contactInfo?: CorporateFooterContactInfo;
  watermarkText?: string;
  copyrightText?: string;
  statusText?: string;
  className?: string;
}

export function CorporateFooter({
  columns,
  contactInfo,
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
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-8 pb-10">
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

        {/* Registered Business & Contact Disclosure */}
        {contactInfo && (
          <div className="py-6 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-muted-foreground">
            <div className="space-y-1">
              <div className="font-semibold text-foreground">
                {contactInfo.legalName}
              </div>
              {contactInfo.cin && (
                <div className="font-mono text-subtle-foreground">
                  {contactInfo.cin}
                </div>
              )}
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Registered Office</div>
              <address className="not-italic leading-relaxed">
                {contactInfo.address}
              </address>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Business Contact</div>
              <div>
                Phone:{' '}
                <a
                  href={`tel:${contactInfo.phone.replace(/\s+/g, '')}`}
                  className="hover:text-foreground transition-colors font-mono"
                >
                  {contactInfo.phone}
                </a>
              </div>
              <div>
                Email:{' '}
                <a
                  href={`mailto:${contactInfo.email}`}
                  className="hover:text-foreground transition-colors font-mono"
                >
                  {contactInfo.email}
                </a>
              </div>
            </div>
          </div>
        )}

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
