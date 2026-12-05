'use client';

import React, { useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { cn } from '../utils';
import { Button } from './Button';

export interface CorporateNavChild {
  label: string;
  href: string;
  description?: string;
}

export interface CorporateNavItem {
  label: string;
  href?: string;
  children?: CorporateNavChild[];
}

export interface CorporateHeaderProps {
  brand: React.ReactNode;
  navItems: CorporateNavItem[];
  secondaryAction?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  primaryAction?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  rightSlot?: React.ReactNode;
  className?: string;
}

export function CorporateHeader({
  brand,
  navItems,
  secondaryAction,
  primaryAction,
  rightSlot,
  className,
}: CorporateHeaderProps) {
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full border-b border-border bg-surface/95 backdrop-blur-sm',
        className
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Brand */}
        <div className="flex items-center shrink-0">{brand}</div>

        {/* Center: Clean Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          {navItems.map((item) => {
            const hasChildren = Boolean(item.children && item.children.length > 0);
            if (!hasChildren && item.href) {
              return (
                <a
                  key={item.label}
                  href={item.href}
                  className="px-3.5 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-none"
                >
                  {item.label}
                </a>
              );
            }

            const isOpen = openDropdown === item.label;
            return (
              <div
                key={item.label}
                className="relative"
                onMouseEnter={() => setOpenDropdown(item.label)}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  onClick={() => setOpenDropdown(isOpen ? null : item.label)}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-none cursor-pointer"
                >
                  <span>{item.label}</span>
                  <ChevronDown
                    className={cn(
                      'w-3.5 h-3.5 transition-transform duration-150',
                      isOpen && 'rotate-180'
                    )}
                  />
                </button>

                {isOpen && item.children && (
                  <div className="absolute left-0 top-full pt-2 w-64 z-50">
                    <div className="rounded-none border border-border bg-surface p-2 shadow-none">
                      {item.children.map((child) => (
                        <a
                          key={child.label}
                          href={child.href}
                          onClick={() => setOpenDropdown(null)}
                          className="block rounded-none px-3 py-2.5 hover:bg-surface-muted transition-colors"
                        >
                          <div className="text-sm font-medium text-foreground">
                            {child.label}
                          </div>
                          {child.description && (
                            <div className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                              {child.description}
                            </div>
                          )}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right: Actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {rightSlot}
          {secondaryAction &&
            (secondaryAction.href ? (
              <a
                href={secondaryAction.href}
                className="px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {secondaryAction.label}
              </a>
            ) : (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                {secondaryAction.label}
              </button>
            ))}

          {primaryAction &&
            (primaryAction.href ? (
              <Button asChild size="sm" className="px-4 h-9 font-semibold">
                <a href={primaryAction.href}>{primaryAction.label}</a>
              </Button>
            ) : (
              <Button
                size="sm"
                className="px-4 h-9 font-semibold"
                onClick={primaryAction.onClick}
              >
                {primaryAction.label}
              </Button>
            ))}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-none border border-border bg-surface text-foreground"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-surface px-4 py-4 space-y-3">
          {navItems.map((item) => (
            <div key={item.label} className="space-y-1">
              {item.href ? (
                <a
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block py-2 text-sm font-medium text-foreground"
                >
                  {item.label}
                </a>
              ) : (
                <>
                  <div className="py-1.5 text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
                    {item.label}
                  </div>
                  <div className="pl-3 space-y-1 border-l border-border">
                    {item.children?.map((child) => (
                      <a
                        key={child.label}
                        href={child.href}
                        onClick={() => setMobileOpen(false)}
                        className="block py-1.5 text-sm text-muted-foreground hover:text-foreground"
                      >
                        {child.label}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
          <div className="pt-3 border-t border-border flex flex-col gap-2">
            {secondaryAction &&
              (secondaryAction.href ? (
                <Button asChild variant="outline" className="w-full">
                  <a href={secondaryAction.href}>{secondaryAction.label}</a>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setMobileOpen(false);
                    secondaryAction.onClick?.();
                  }}
                >
                  {secondaryAction.label}
                </Button>
              ))}
            {primaryAction &&
              (primaryAction.href ? (
                <Button asChild className="w-full">
                  <a href={primaryAction.href}>{primaryAction.label}</a>
                </Button>
              ) : (
                <Button
                  className="w-full"
                  onClick={() => {
                    setMobileOpen(false);
                    primaryAction.onClick?.();
                  }}
                >
                  {primaryAction.label}
                </Button>
              ))}
          </div>
        </div>
      )}
    </header>
  );
}
