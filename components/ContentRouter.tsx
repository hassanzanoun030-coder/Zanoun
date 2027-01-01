
import React, { Suspense, lazy, useCallback, useEffect, useMemo, FC, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../AppContext';
import { isRestrictedManagerUser } from '../types';
import Sidebar from './Sidebar';
import ZLogo from './ZLogo';
import TopBar from './TopBar';
import SubHeader from './SubHeader';
import ConfirmDialog from './ConfirmDialog';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { AnimatePresence, motion } from 'framer-motion';
import { RunningOrdersTicker } from './RunningOrdersTicker';
import { HiddenPrinter } from './HiddenPrinter';
import { QuotationEmailAutomator } from './QuotationEmailAutomator';
import { ChevronUp, ChevronDown, Menu, X } from 'lucide-react';
import { AccountingRoute } from './AccountingRoute';
import { SettingsSoloStrip } from './SettingsSoloStrip';
import Settings from '../pages/Settings';
import LoadingPanel from './common/LoadingPanel';

// Lazy load pages
const Login = lazy(() => import('../pages/Login'));
const ModuleHub = lazy(() => import('../pages/DepartmentsHub'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const POS = lazy(() => import('../pages/POS'));
const Inventory = lazy(() => import('../pages/Inventory'));
const Clients = lazy(() => import('../pages/Clients'));
const Reports = lazy(() => import('../pages/Reports'));
const Devices = lazy(() => import('../pages/Devices'));
const Customers = lazy(() => import('../pages/Customers'));
const Transport = lazy(() => import('../pages/Transport'));

const Orders = lazy(() => import('../pages/Orders'));
const Purchases = lazy(() => import('../pages/Purchases'));
const Maintenance = lazy(() => import('../pages/Maintenance'));
const UsersManager = lazy(() => import('../pages/UsersManager'));
const Costs = lazy(() => import('../pages/Costs'));
const Employees = lazy(() => import('../pages/Employees'));
const Purchasing = lazy(() => import('../pages/Purchasing'));
const FinishedProducts = lazy(() => import('../pages/FinishedProducts'));
const Catalog = lazy(() => import('../pages/Catalog'));
const Preview = lazy(() => import('../pages/Preview'));
const SalesReps = lazy(() => import('../pages/SalesReps'));
const Quotations = lazy(() => import('../pages/Quotations'));
const Messages = lazy(() => import('../pages/Messages'));
const Invoices = lazy(() => import('../pages/Invoices'));
const CustomerOrdersReport = lazy(() => import('./reports/CustomerOrdersReport'));
const CustomerQuotationsReport = lazy(() => import('./reports/CustomerQuotationsReport'));
const RepresentativeOrdersReport = lazy(() => import('./reports/RepresentativeOrdersReport'));
const RepresentativeQuotationsReport = lazy(() => import('./reports/RepresentativeQuotationsReport'));
const SettingsPasswordGate = lazy(() => import('./settings/SettingsPasswordGate'));
const OvertimeDetails = lazy(() => import('../pages/OvertimeDetails'));

const PageLoader = () => <LoadingPanel variant="page" />;

const ModuleHubLoadingFallback: FC<{ isAr: boolean; onContinue: () => void }> = ({ isAr, onContinue }) => {
  const [hasTimedOut, setHasTimedOut] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setHasTimedOut(true), 10000);
    return () => window.clearTimeout(timeout);
  }, []);

  if (!hasTimedOut) return <PageLoader />;

  return (
    <LoadingPanel
      isAr={isAr}
      status="error"
      title={isAr ? 'تعذر تحميل مركز الإدارات' : 'Could not load the departments hub'}
      message={isAr
        ? 'استغرق تحميل مركز الإدارات وقتًا أطول من المتوقع. يمكنك فتح لوحة المبيعات للمتابعة.'
        : 'The departments hub is taking longer than expected. Open the sales dashboard to continue.'}
    >
      <button
        type="button"
        onClick={onContinue}
        className="rounded-xl bg-[#702638] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#5B1D2D]"
      >
        {isAr ? 'فتح لوحة المبيعات' : 'Open sales dashboard'}
      </button>
    </LoadingPanel>
  );
};

