
import React, { useMemo } from 'react';
import { useApp, useAppChrome } from '../AppContext';
import { useTranslation } from 'react-i18next';

interface PageTitleBarProps {
  embedded?: boolean;
}

const PageTitleBar: React.FC<PageTitleBarProps> = React.memo(({ embedded = false }) => {
  const { pageTitleContent } = useAppChrome();
  const { activeTab, isTitleBarHidden } = useApp();
  const { t } = useTranslation();
  const hidePageTitleInFilterBar = embedded && [
    'sales',
    'sales-reps',
    'devices',
    'catalog',
    'costs',
    'clients',
    'customers',
    'invoices',
    'maintenance'
  ].includes(activeTab);

  const titleMap: Record<string, string> = useMemo(() => ({
    'sales': 'dashboard.title',
    'pos': 'production',
    'orders': 'orders.title',
    'purchases': 'rawMaterials',
    'purchasing': 'purchasing',
    'inventory': 'rawMaterialsStore',
    'finished-products': 'productsStore',
    'catalog': 'catalog',
    'reports': 'reports.productionReports',
    'employee-reports': 'reports.employeeReports',
    'costs': 'costs',
    'accounting': 'accounting_menu',
    'employees': 'staff',
    'clients': 'suppliers',
    'customers': 'customers',
    'maintenance': 'maintenance.title',
    'messages': 'automatedEmails',
    'settings': 'settings',
    'users-manager': 'usersManager',
    'preview': 'preview'
  }), []);

  const defaultTitle = (
    <div className="fc-page-default-title flex items-center gap-3">
      <div className="w-1 h-4 bg-blue-500 rounded-full" />
      <h1 className="text-sm font-black text-gray-700 leading-none uppercase tracking-tight">
        {t(titleMap[activeTab] || activeTab)}
      </h1>
    </div>
  );

  if (isTitleBarHidden) return null;

  const titleContent = (
    <>
      {!pageTitleContent && activeTab !== 'quotations' && defaultTitle}
      {pageTitleContent}
    </>
  );

  if (embedded) {
    return (
      <div className={`fc-titlebar-inline flex items-center shrink-0 min-w-0 ${hidePageTitleInFilterBar ? 'fc-titlebar-hide-page-title' : ''}`}>
        <div className="flex items-center gap-4 min-w-0">{titleContent}</div>
      </div>
    );
  }

  return (
    <div 
      className="bg-white/60 backdrop-blur-lg border-b border-gray-100/50 overflow-visible relative z-30 shadow-sm flex items-center py-1 fc-titlebar"
      style={{ minHeight: 'var(--title-bar-size)', boxSizing: 'border-box' }}
    >
      <div className="bar-inner w-full px-0 flex items-center justify-between flex-nowrap">
        <div className="flex-1 flex items-center gap-4 min-w-0">{titleContent}</div>
      </div>
    </div>
  );
});

export default PageTitleBar;
