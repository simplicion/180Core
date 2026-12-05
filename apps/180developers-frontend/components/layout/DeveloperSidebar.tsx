'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CreditCard,
  Code2,
  Webhook,
  FileCode2,
  LogOut,
  X,
  ExternalLink,
  ChevronLeft,
} from 'lucide-react';
import { OneEightyCoreLogo, OneEightyCoreIcon } from '@/components/OneEightyCoreLogo';
import { getDocsUrl, DOCS_LINKS } from '@/lib/docs-url';

export interface DeveloperSidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  isMobileOpen: boolean;
  onMobileClose: () => void;
  userProfile?: {
    name?: string;
    email?: string;
    username?: string;
  } | null;
  onSignOut: () => void;
  appCount: number;
  apps?: {
    id: string;
    slug?: string;
    name: string;
    clientId: string;
    enableAuth?: boolean;
    enablePay?: boolean;
    clientType?: string;
    logoUrl?: string;
  }[];
  currentAppId?: string;
  onOpenRegisterModal?: () => void;
  onExpandChange?: (expanded: boolean) => void;
  canCreateMore?: boolean;
}

interface NavToolItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeColor?: 'blue' | 'emerald' | 'purple' | 'amber' | 'zinc';
  isExternal?: boolean;
  href?: string;
}

