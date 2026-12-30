import React, { useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../AppContext';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  GitBranch,
  BookMarked,
  FileSpreadsheet,
  Factory,
  LogOut,
  ArrowLeftCircle,
  LayoutGrid,
  Users,
  Building2,
  ClipboardCheck,
  Sliders,
  Search,
  Settings2,
  PenTool,
  ChevronDown,
} from 'lucide-react';
import ZLogo from './ZLogo';
import type { AccountingTabId } from './accounting/accountingTabId';
import type { AccountingMenuLeaf, AccountingNavTarget } from './accounting/accountingSidebarMenu.config';
import {
  ACCOUNTING_SIDEBAR_MENU,
  findNavLabels,
  groupMatchesActive,
  isNavItemActive,
} from './accounting/accountingSidebarMenu.config';

const TAB_FALLBACK_TITLE_KEY: Record<AccountingTabId, string> = {
  dashboard: 'acc_nav_dashboard',
  quotations: 'acc_nav_quotations',
  customers: 'acc_nav_customers',
  vendors: 'acc_nav_vendors',
  journals: 'acc_nav_journals',
  chart: 'acc_nav_chart',
  ledger: 'acc_nav_ledger',
  trial: 'acc_nav_trial',
  review: 'acc_nav_review',
  reports: 'acc_nav_reporting',
  configuration: 'acc_nav_configuration',
  production: 'acc_nav_production',
};

interface AccountingShellProps {
  children: React.ReactNode;
  nav: AccountingNavTarget;
  onNavigate: (target: AccountingNavTarget) => void;
}

