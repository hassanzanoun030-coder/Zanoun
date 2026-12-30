import React, { Suspense, useState, lazy, useEffect } from 'react';
import { useApp } from '../AppContext';
import { AccountingShell } from './AccountingShell';
import LoadingPanel from './common/LoadingPanel';
import type { AccountingTabId } from './accounting/accountingTabId';
import type { AccountingNavTarget } from './accounting/accountingSidebarMenu.config';

const AccountingSuite = lazy(() => import('../pages/AccountingSuite'));

const VALID_ACCOUNTING_VIEWS = new Set<AccountingTabId>([
  'dashboard',
  'quotations',
  'customers',
  'vendors',
  'chart',
  'journals',
  'ledger',
  'trial',
  'review',
  'reports',
  'configuration',
  'production',
]);

const PageLoader = () => <LoadingPanel variant="page" />;

/** مسار المحاسبة: شريط جانبي + المحتوى — بدون قوائم التطبيق العامة */
export const AccountingRoute: React.FC = () => {
  const { accountingPendingView, setAccountingPendingView, user } = useApp();
  const [nav, setNav] = useState<AccountingNavTarget>({ tab: 'dashboard' });

  useEffect(() => {
    if (!accountingPendingView) return;
    const next = accountingPendingView as AccountingTabId;
    if (!VALID_ACCOUNTING_VIEWS.has(next)) {
      setAccountingPendingView(null);
      return;
    }
    if (next === 'quotations' && user?.permissions.quotations === 'none') {
      setAccountingPendingView(null);
      return;
    }
    setNav({ tab: next, leaf: undefined });
    setAccountingPendingView(null);
  }, [accountingPendingView, setAccountingPendingView, user?.permissions.quotations]);

  return (
    <AccountingShell nav={nav} onNavigate={setNav}>
      <Suspense fallback={<PageLoader />}>
        <AccountingSuite sidebarMode nav={nav} onNavigate={setNav} />
      </Suspense>
    </AccountingShell>
  );
};