export const ContentRouter: FC<{ onOpenChat?: () => void }> = ({ onOpenChat }) => {
  const { t } = useTranslation();
  const { 
    user, setUser, settings, updateSettings, activeTab, setActiveTab, showModuleHub, setShowModuleHub,
    dashboardSoloMode, setDashboardSoloMode,
    setModuleLaunchedFromHub,
    restrictedManagerProductionAccess,
    hubFocusMode, setHubFocusMode,
    setAccountingPendingView,
    confirmState, setConfirmState, isAr, isSidebarCollapsed, 
    isFiltersBarHidden, setIsFiltersBarHidden, isHeaderHidden,
    isFullScreenView,
    previewData,
    customerToViewOrders,
    setCustomerToViewOrders,
    customerToViewQuotations,
    setCustomerToViewQuotations,
    repToViewOrders,
    setRepToViewOrders,
    repToViewQuotations,
    setRepToViewQuotations
  } = useApp();
  const [settingsAuthorized, setSettingsAuthorized] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const filterTogglePointerStartRef = useRef<number | null>(null);
  const suppressFilterToggleClickRef = useRef(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const appShellRef = useRef<HTMLDivElement>(null);
  const handleFilterToggleClick = () => {
    if (suppressFilterToggleClickRef.current) {
      suppressFilterToggleClickRef.current = false;
      return;
    }
    setIsFiltersBarHidden(!isFiltersBarHidden);
  };
  const handleFilterTogglePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isFiltersBarHidden || event.button !== 0) return;
    filterTogglePointerStartRef.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handleFilterTogglePointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const startX = filterTogglePointerStartRef.current;
    filterTogglePointerStartRef.current = null;
    if (startX !== null && event.clientX - startX >= 24) {
      suppressFilterToggleClickRef.current = true;
      setIsFiltersBarHidden(false);
    }
  };
  const horizontalTouchRef = useRef<{
    container: HTMLElement;
    startX: number;
    startY: number;
    lastX: number;
    axis: 'x' | 'y' | null;
  } | null>(null);
  useEffect(() => {
    const closeMenuOnDesktop = () => {
      if (window.innerWidth >= 768) setIsMobileMenuOpen(false);
    };
    const closeMenuOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    window.addEventListener('resize', closeMenuOnDesktop);
    window.addEventListener('keydown', closeMenuOnEscape);
    return () => {
      window.removeEventListener('resize', closeMenuOnDesktop);
      window.removeEventListener('keydown', closeMenuOnEscape);
    };
  }, []);
  useEffect(() => {
    const handleTouchStart = (event: TouchEvent) => {
      horizontalTouchRef.current = null;
      if (event.touches.length !== 1 || !(event.target instanceof Element)) return;

      const target = event.target;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;

      const main = target.closest<HTMLElement>('.app-shell main, .app-settings-shell main');
      if (!main) return;

      let container: HTMLElement | null = null;
      let current: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
      while (current && main.contains(current)) {
        const overflowX = window.getComputedStyle(current).overflowX;
        if (
          current.scrollWidth > current.clientWidth + 1 &&
          (overflowX === 'auto' || overflowX === 'scroll')
        ) {
          container = current;
          break;
        }
        if (current === main) break;
        current = current.parentElement;
      }

      if (!container && main.scrollWidth > main.clientWidth + 1) {
        container = main;
      }
      if (!container) return;

      const touch = event.touches[0];
      horizontalTouchRef.current = {
        container,
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        axis: null,
      };
    };

    const handleTouchMove = (event: TouchEvent) => {
      const gesture = horizontalTouchRef.current;
      if (!gesture || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const deltaX = touch.clientX - gesture.startX;
      const deltaY = touch.clientY - gesture.startY;

      if (!gesture.axis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) > 8) {
        gesture.axis = Math.abs(deltaX) > Math.abs(deltaY) * 1.1 ? 'x' : 'y';
      }

      if (gesture.axis === 'x') {
        if (event.cancelable) event.preventDefault();
        gesture.container.scrollLeft -= touch.clientX - gesture.lastX;
      }

      gesture.lastX = touch.clientX;
    };

    const clearTouchGesture = () => {
      horizontalTouchRef.current = null;
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', clearTouchGesture, { passive: true });
    document.addEventListener('touchcancel', clearTouchGesture, { passive: true });
    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', clearTouchGesture);
      document.removeEventListener('touchcancel', clearTouchGesture);
    };
  }, []);

  const handleSidebarResize = useCallback((width: number, commit: boolean) => {
    appShellRef.current?.style.setProperty('--sidebar-width', `${width}px`);
    appShellRef.current?.style.setProperty('--sidebar-expanded-width', `${width}px`);
    const content = appShellRef.current?.querySelector<HTMLElement>('#print-content');
    if (content) content.style.transition = commit ? '' : 'none';
    if (commit) updateSettings({ mainMenuSize: width });
  }, [updateSettings]);
  const userPermissions = user?.permissions ?? {
    pos: 'none',
    orders: 'none',
    purchases: 'none',
    purchasing: 'none',
    inventory: 'none',
    finishedProducts: 'none',
    costs: 'none',
    employees: 'none',
    clients: 'none',
    customers: 'none',
    reports: 'none',
    maintenance: 'none',
    settings: 'none',
    sales: 'none',
    salesReps: 'none',
    invoices: 'none',
    signatures: 'none',
    messages: 'none',
    quotations: 'none',
  };
  const isRestrictedManager = isRestrictedManagerUser(user);

  const isServerRuntime = typeof window !== 'undefined' && (
    window.location.pathname === '/server' ||
    new URLSearchParams(window.location.search).get('mode') === 'server'
  );
  const isServerDataMode = typeof window !== 'undefined' &&
    localStorage.getItem('zanoun_shared_mode') === 'true';
  const hideClientSettings = isServerDataMode && !isServerRuntime;

  // Reset authorization when leaving settings tab
  useEffect(() => {
    if (activeTab !== 'settings') {
      setSettingsAuthorized(false);
    }
  }, [activeTab]);

  useEffect(() => {
    const restrictedTabs = ['accounting', 'costs', 'quotations', 'purchases', 'purchasing', 'inventory', 'finished-products', 'catalog'];
    if (!isRestrictedManager || restrictedManagerProductionAccess || !restrictedTabs.includes(activeTab)) return;

    setActiveTab('sales');
    setDashboardSoloMode(true);
    setHubFocusMode(null);
  }, [activeTab, isRestrictedManager, restrictedManagerProductionAccess, setActiveTab, setDashboardSoloMode, setHubFocusMode]);

  useEffect(() => {
    if (hideClientSettings && activeTab === 'settings') {
      setActiveTab('sales');
    }
  }, [hideClientSettings, activeTab, setActiveTab]);

  // تحسين استهلاك الذاكرة: تنظيف مراجع التقارير الثقيلة عند الانتقال بين الصفحات الرئيسية
  // هذا يضمن إلغاء تحميل (Unmount) مكونات التقارير الضخمة فور تغيير التبويب لخفض ضغط الذاكرة
  useEffect(() => {
    if (customerToViewOrders || customerToViewQuotations || repToViewOrders || repToViewQuotations) {
      setCustomerToViewOrders(null);
      setCustomerToViewQuotations(null);
      setRepToViewOrders(null);
      setRepToViewQuotations(null);
    }
  }, [activeTab, setCustomerToViewOrders, setCustomerToViewQuotations, setRepToViewOrders, setRepToViewQuotations]);

  // Idle Timeout Logic
  useEffect(() => {
    if (!user || !settings.idleTimeout || settings.idleTimeout <= 0) return;

    let timeoutId: NodeJS.Timeout;

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setUser(null);
        setShowModuleHub(false);
        setDashboardSoloMode(false);
        setModuleLaunchedFromHub(false);
        setHubFocusMode(null);
        setAccountingPendingView(null);
        setActiveTab('sales');
      }, settings.idleTimeout * 60 * 1000);
    };

    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach(event => window.addEventListener(event, resetTimer));

    resetTimer();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [user, settings.idleTimeout, setUser, setActiveTab, setShowModuleHub, setDashboardSoloMode, setModuleLaunchedFromHub, setHubFocusMode]);

  useEffect(() => {
    if (activeTab !== 'sales') setDashboardSoloMode(false);
  }, [activeTab, setDashboardSoloMode]);

  const isHubFocusChromeLayout = useMemo(() => {
    if (activeTab === 'sales' && dashboardSoloMode) return true;
    if (hubFocusMode === 'employees' && activeTab === 'employees') return true;
    if (hubFocusMode === 'purchasing' && (activeTab === 'purchasing' || activeTab === 'purchases')) return true;
    if (
      hubFocusMode === 'warehouses' &&
      (activeTab === 'inventory' || activeTab === 'finished-products' || activeTab === 'catalog')
    )
      return true;
    return false;
  }, [activeTab, dashboardSoloMode, hubFocusMode]);

  const hubFocusInner = useMemo(() => {
    switch (activeTab) {
      case 'sales':
        return <Dashboard />;
      case 'employees':
        return <Employees />;
      case 'purchasing':
        return <Purchasing />;
      case 'purchases':
        return <Purchases />;
      case 'inventory':
        return <Inventory />;
      case 'finished-products':
        return <FinishedProducts />;
      case 'catalog':
        return <Catalog />;
      default:
        return <Dashboard />;
    }
  }, [activeTab]);

  const renderContent = useMemo(() => {
    if (customerToViewOrders) return <CustomerOrdersReport />;
    if (customerToViewQuotations) return <CustomerQuotationsReport />;
    if (repToViewOrders) return <RepresentativeOrdersReport />;
    if (repToViewQuotations) return <RepresentativeQuotationsReport />;

    switch (activeTab) {
      case 'pos': return <POS />;
      case 'sales': return <Dashboard />;
      case 'orders': return <Orders />;
      case 'purchases': return <Purchases />;
      case 'purchasing': return <Purchasing />;
      case 'maintenance': return <Maintenance />;
      case 'inventory': return <Inventory />;
      case 'finished-products': return <FinishedProducts />;
      case 'catalog': return <Catalog />;
      case 'costs': return <Costs />;
      case 'accounting':
        /* وضع المحاسبة الكامل يُعرض عبر AccountingRoute قبل هيكل التطبيق العام */
        return <Dashboard />;
      case 'employees': return <Employees />;
      case 'devices': return <Devices />;
      case 'sales-reps': return <SalesReps />;
      case 'clients': return <Clients />;
      case 'customers': return <Customers />;
      case 'invoices': return <Invoices />;
      case 'quotations': return <Quotations />;
      case 'messages': return <Messages />;
      case 'reports': return <Reports />;
      case 'transport': return <Transport />;
      case 'overtime-details': return <OvertimeDetails />;
      case 'employee-reports': return <Reports initialTab="employees" />;
      case 'settings':
        /* إعدادات المطوّر تُعرض في وضع منفصل من مركز الإدارات */
        return <Dashboard />;
      case 'users-manager': 
        if (user?.role !== 'hassan') return <Dashboard />;
        return <UsersManager />;
      case 'preview': return <Preview />;
      default: return <Dashboard />;
    }
  }, [activeTab, customerToViewOrders, customerToViewQuotations, repToViewOrders, repToViewQuotations, user?.role, user?.permissions.costs, user?.permissions.quotations]);

  if (!user) return <Login />;

  if (showModuleHub) {
    return (
      <Suspense fallback={
        <ModuleHubLoadingFallback
          isAr={isAr}
          onContinue={() => {
            setShowModuleHub(false);
            setActiveTab('sales');
          }}
        />
      }>
        <ModuleHub />
      </Suspense>
    );
  }

  const canUseAccounting =
    user &&
    (user.role === 'hassan' ||
      (user.role === 'manager' && (!isRestrictedManager || restrictedManagerProductionAccess)) ||
      userPermissions.costs !== 'none' ||
      userPermissions.quotations !== 'none');

  if (activeTab === 'accounting' && canUseAccounting) {
    return (
      <>
        <AccountingRoute />
        <ConfirmDialog
          isOpen={confirmState.isOpen}
          title={confirmState.title}
          message={confirmState.message}
          type={confirmState.type}
          isAr={isAr}
          showInput={confirmState.showInput}
          inputPlaceholder={confirmState.inputPlaceholder}
          inputRequired={confirmState.inputRequired}
          initialValue={confirmState.initialValue}
          inputType={confirmState.inputType}
          confirmText={confirmState.confirmText}
          cancelText={confirmState.cancelText}
          brandLogo={settings.developerLogo || settings.logo}
          onConfirm={(val) => {
            confirmState.resolve(true, val);
            setConfirmState((prev) => ({ ...prev, isOpen: false }));
          }}
          onCancel={() => {
            confirmState.resolve(false);
            setConfirmState((prev) => ({ ...prev, isOpen: false }));
          }}
        />
      </>
    );
  }

  if (isHubFocusChromeLayout && user && !showModuleHub) {
    return (
      <>
        <div
          ref={appShellRef}
          className="app-shell app-shell-focus flex h-screen min-h-0 bg-[var(--bg)] selection:bg-blue-200 selection:text-blue-900 overflow-hidden relative"
          dir={settings.language === 'ar' ? 'rtl' : 'ltr'}
          style={
            {
              minHeight: '100vh',
              '--top-bar-size': '0px',
              '--ticker-height': '0px',
            } as React.CSSProperties
          }
        >
          <style>
            {`
          @media print {
            @page {
              size: ${settings.printType === 'A4' ? 'A4' : settings.printType === 'Thermal' ? '80mm auto' : `${settings.customPrintWidth || 210}mm ${settings.customPrintHeight || 297}mm`} ${settings.printOrientation || 'portrait'};
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
            #print-content {
              width: 100% !important;
              height: auto !important;
              overflow: visible !important;
            }
          }
        `}
          </style>

          <div id="print-content" className="flex-1 flex flex-col overflow-hidden w-full min-h-screen">
            <div className="z-[60] bg-[var(--bg)] shrink-0 shadow-sm" ref={headerRef}>
              <div
                className={`mobile-filter-rail-container relative transition-all duration-150 ${isFiltersBarHidden ? 'h-2' : ''}`}
                data-filter-panel-hidden={isFiltersBarHidden}
              >
                {!isFiltersBarHidden && <SubHeader />}
                <button
                  type="button"
                  onClick={handleFilterToggleClick}
                  onPointerDown={handleFilterTogglePointerDown}
                  onPointerUp={handleFilterTogglePointerUp}
                  onPointerCancel={() => {
                    filterTogglePointerStartRef.current = null;
                  }}
                  aria-label={isFiltersBarHidden ? t('common.showFiltersBar') : t('common.hideFiltersBar')}
                  aria-expanded={!isFiltersBarHidden}
                  className={`mobile-filter-rail-toggle absolute inset-y-0 z-[60] w-4 bg-white/90 backdrop-blur-sm shadow-sm border-gray-200 flex items-center justify-center text-gray-400 hover:text-blue-600 opacity-0 hover:opacity-100 transition-all duration-150 print:hidden group
                ${isFiltersBarHidden ? 'h-8 top-1/2 -translate-y-1/2 rounded-md' : 'h-full'}
                rtl:right-0 rtl:border-l ltr:left-0 ltr:border-r`}
                  title={isFiltersBarHidden ? t('common.showFiltersBar') : t('common.hideFiltersBar')}
                >
                  <div className="transition-transform duration-150 group-hover:scale-125">
                    {isFiltersBarHidden ? <ChevronDown size={14} strokeWidth={3} /> : <ChevronUp size={14} strokeWidth={3} />}
                  </div>
                </button>
              </div>
            </div>

            <div className="app-content-shell flex-1 flex flex-col overflow-hidden relative">
              <main
                className="flex-1 overflow-y-auto scrollbar-left custom-scrollbar icon-custom-size pb-4 flex flex-col"
                style={
                  {
                    minHeight: 'calc(100vh - var(--filter-bar-size))',
                    maxHeight: 'calc(100vh - var(--filter-bar-size))',
                    fontFamily: settings.pageFont || 'sans-serif',
                    fontSize: Math.max(settings.pageFontSize, 14),
                    color: settings.pageFontColor,
                  } as React.CSSProperties
                }
              >
                <div
                  style={{ minHeight: 0 }}
                  className="flex-1 flex flex-col w-full relative px-2 pt-1"
                >
                  <ErrorBoundary>
                    <div key={`hub-focus-${activeTab}`} className="flex-1 flex flex-col">
                      <Suspense fallback={<PageLoader />}>{hubFocusInner}</Suspense>
                    </div>
                  </ErrorBoundary>
                </div>
              </main>
            </div>
          </div>
        </div>
        <HiddenPrinter />
        {previewData?.type && previewData.type !== 'image' && activeTab !== 'preview' && (
          <Suspense fallback={null}><Preview overlayMode /></Suspense>
        )}
        <QuotationEmailAutomator />
        <ConfirmDialog
          isOpen={confirmState.isOpen}
          title={confirmState.title}
          message={confirmState.message}
          type={confirmState.type}
          isAr={isAr}
          showInput={confirmState.showInput}
          inputPlaceholder={confirmState.inputPlaceholder}
          inputRequired={confirmState.inputRequired}
          initialValue={confirmState.initialValue}
          inputType={confirmState.inputType}
          confirmText={confirmState.confirmText}
          cancelText={confirmState.cancelText}
          brandLogo={settings.developerLogo || settings.logo}
          onConfirm={(val) => {
            confirmState.resolve(true, val);
            setConfirmState((prev) => ({ ...prev, isOpen: false }));
          }}
          onCancel={() => {
            confirmState.resolve(false);
            setConfirmState((prev) => ({ ...prev, isOpen: false }));
          }}
        />
      </>
    );
  }

  if (activeTab === 'settings' && user?.role === 'hassan' && !showModuleHub && !hideClientSettings) {
    return (
      <>
        <div
          className="app-settings-shell flex flex-col min-h-screen bg-[var(--bg)] selection:bg-blue-200 selection:text-blue-900 overflow-hidden"
          dir={settings.language === 'ar' ? 'rtl' : 'ltr'}
          style={
            {
              '--top-bar-size': `${settings.topBarSize}px`,
            } as React.CSSProperties
          }
        >
          <style>
            {`
          @media print {
            @page {
              size: ${settings.printType === 'A4' ? 'A4' : settings.printType === 'Thermal' ? '80mm auto' : `${settings.customPrintWidth || 210}mm ${settings.customPrintHeight || 297}mm`} ${settings.printOrientation || 'portrait'};
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
            #print-content {
              width: 100% !important;
              height: auto !important;
              overflow: visible !important;
            }
          }
        `}
          </style>

          <div id="print-content" className="flex flex-col flex-1 min-h-screen w-full overflow-hidden">
            <SettingsSoloStrip />
            <main
              className="flex-1 overflow-y-auto scrollbar-left custom-scrollbar icon-custom-size px-2 pt-1 pb-4"
              style={
                {
                  minHeight: 'calc(100vh - var(--top-bar-size))',
                  maxHeight: 'calc(100vh - var(--top-bar-size))',
                  fontFamily: settings.pageFont || 'sans-serif',
                  fontSize: Math.max(settings.pageFontSize, 14),
                  color: settings.pageFontColor,
                } as React.CSSProperties
              }
            >
              <ErrorBoundary>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={settingsAuthorized ? 'settings-body' : 'settings-gate'}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="flex-1 flex flex-col min-h-0"
                  >
                    <Suspense fallback={<PageLoader />}>
                      {settingsAuthorized ? (
                        <Settings />
                      ) : (
                        <SettingsPasswordGate onAuthorized={() => setSettingsAuthorized(true)} />
                      )}
                    </Suspense>
                  </motion.div>
                </AnimatePresence>
              </ErrorBoundary>
            </main>
          </div>
        </div>
        <HiddenPrinter />
        <QuotationEmailAutomator />
        <ConfirmDialog
          isOpen={confirmState.isOpen}
          title={confirmState.title}
          message={confirmState.message}
          type={confirmState.type}
          isAr={isAr}
          showInput={confirmState.showInput}
          inputPlaceholder={confirmState.inputPlaceholder}
          inputRequired={confirmState.inputRequired}
          initialValue={confirmState.initialValue}
          inputType={confirmState.inputType}
          confirmText={confirmState.confirmText}
          cancelText={confirmState.cancelText}
          brandLogo={settings.developerLogo || settings.logo}
          onConfirm={(val) => {
            confirmState.resolve(true, val);
            setConfirmState((prev) => ({ ...prev, isOpen: false }));
          }}
          onCancel={() => {
            confirmState.resolve(false);
            setConfirmState((prev) => ({ ...prev, isOpen: false }));
          }}
        />
      </>
    );
  }

  return (
    <div 
      className="app-shell flex h-screen min-h-0 bg-[var(--bg)] selection:bg-blue-200 selection:text-blue-900 overflow-hidden relative"
      dir={settings.language === 'ar' ? 'rtl' : 'ltr'}
      style={{
        minHeight: '100vh',
        '--sidebar-width': isSidebarCollapsed ? '68px' : `${settings.mainMenuSize}px`,
        '--sidebar-expanded-width': `${settings.mainMenuSize}px`,
        '--sidebar-collapsed-width': '68px',
        '--ticker-height': settings.showMarquee ? `max(24px, ${settings.marqueeSize * 1.8}px)` : '0px'
      } as React.CSSProperties}
    >
      <style>
        {`
          #print-content {
            transition: margin 150ms ease;
          }

          @media print {
            @page {
              size: ${settings.printType === 'A4' ? 'A4' : settings.printType === 'Thermal' ? '80mm auto' : `${settings.customPrintWidth || 210}mm ${settings.customPrintHeight || 297}mm`} ${settings.printOrientation || 'portrait'};
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
            #print-content {
              width: 100% !important;
              height: auto !important;
              overflow: visible !important;
            }
          }
        `}
      </style>

      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onResize={handleSidebarResize}
        isMobileMenuOpen={isMobileMenuOpen}
        onMobileMenuClose={() => setIsMobileMenuOpen(false)}
      />
      {isHeaderHidden && (
        <button
          type="button"
          className="mobile-nav-toggle mobile-nav-toggle-floating"
          onClick={() => setIsMobileMenuOpen(open => !open)}
          aria-label={isMobileMenuOpen ? (isAr ? 'إغلاق القائمة' : 'Close navigation menu') : (isAr ? 'فتح القائمة' : 'Open navigation menu')}
          aria-expanded={isMobileMenuOpen}
          aria-controls="app-sidebar-nav"
        >
          {isMobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      )}
      {/* floating logo removed per user request */}
      
      <div 
        id="print-content" 
        className="flex-1 flex flex-col min-h-0 overflow-hidden relative"
        style={isAr ? { marginRight: 'calc(var(--sidebar-width))' } : { marginLeft: 'calc(var(--sidebar-width))' }}
      >
        {/* Fixed Header - Starts after Sidebar */}
        <div 
          className="z-[60] bg-[var(--bg)] shrink-0 shadow-sm" 
          ref={headerRef}
        >
          <TopBar
            onOpenChat={onOpenChat}
            isMobileMenuOpen={isMobileMenuOpen}
            onToggleMobileMenu={() => setIsMobileMenuOpen(open => !open)}
          />
          
          {/* Filters Bar with Toggle */}
          <div
            className={`mobile-filter-rail-container relative transition-all duration-150 ${isFiltersBarHidden ? 'h-2' : ''}`}
            data-filter-panel-hidden={isFiltersBarHidden}
          >
            {!isFiltersBarHidden && <SubHeader />}
            <button 
              onClick={handleFilterToggleClick}
              onPointerDown={handleFilterTogglePointerDown}
              onPointerUp={handleFilterTogglePointerUp}
              onPointerCancel={() => {
                filterTogglePointerStartRef.current = null;
              }}
              aria-label={isFiltersBarHidden ? t('common.showFiltersBar') : t('common.hideFiltersBar')}
              aria-expanded={!isFiltersBarHidden}
              className={`mobile-filter-rail-toggle absolute inset-y-0 z-[60] w-4 bg-white/90 backdrop-blur-sm shadow-sm border-gray-200 flex items-center justify-center text-gray-400 hover:text-blue-600 opacity-0 hover:opacity-100 transition-all duration-150 print:hidden group
                ${isFiltersBarHidden ? 'h-8 top-1/2 -translate-y-1/2 rounded-md' : 'h-full'}
                rtl:right-0 rtl:border-l ltr:left-0 ltr:border-r`}
              title={isFiltersBarHidden ? t('common.showFiltersBar') : t('common.hideFiltersBar')}
            >
              <div className="transition-transform duration-150 group-hover:scale-125">
                {isFiltersBarHidden ? <ChevronDown size={14} strokeWidth={3} /> : <ChevronUp size={14} strokeWidth={3} />}
              </div>
            </button>
          </div>

        </div>

        <div className="app-content-shell flex-1 min-h-0 flex flex-col overflow-hidden relative">

          <main 
            className={`flex-1 min-h-0 ${activeTab === 'pos' && isFullScreenView ? 'overflow-hidden pb-0' : 'overflow-y-auto pb-4'} scrollbar-left custom-scrollbar icon-custom-size flex flex-col`}
            style={{
              minHeight: 0,
              maxHeight: 'none',
              fontFamily: settings.pageFont || 'sans-serif',
              fontSize: Math.max(settings.pageFontSize, 14),
              color: settings.pageFontColor
            } as React.CSSProperties}
          >
            <div style={{ minHeight: 0 }} className="flex-1 flex flex-col w-full px-2 pt-1 relative">
              <ErrorBoundary key={activeTab}>
                <div key={activeTab} className="app-page-transition flex-1 min-h-0 flex flex-col">
                  <Suspense fallback={<PageLoader />}>
                    {renderContent}
                  </Suspense>
                </div>
              </ErrorBoundary>
            </div>
          </main>
          <RunningOrdersTicker />
        </div>
      </div>

      <HiddenPrinter />
      {previewData?.type && previewData.type !== 'image' && activeTab !== 'preview' && (
        <Suspense fallback={null}><Preview overlayMode /></Suspense>
      )}
      <QuotationEmailAutomator />
      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        type={confirmState.type}
        isAr={isAr}
        showInput={confirmState.showInput}
        inputPlaceholder={confirmState.inputPlaceholder}
        inputRequired={confirmState.inputRequired}
        initialValue={confirmState.initialValue}
        inputType={confirmState.inputType}
        confirmText={confirmState.confirmText}
        cancelText={confirmState.cancelText}
        brandLogo={settings.developerLogo || settings.logo}
        onConfirm={(val) => {
          confirmState.resolve(true, val);
          setConfirmState(prev => ({ ...prev, isOpen: false }));
        }}
        onCancel={() => {
          confirmState.resolve(false);
          setConfirmState(prev => ({ ...prev, isOpen: false }));
        }}
      />
    </div>
  );
};
