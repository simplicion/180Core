'use client';

import React from 'react';
import { AppShellLayout } from '@/components/common/AppShellLayout';
import { PaySidebar } from '@/components/pay/PaySidebar';
import { PayBottomNav } from '@/components/pay/PayBottomNav';
import { createLazyView } from '@/lib/lazy';
import { useProject } from '@/context/ProjectContext';

const PaymentLinksTab = createLazyView(
  () => import('@/components/apps/pay/PaymentLinksTab').then((m) => m.PaymentLinksTab),
  'table'
);

export default function PayLinksPage() {
  const { project, projectId } = useProject();

  return (
    <AppShellLayout
      sidebar={<PaySidebar />}
      bottomNav={<PayBottomNav />}
      title="Hosted Payment Links"
      badge="Direct Checkout"
      badgeColor="purple"
    >
      <div className="p-6">
        <PaymentLinksTab appId={project?.id || projectId} />
      </div>
    </AppShellLayout>
  );
}
