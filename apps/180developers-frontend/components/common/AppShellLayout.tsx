'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import { useProject } from '@/context/ProjectContext';
import DeveloperHeader from '@/components/layout/DeveloperHeader';
import { purgeAuthSession } from '@/lib/auth';

export interface AppShellLayoutProps {
  sidebar: React.ReactNode;
  bottomNav?: React.ReactNode;
  children: React.ReactNode;
  title: string;
  badge?: string;
  badgeColor?: 'blue' | 'purple' | 'emerald' | 'amber';
  breadcrumbs?: { label: string; href?: string }[];
  action?: React.ReactNode;
  fullWidth?: boolean;
}

export function AppShellLayout({
  sidebar,
  bottomNav,
  children,
  title,
  badge,
  badgeColor = 'blue',
  breadcrumbs,
  action,
  fullWidth = false,
}: AppShellLayoutProps) {
  const { project, projectId, loading, isSidebarExpanded, userProfile, refreshProject } = useProject();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const isPaySubpage = pathname.startsWith(`/apps/${projectId}/pay/`);
  const isIdentitySubpage = pathname.startsWith(`/apps/${projectId}/identity/`);
  const projectRootHref = isPaySubpage
    ? `/apps/${projectId}/pay`
    : isIdentitySubpage
    ? `/apps/${projectId}/identity/users`
    : undefined;

  const defaultBreadcrumbs = [
    { label: 'Projects', href: '/dashboard' },
    { label: project?.name || 'Project', href: projectRootHref },
    { label: title },
  ];

  const getBadgeClasses = (color: string) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20';
      case 'emerald':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      case 'amber':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
      default:
        return 'bg-primary-subtle text-primary dark:text-primary border-primary-border';
    }
  };

  if (loading && !project) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black text-zinc-900 dark:text-zinc-100 flex transition-colors duration-200">
        {sidebar}
        <div
          className={`flex-1 ${
            isSidebarExpanded
              ? 'lg:ml-[280px] lg:w-[calc(100%-280px)]'
              : 'lg:ml-[80px] lg:w-[calc(100%-80px)]'
          } flex flex-col min-h-screen transition-all duration-300 ease-in-out`}
        >
          <DeveloperHeader
            onMobileToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            activeTabTitle={title}
            userProfile={userProfile}
            breadcrumbs={breadcrumbs || [{ label: 'Projects', href: '/dashboard' }, { label: title }]}
          />
          <main className="w-full flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
            <div className="animate-pulse space-y-6">
              <div className="h-8 bg-zinc-200 dark:bg-zinc-800 rounded-none w-48" />
              <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded-none w-72" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                <div className="h-32 bg-zinc-200 dark:bg-zinc-800 rounded-none" />
                <div className="h-32 bg-zinc-200 dark:bg-zinc-800 rounded-none" />
                <div className="h-32 bg-zinc-200 dark:bg-zinc-800 rounded-none" />
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!loading && !project) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-none border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-950 shadow-none text-center space-y-5">
          <div className="w-12 h-12 rounded-none bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-zinc-950 dark:text-white">Project Console Unavailable</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Unable to load project workspace. Please ensure you are signed in and have access to this application.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-none bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold shadow-none transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Dashboard</span>
            </Link>
            <button
              type="button"
              onClick={() => refreshProject()}
              className="px-4 py-2.5 rounded-none border border-zinc-200 dark:border-white/10 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-xs font-semibold transition-all cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }



  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black text-zinc-900 dark:text-zinc-100 flex transition-colors duration-200">
      {/* 1. App Dedicated Sidebar */}
      {sidebar}

      {/* 2. Main Viewport Container */}
      <div
        className={`flex-1 ${
          isSidebarExpanded
            ? 'lg:ml-[280px] lg:w-[calc(100%-280px)]'
            : 'lg:ml-[80px] lg:w-[calc(100%-80px)]'
        } flex flex-col min-h-screen transition-all duration-300 ease-in-out`}
      >
        <DeveloperHeader
          onMobileToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          activeTabTitle={title}
          userProfile={userProfile}
          breadcrumbs={breadcrumbs || defaultBreadcrumbs}
          onSignOut={() => {
            purgeAuthSession();
            window.location.href = '/dashboard';
          }}
        />

        {/* Content Viewport with pb-28 on mobile so bottom nav never overlaps */}
        <main
          className={`w-full flex-1 pb-28 lg:pb-8 transition-all ${
            fullWidth
              ? 'p-4 sm:p-5 lg:p-6 max-w-none space-y-5'
              : 'p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6'
          }`}
        >
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-zinc-950 dark:text-white tracking-tight">
                  {title}
                </h1>
                {badge && (
                  <span
                    className={`px-2.5 py-0.5 rounded-none text-[10px] font-semibold border ${getBadgeClasses(
                      badgeColor
                    )}`}
                  >
                    {badge}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Project: <span className="font-semibold text-zinc-700 dark:text-zinc-300">{project?.name || projectId || 'Project'}</span>
                {project?.clientId && (
                  <> <span className="font-mono text-[10px]">({project.clientId})</span></>
                )}
              </p>
            </div>

            {action && <div className="shrink-0">{action}</div>}
          </div>

          {children}
        </main>
      </div>

      {/* 3. Mobile Native Bottom Navigation */}
      {bottomNav}
    </div>
  );
}

export default AppShellLayout;