export function DeveloperSidebar({
  activeTab,
  onTabChange,
  isMobileOpen,
  onMobileClose,
  userProfile,
  onSignOut,
  appCount,
  apps = [],
  currentAppId,
  onOpenRegisterModal,
  onExpandChange,
  canCreateMore,
}: DeveloperSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isInsideAppDetail = pathname.startsWith('/apps');

  // Sidebar collapse & hover states (matching 180 Core platform behavior)
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  // Initialize collapse preference from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('dev_sidebar_collapsed');
      if (saved !== null) {
        setIsCollapsed(saved === 'true');
      } else {
        setIsCollapsed(true);
      }
    } catch (_) {}
  }, []);

  const isExpanded = !isCollapsed || isHovered;

  // Notify parent container of expansion change to synchronize viewport margin
  useEffect(() => {
    onExpandChange?.(isExpanded);
  }, [isExpanded, onExpandChange]);

  const toggleCollapse = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    try {
      localStorage.setItem('dev_sidebar_collapsed', String(next));
    } catch (_) {}
  };

  const isProjectsActive = activeTab === 'apps' || isInsideAppDetail;

  const handleToolClick = (item: NavToolItem) => {
    if (item.isExternal && item.href) {
      if (item.id === 'docs') {
        window.open(getDocsUrl(DOCS_LINKS.CORE_OVERVIEW), '_blank');
      } else {
        router.push(item.href);
      }
      onMobileClose();
      return;
    }

    if (isInsideAppDetail) {
      router.push(`/dashboard?tab=${item.id}`);
    } else {
      onTabChange(item.id);
    }
    onMobileClose();
  };

  const developerTools: NavToolItem[] = [
    {
      id: 'playground',
      label: 'API Playground',
      icon: Code2,
      badge: 'Interactive',
      badgeColor: 'amber',
    },
    {
      id: 'webhooks',
      label: 'Webhook Simulator',
      icon: Webhook,
      badge: 'HMAC-SHA256',
      badgeColor: 'purple',
    },
    {
      id: 'docs',
      label: 'API Docs & SDKs',
      icon: FileCode2,
      isExternal: true,
      href: getDocsUrl(DOCS_LINKS.CORE_OVERVIEW),
    },
  ];

  const getBadgeClasses = (color: NavToolItem['badgeColor'] = 'zinc') => {
    switch (color) {
      case 'blue':
        return 'bg-primary-subtle dark:bg-primary text-primary dark:text-primary border-primary-border dark:border-primary';
      case 'emerald':
        return 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'purple':
        return 'bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'amber':
        return 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      default:
        return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-white/10';
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-950 border-r border-zinc-300 dark:border-zinc-800 select-none overflow-x-hidden">
      {/* 1. Header with Official 180 Logo & Expand/Collapse Toggle */}
      <div className="p-3.5 border-b border-zinc-300 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0 min-h-[64px]">
        {isExpanded ? (
          <>
            <Link
              href="/dashboard"
              onClick={onMobileClose}
              className="flex items-center gap-2 p-1 group transition-all min-h-[40px] min-w-0"
            >
              <div className="flex flex-col min-w-0">
                <OneEightyCoreLogo
                  variant="compact"
                  height={28}
                />
                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 pl-0.5 mt-0.5">
                  <span className="w-1.5 h-1.5 bg-emerald-500 shrink-0" />
                  CONSOLE
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={toggleCollapse}
              className="hidden lg:flex p-1.5 border border-zinc-300 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:border-primary transition-colors shrink-0 cursor-pointer"
              title={isCollapsed ? 'Pin Sidebar Expanded' : 'Collapse Sidebar'}
              aria-label="Toggle Sidebar Collapse"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </>
        ) : (
          <Link
            href="/dashboard"
            onClick={onMobileClose}
            className="w-10 h-10 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 hover:border-primary flex items-center justify-center mx-auto transition-colors p-1.5"
            title="180 Core Developer Console"
          >
            <OneEightyCoreIcon size={24} />
          </Link>
        )}

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onMobileClose}
          className="lg:hidden p-2 border border-zinc-300 dark:border-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          title="Close Navigation"
          aria-label="Close Navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Navigation List */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5 text-xs hidden-scrollbar">
        {/* Command Section */}
        <div className="space-y-1">
          {isExpanded && (
            <p className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-1.5">
              // COMMAND
            </p>
          )}

          {/* Main "Dashboard" Button */}
          <Link
            href="/dashboard"
            onClick={() => {
              if (activeTab !== 'apps') onTabChange('apps');
              onMobileClose();
            }}
            className={`w-full flex items-center justify-between p-2 border transition-colors font-semibold group cursor-pointer min-h-[42px] ${
              isProjectsActive && pathname === '/dashboard'
                ? 'bg-primary text-white border-primary'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border-transparent hover:border-zinc-300 dark:hover:border-zinc-800'
            } ${!isExpanded ? 'justify-center' : ''}`}
            title={!isExpanded ? 'Dashboard' : undefined}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-7 h-7 border flex items-center justify-center shrink-0 transition-colors ${
                  isProjectsActive && pathname === '/dashboard'
                    ? 'border-white/25 bg-white/10 text-white'
                    : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
              </div>
              {isExpanded && <span className="truncate text-left text-xs font-mono font-bold uppercase tracking-wider">Dashboard</span>}
            </div>
          </Link>

          {/* Billing & Subscriptions Navigation Link */}
          <Link
            href="/billing"
            onClick={onMobileClose}
            className={`w-full flex items-center justify-between p-2 border transition-colors font-semibold group cursor-pointer min-h-[42px] ${
              pathname === '/billing'
                ? 'bg-primary text-white border-primary'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border-transparent hover:border-zinc-300 dark:hover:border-zinc-800'
            } ${!isExpanded ? 'justify-center' : ''}`}
            title={!isExpanded ? 'Billing & Plans' : undefined}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-7 h-7 border flex items-center justify-center shrink-0 transition-colors ${
                  pathname === '/billing'
                    ? 'border-white/25 bg-white/10 text-white'
                    : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
              </div>
              {isExpanded && <span className="truncate text-left text-xs font-mono font-bold uppercase tracking-wider">Billing &amp; Plans</span>}
            </div>

            {isExpanded && (
              <span className="enterprise-spec-tag text-emerald-600 dark:text-emerald-400">
                ACTIVE
              </span>
            )}
          </Link>
        </div>

        {/* Developer Tools Section */}
        <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          {isExpanded && (
            <p className="px-2 text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-1.5">
              // DEVELOPER TOOLS
            </p>
          )}

          {developerTools.map((item) => {
            const isActive = !item.isExternal && activeTab === item.id;
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleToolClick(item)}
                className={`w-full flex items-center justify-between p-2 border transition-colors font-semibold group cursor-pointer min-h-[42px] ${
                  isActive
                    ? 'bg-primary text-white border-primary'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border-transparent hover:border-zinc-300 dark:hover:border-zinc-800'
                } ${!isExpanded ? 'justify-center' : ''}`}
                title={!isExpanded ? item.label : undefined}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 border flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'border-white/25 bg-white/10 text-white'
                        : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  {isExpanded && <span className="truncate text-left text-xs font-mono font-semibold">{item.label}</span>}
                </div>

                {isExpanded && (
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {item.badge && (
                      <span className="enterprise-spec-tag uppercase">
                        {item.badge}
                      </span>
                    )}
                    {item.isExternal && (
                      <ExternalLink className="w-3 h-3 text-zinc-400 opacity-70" />
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3. Developer Account Profile Widget */}
      <div className="p-3 border-t border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 shrink-0">
        {isExpanded ? (
          <div className="flex items-center gap-2.5 p-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800">
            <div className="w-8 h-8 bg-primary text-white flex items-center justify-center font-mono font-bold text-xs shrink-0">
              {userProfile?.name?.[0]?.toUpperCase() ||
                userProfile?.email?.[0]?.toUpperCase() ||
                'D'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-zinc-950 dark:text-white truncate">
                {userProfile?.name || 'Developer'}
              </p>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate font-mono">
                {userProfile?.email || '@developer'}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out of Developer Console"
              aria-label="Sign Out"
              className="p-2 border border-transparent hover:border-red-500/40 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignOut}
            title={userProfile?.name ? `Sign Out (${userProfile.name})` : 'Sign Out'}
            aria-label="Sign Out"
            className="w-10 h-10 bg-primary text-white flex items-center justify-center font-mono font-bold text-xs mx-auto hover:opacity-90 transition-opacity cursor-pointer"
          >
            {userProfile?.name?.[0]?.toUpperCase() ||
              userProfile?.email?.[0]?.toUpperCase() ||
              'D'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar with Hover Expand (matching 180 Core) */}
      <aside
        onMouseEnter={() => isCollapsed && setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-40 transition-all duration-300 ease-in-out ${
          isExpanded ? 'w-[280px]' : 'w-[80px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 lg:hidden transition-opacity duration-300"
          onClick={onMobileClose}
        >
          <div
            className="w-72 max-w-[85vw] h-full transition-transform duration-300 animate-in slide-in-from-left"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}

export default DeveloperSidebar;
