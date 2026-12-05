'use client';

import React from 'react';
import { AppShellLayout } from '@/components/common/AppShellLayout';
import { PaySidebar } from '@/components/pay/PaySidebar';
import { PayBottomNav } from '@/components/pay/PayBottomNav';
import { createLazyView } from '@/lib/lazy';
import { useProject } from '@/context/ProjectContext';

const CouponsTab = createLazyView(
  () => import('@/components/apps/pay/CouponsTab').then((m) => m.CouponsTab),
  'table'
);

export default function PayCouponsPage() {
  const { project, projectId } = useProject();

  return (
    <AppShellLayout
      sidebar={<PaySidebar />}
      bottomNav={<PayBottomNav />}
      title="Coupons & Promotional Discounts"
      badge="Growth Engine"
      badgeColor="emerald"
    >
      <div className="p-6">
        <CouponsTab appId={project?.id || projectId} />
      </div>
    </AppShellLayout>
  );
}