/** نفس أسلوب القائمة الجانبية الرئيسية (إدارة الإنتاج): neu-flat، neu-button / neu-inset، شريط التمييز */
export const AccountingShell: React.FC<AccountingShellProps> = ({ children, nav, onNavigate }) => {
  const { t } = useTranslation();
  const {
    settings,
    user,
    logout,
    setActiveTab,
    setShowModuleHub,
    moduleLaunchedFromHub,
    isAr,
  } = useApp();
  const dir = settings.language === 'ar' ? 'rtl' : 'ltr';

  const sidebarW = Math.max(150, settings.mainMenuSize);

  const sidebarGroups = useMemo(() => {
    const qOk = user?.permissions.quotations !== 'none';
    return ACCOUNTING_SIDEBAR_MENU.filter((g) => !g.requiresQuotations || qOk);
  }, [user?.permissions.quotations]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const g of sidebarGroups) {
        if (groupMatchesActive(g, nav.tab, nav.leaf)) next[g.id] = true;
      }
      return next;
    });
  }, [nav.tab, nav.leaf, sidebarGroups]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const labels = findNavLabels(nav);
  const mainTitle = labels ? t(labels.groupLabelKey) : t(TAB_FALLBACK_TITLE_KEY[nav.tab]);
  const subTitle = labels && labels.itemLabelKey !== labels.groupLabelKey ? t(labels.itemLabelKey) : null;
  const showMainTitle = nav.tab !== 'quotations';

  const iconSz = settings.iconFontSize;

  const iconFor = (name: string) => {
    switch (name) {
      case 'dashboard':
        return <LayoutDashboard size={iconSz} />;
      case 'pen':
        return <PenTool size={iconSz} />;
      case 'users':
        return <Users size={iconSz} />;
      case 'building':
        return <Building2 size={iconSz} />;
      case 'bookMarked':
        return <BookMarked size={iconSz} />;
      case 'clipboard':
        return <ClipboardCheck size={iconSz} />;
      case 'spreadsheet':
        return <FileSpreadsheet size={iconSz} />;
      case 'sliders':
        return <Sliders size={iconSz} />;
      case 'factory':
        return <Factory size={iconSz} />;
      default:
        return <GitBranch size={iconSz} />;
    }
  };

  const marginMain: React.CSSProperties = isAr ? { marginRight: sidebarW } : { marginLeft: sidebarW };

  const groupHasActiveLeaf = (
    flatItems?: typeof ACCOUNTING_SIDEBAR_MENU[0]['flatItems'],
    sections?: typeof ACCOUNTING_SIDEBAR_MENU[0]['sections']
  ) => {
    const inFlat = flatItems?.some((i) => isNavItemActive(i, nav));
    const inSections = sections?.some((sec) => sec.items.some((i) => isNavItemActive(i, nav)));
    return !!(inFlat || inSections);
  };

  const renderLeaves = (
    groupId: string,
    sections?: typeof ACCOUNTING_SIDEBAR_MENU[0]['sections'],
    flatItems?: typeof ACCOUNTING_SIDEBAR_MENU[0]['flatItems']
  ) => {
    const isOpen = openGroups[groupId] ?? false;
    if (!isOpen) return null;

    const blocks: React.ReactNode[] = [];

    const leafBtn = (item: AccountingMenuLeaf, keySuffix: string) => {
      const active = isNavItemActive(item, nav);
      return (
        <button
          key={`${groupId}-${keySuffix}-${item.id}`}
          type="button"
          onClick={() => onNavigate({ tab: item.tab, leaf: item.leaf })}
          className={`w-full flex items-center px-3 rounded-xl relative transition-all duration-150 text-start min-w-0 border-4 border-blue-500 ${
            active
              ? 'neu-inset text-accent scale-[1.02]'
              : 'neu-button text-text-muted hover:text-accent hover:scale-[1.01]'
          }`}
          style={{
            fontFamily: settings.menuFont,
            fontSize: Math.max(10, (settings.menuSize || 12) - 2),
            minHeight: 'calc(var(--list-item-height, 52px) * 0.9)',
          }}
        >
          {active && (
            <motion.div
              layoutId="acc-nav-active-bar"
              className={`absolute ${isAr ? '-right-1' : '-left-1'} top-1/2 -translate-y-1/2 w-1.5 bg-accent rounded-full shadow-[0_0_15px_rgba(112,38,56,0.15)] z-10`}
              style={{ height: 'calc(var(--list-item-height, 52px) * 0.75)' }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          <span className="font-black truncate ps-1">{t(item.labelKey)}</span>
        </button>
      );
    };

    if (flatItems?.length) {
      blocks.push(
        <div key="flat" className="space-y-1 pt-1 pb-2">
          {flatItems.map((item) => leafBtn(item, 'flat'))}
        </div>
      );
    }

    if (sections) {
      for (const sec of sections) {
        blocks.push(
          <div key={(sec.labelKey || sec.items[0]?.id) as string} className="pt-2 pb-1 space-y-1">
            {sec.labelKey ? (
              <p className="px-3 pb-0.5 text-[8px] font-black uppercase tracking-widest text-gray-400">
                {t(sec.labelKey)}
              </p>
            ) : null}
            <div className="space-y-1">
              {sec.items.map((item) => leafBtn(item, 'sec'))}
            </div>
          </div>
        );
      }
    }

    return (
      <div
        className={`border-t border-white/35 bg-white/25 backdrop-blur-[2px] ${isAr ? 'pr-1 pl-1.5' : 'pl-1 pr-1.5'}`}
      >
        {blocks}
      </div>
    );
  };

  const groupRowActive = (groupId: string) =>
    sidebarGroups.find((g) => g.id === groupId && groupMatchesActive(g, nav.tab, nav.leaf));

  return (
    <div className="min-h-screen bg-[var(--bg)] overflow-hidden gpu-accelerated selection:bg-blue-200 selection:text-blue-900" dir={dir}>
      <aside
        style={{
          width: sidebarW,
          minWidth: sidebarW,
          top: 0,
          height: '100vh',
          boxSizing: 'border-box',
          paddingTop: 2,
        }}
        className="neu-flat flex flex-col px-3 py-1 fixed ltr:left-0 rtl:right-0 z-[70] print-hidden"
      >
        <div className="flex flex-col items-center text-center shrink-0 mb-1 px-1">
          <ZLogo size={96} />
          <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest mt-1 leading-tight">
            {t('acc_module_badge')}
          </p>
          <h2 className="text-[11px] font-black text-gray-700 truncate w-full">{t('accounting_suite_title')}</h2>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1 custom-scrollbar scrollbar-right min-h-0">
          {sidebarGroups.map((group) => {
            const expanded = openGroups[group.id] ?? false;
            const rowActive = !!groupRowActive(group.id);
            const singleLeaf = Boolean(group.flatItems?.length === 1 && !group.sections?.length);
            const showNested = Boolean(group.sections?.length || (group.flatItems && group.flatItems.length > 1));
            const nestedHasActive =
              showNested && expanded && groupHasActiveLeaf(group.flatItems, group.sections);
            const showBarOnGroup = rowActive && !nestedHasActive;

            return (
              <div key={group.id} className="rounded-xl overflow-hidden mb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (singleLeaf && group.flatItems?.[0]) {
                      const only = group.flatItems[0];
                      onNavigate({ tab: only.tab, leaf: only.leaf });
                      return;
                    }
                    if (showNested) toggleGroup(group.id);
                  }}
                  className={`w-full flex items-center gap-2 px-3 rounded-xl relative transition-all duration-150 border-4 border-blue-500 ${
                    showBarOnGroup
                      ? 'neu-inset text-accent scale-[1.02]'
                      : 'neu-button text-text-muted hover:text-accent hover:scale-[1.01]'
                  }`}
                  style={{
                    fontFamily: settings.menuFont,
                    fontSize: settings.menuSize,
                    minHeight: 'var(--list-item-height)',
                  }}
                >
                  {showBarOnGroup && (
                    <motion.div
                      layoutId="acc-nav-active-bar"
                      className={`absolute ${isAr ? '-right-1' : '-left-1'} top-1/2 -translate-y-1/2 w-1.5 bg-accent rounded-full shadow-[0_0_15px_rgba(112,38,56,0.15)] z-10`}
                      style={{ height: 'calc(var(--list-item-height) * 0.8)' }}
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    />
                  )}
                  {showNested ? (
                    <ChevronDown
                      size={Math.max(14, iconSz - 4)}
                      className={`shrink-0 text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
                    />
                  ) : (
                    <span className="w-4 shrink-0" />
                  )}
                  <span
                    className={`shrink-0 transition-transform duration-300 ${rowActive ? 'scale-110' : ''}`}
                    style={{
                      color: rowActive ? 'var(--accent)' : settings.iconFontColor,
                      fontFamily: settings.iconFont,
                    }}
                  >
                    {iconFor(group.icon)}
                  </span>
                  <span className={`font-black truncate flex-1 text-start ${rowActive ? 'translate-x-0.5' : ''}`}>
                    {t(group.labelKey)}
                  </span>
                </button>
                {showNested ? renderLeaves(group.id, group.sections, group.flatItems) : null}
              </div>
            );
          })}
        </nav>

        <div className="p-2 pt-2 space-y-1.5 shrink-0 border-t border-white/40">
          <p className="text-[10px] font-black text-gray-400 truncate px-2" title={user?.username}>
            {user?.username}
          </p>
          <button
            type="button"
            onClick={() => {
              setShowModuleHub(true);
              setActiveTab('sales');
            }}
            className="w-full rounded-xl py-2.5 px-3 flex items-center justify-center gap-2 text-[11px] font-black neu-button text-slate-700"
          >
            <LayoutGrid size={16} />
            {t('hub_title')}
          </button>
          {!moduleLaunchedFromHub && (
            <button
              type="button"
              onClick={() => {
                setShowModuleHub(false);
                setActiveTab('sales');
              }}
              className="w-full rounded-xl py-2.5 px-3 flex items-center justify-center gap-2 text-[11px] font-black neu-button text-blue-700 border border-blue-200/50"
            >
              <ArrowLeftCircle size={16} />
              {t('accounting_back_to_factory')}
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full rounded-xl py-2.5 px-3 flex items-center justify-center gap-2 text-[11px] font-black neu-button text-rose-600 border border-rose-200/60"
          >
            <LogOut size={16} />
            {t('logout')}
          </button>
        </div>
      </aside>

      <div className="min-h-screen flex flex-col transition-[margin] duration-200" style={marginMain}>
        <div className="shrink-0 z-10 flex flex-wrap items-center gap-3 px-4 py-2.5 bg-white/60 backdrop-blur-lg border-b border-gray-100/50 text-slate-800 print-hidden shadow-sm">
          {showMainTitle && (
            <div className="flex flex-col min-w-0 gap-0.5">
              <div className="flex items-center gap-2">
                <div className="w-1 h-4 bg-blue-500 rounded-full shrink-0" />
                <h1 className="text-sm sm:text-base font-black text-gray-800 tracking-tight truncate uppercase">
                  {mainTitle}
                </h1>
                <button
                  type="button"
                  onClick={() => onNavigate({ tab: 'configuration', leaf: 'cfg_taxes' })}
                  className="p-1.5 rounded-xl neu-button text-gray-400 hover:text-blue-600 shrink-0"
                  title={t('acc_nav_configuration')}
                >
                  <Settings2 size={18} />
                </button>
              </div>
              {subTitle ? <p className="text-xs font-bold text-blue-600 truncate ps-2">{subTitle}</p> : null}
            </div>
          )}
          <div className="flex-1 min-w-[120px] max-w-xl">
            <div className="flex items-center gap-2 rounded-2xl px-3 py-2 neu-inset border border-white/60">
              <Search size={16} className="text-gray-400 shrink-0" />
              <input
                type="search"
                readOnly
                className="flex-1 min-w-0 bg-transparent text-xs text-gray-500 outline-none cursor-default"
                placeholder={t('acc_subbar_search_placeholder')}
                aria-hidden
              />
            </div>
          </div>
        </div>

        <main className="flex-1 min-h-0 overflow-auto bg-[var(--bg)]">{children}</main>
      </div>
    </div>
  );
};

/** عرض القائمة يتبع إعدادات التطبيق `mainMenuSize` داخل الصدفة */
export const ACCOUNTING_SIDEBAR_WIDTH = 300;
