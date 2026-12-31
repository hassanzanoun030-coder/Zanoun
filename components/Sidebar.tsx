
import React, { useMemo, useEffect, useRef, useState } from 'react';
import { useApp, useAppData, useAppChrome, productionManagementTabs } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  LayoutDashboard,
  LayoutGrid,
  DollarSign,
  ShoppingCart, 
  Package, 
  Users, 
  BarChart3, 
  Settings as SettingsIcon,
  Lock,
  ClipboardList,
  Eye,
  Factory,
  ShoppingBag,
  ShieldCheck,
  Wrench,
  Coins,
  Contact2,
  UserCheck,
  UserPlus,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Mail,
  FileText,
  PenTool,
  BookOpen,
  Truck,
  Images,
  X,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import pkg from '../package.json';
import { isRestrictedManagerUser } from '../types';
import { preloadPage } from '../src/utils/pagePreloader';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onResize: (width: number, commit: boolean) => void;
  isMobileMenuOpen: boolean;
  onMobileMenuClose: () => void;
}

type SidebarMenuItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
  show: boolean;
  locked?: boolean;
  alert?: boolean;
  isNew?: boolean;
  isStatic?: boolean;
};

const Sidebar: React.FC<SidebarProps> = React.memo(({ activeTab, setActiveTab, onResize, isMobileMenuOpen, onMobileMenuClose }) => {
  const { t } = useTranslation();
  const { settings, user, setHasUnseenPurchases, setHasUnseenPurchasing, setHasUnseenMaintenance, setHasUnseenCosts, setHasUnseenInventory, setHasUnseenOrders, clearSidebarItemNew, isSidebarCollapsed, setIsSidebarCollapsed, isTitleBarHidden, isFiltersBarHidden, isAr, setDashboardSoloMode, setShowModuleHub, moduleLaunchedFromHub, restrictedManagerProductionAccess, setRestrictedManagerProductionAccess, hubFocusMode, setHubFocusMode, setModuleLaunchedFromHub } = useApp();
  const { purchaseRequests, maintenanceRequests, purchaseOrders } = useAppData();
  const { hasUnseenPurchases, hasUnseenPurchasing, hasUnseenMaintenance, hasUnseenCosts, hasUnseenInventory, hasUnseenOrders, unseenSidebarItems } = useAppChrome();
  
  const topOffsetPx = 0;

  const isDept = user?.role === 'department';
  const isPurchasesMgr = user?.role === 'purchases_manager';
  const isAdmin = user?.role === 'hassan';
  const isRestrictedManager = isRestrictedManagerUser(user);
  const hasHubAccess = user && (user.role === 'hassan' || user.role === 'manager');
  const [sidebarWidth, setSidebarWidth] = useState(settings.mainMenuSize);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const resizeDragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
    width: number;
    moved: boolean;
  } | null>(null);
  const suppressToggleClickRef = useRef(false);

  useEffect(() => {
    if (activeTab !== 'catalog') clearSidebarItemNew(activeTab);
  }, [activeTab, clearSidebarItemNew]);

  useEffect(() => {
    if (!resizeDragRef.current) setSidebarWidth(settings.mainMenuSize);
  }, [settings.mainMenuSize]);

  const hasPendingPurchases = useMemo(() => purchaseRequests.some(r => r.status === 'pending' || r.status === 'sent'), [purchaseRequests]);
  const hasPendingPurchasing = useMemo(() => purchaseOrders.some(po => po.status === 'pending'), [purchaseOrders]);
  const hasPendingMaintenance = useMemo(() => maintenanceRequests.some(r => r.status === 'pending'), [maintenanceRequests]);
  const showFullSidebar = isMobileMenuOpen || !isSidebarCollapsed;
  const SidebarToggleIcon = isSidebarCollapsed
    ? (isAr ? ChevronLeft : ChevronRight)
    : (isAr ? ChevronRight : ChevronLeft);
  const fullSidebarWidth = `${sidebarWidth}px`;
  const collapsedSidebarWidth = '68px';

  const menuItems = useMemo<SidebarMenuItem[]>(() => [
    { id: 'sales', label: t('dashboard.title'), icon: <LayoutDashboard size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.sales !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.sales === 'none' },
    { id: 'quotations', label: t('quotations'), icon: <PenTool size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.quotations !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.quotations === 'none' },
    { id: 'orders', label: t('orders.title'), icon: <ClipboardList size={settings.iconFontSize} />, show: isRestrictedManager || (!isPurchasesMgr && user?.permissions.orders !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.orders === 'none', isNew: hasUnseenOrders },
    { id: 'pos', label: t('factorySections'), icon: <Factory size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.pos !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.pos === 'none' },
    { id: 'devices', label: isAr ? 'الأجهزة والمعدات' : 'Devices & Equipment', icon: <Wrench size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.pos !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.pos === 'none' },
    { id: 'purchases', label: isPurchasesMgr ? t('receipts') : t('rawMaterials'), icon: <ShoppingBag size={settings.iconFontSize} />, show: isRestrictedManager || isDept || isPurchasesMgr || user?.permissions.purchases !== 'none', locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.purchases === 'none', alert: hasPendingPurchases, isNew: hasUnseenPurchases },
    { id: 'purchasing', label: t('purchasing'), icon: <ShoppingCart size={settings.iconFontSize} />, show: isRestrictedManager || (!isRestrictedManager && (isAdmin || user?.role === 'manager')) || user?.permissions.purchasing !== 'none', locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.purchasing === 'none', alert: hasPendingPurchasing, isNew: hasUnseenPurchasing },
    { id: 'inventory', label: t('rawMaterialsStore'), icon: <Package size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.inventory !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.inventory === 'none', isNew: hasUnseenInventory },
    { id: 'finished-products', label: t('products'), icon: <Package size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.finishedProducts !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.finishedProducts === 'none' },
    { id: 'catalog', label: t('catalog'), icon: <Images size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.finishedProducts !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.finishedProducts === 'none' },
    { id: 'reports', label: t('followUp'), icon: <Eye size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.reports !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.reports === 'none' },
    { id: 'costs', label: t('costs.title'), icon: <Coins size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && ((!isRestrictedManager && (isAdmin || user?.role === 'manager')) || user?.permissions.costs !== 'none')), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.costs === 'none', isNew: hasUnseenCosts },
    { id: 'accounting', label: t('accounting_menu'), icon: <BookOpen size={settings.iconFontSize} />, show: false },
    { id: 'employees', label: t('staff'), icon: <Contact2 size={settings.iconFontSize} />, show: !isDept && !isPurchasesMgr && (isAdmin || user?.role === 'manager' || user?.permissions.employees !== 'none') },
    { id: 'sales-reps', label: t('salesReps'), icon: <UserPlus size={settings.iconFontSize} />, show: !isDept && !isPurchasesMgr && (isAdmin || user?.role === 'manager' || user?.permissions.salesReps !== 'none') },
    { id: 'clients', label: t('suppliers'), icon: <Users size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.clients !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.clients === 'none' },
    { id: 'customers', label: t('customers'), icon: <UserCheck size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.customers !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.customers === 'none' },
    { id: 'messages', label: t('messages'), icon: <Mail size={settings.iconFontSize} />, show: (isAdmin || user?.role === 'manager' || user?.permissions.messages !== 'none') },
    { id: 'invoices', label: isAr ? 'سندات تسليم' : 'Delivery Notes', icon: <FileText size={settings.iconFontSize} />, show: isRestrictedManager || (!isDept && !isPurchasesMgr && user?.permissions.invoices !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.invoices === 'none' },
    { id: 'transport', label: t('transport_menu'), icon: <Truck size={settings.iconFontSize} />, show: !isDept && !isPurchasesMgr && (isAdmin || user?.role === 'manager' || user?.permissions.orders !== 'none') },
    { id: 'maintenance', label: t('maintenance.title'), icon: <Wrench size={settings.iconFontSize} />, show: isRestrictedManager || (!isPurchasesMgr && user?.permissions.maintenance !== 'none'), locked: isRestrictedManager && !restrictedManagerProductionAccess && user?.permissions.maintenance === 'none', alert: hasPendingMaintenance, isNew: hasUnseenMaintenance },
    /* الإعدادات تُفتح من أيقونة مركز الإدارات فقط */
    { id: 'settings', label: t('settings'), icon: <SettingsIcon size={settings.iconFontSize} />, show: false },
    { id: 'version', label: t('version', { version: pkg.version }), icon: <HelpCircle size={settings.iconFontSize} />, show: true, isStatic: true },
  ], [t, settings.iconFontSize, isDept, isPurchasesMgr, user?.permissions, hasPendingPurchases, hasUnseenPurchases, isAdmin, isRestrictedManager, restrictedManagerProductionAccess, user?.role, hasPendingPurchasing, hasUnseenPurchasing, hasUnseenInventory, hasUnseenOrders, hasUnseenCosts, hasPendingMaintenance, hasUnseenMaintenance]);

  const sidebarTransition = {
    duration: 0.14,
    ease: [0.16, 1, 0.3, 1] as const,
  };

  const handleResizePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (isSidebarCollapsed || event.button !== 0) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    resizeDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: sidebarWidth,
      width: sidebarWidth,
      moved: false,
    };
    setIsResizingSidebar(true);
  };

  const handleResizePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = resizeDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const delta = isAr ? drag.startX - event.clientX : event.clientX - drag.startX;
    if (!drag.moved && Math.abs(delta) < 4) return;

    drag.moved = true;
    drag.width = Math.max(150, Math.min(400, Math.round(drag.startWidth + delta)));
    setSidebarWidth(drag.width);
    onResize(drag.width, false);
  };

  const finishResize = (pointerId: number) => {
    const drag = resizeDragRef.current;
    if (!drag || drag.pointerId !== pointerId) return;

    resizeDragRef.current = null;
    setIsResizingSidebar(false);
    if (!drag.moved) return;

    suppressToggleClickRef.current = true;
    window.setTimeout(() => {
      suppressToggleClickRef.current = false;
    }, 0);
    onResize(drag.width, true);
  };

  return (
    <>
    {isMobileMenuOpen && (
      <button
        type="button"
        className="mobile-sidebar-backdrop"
        onClick={onMobileMenuClose}
        aria-label={isAr ? 'إغلاق القائمة' : 'Close navigation menu'}
      />
    )}
    <motion.aside
      initial={false}
      data-mobile-open={isMobileMenuOpen ? 'true' : 'false'}
      data-sidebar-collapsed={isSidebarCollapsed && !isMobileMenuOpen ? 'true' : 'false'}
      animate={{
        width: showFullSidebar ? fullSidebarWidth : collapsedSidebarWidth,
        minWidth: showFullSidebar ? fullSidebarWidth : collapsedSidebarWidth,
      }}
      transition={isResizingSidebar ? { duration: 0 } : sidebarTransition}
      style={{
        top: '0px',
        height: '100vh',
        boxSizing: 'border-box',
        paddingTop: '2px',
        willChange: 'width, transform',
      }}
      className="app-sidebar neu-flat flex flex-col px-0 py-1 fixed ltr:left-0 rtl:right-0 z-50 print-hidden"
    >
      <button
        type="button"
        onClick={(event) => {
          if (isMobileMenuOpen) {
            onMobileMenuClose();
            return;
          }
          if (suppressToggleClickRef.current) {
            suppressToggleClickRef.current = false;
            event.preventDefault();
            return;
          }
          const nextCollapsed = !isSidebarCollapsed;
          setIsSidebarCollapsed(nextCollapsed);
        }}
        onPointerDown={event => {
          if (!isMobileMenuOpen) handleResizePointerDown(event);
        }}
        onPointerMove={handleResizePointerMove}
        onPointerUp={(event) => finishResize(event.pointerId)}
        onPointerCancel={(event) => finishResize(event.pointerId)}
        title={isMobileMenuOpen ? (isAr ? 'إغلاق القائمة' : 'Close menu') : isSidebarCollapsed ? t('expand') : t('collapse')}
        aria-label={isMobileMenuOpen ? (isAr ? 'إغلاق القائمة' : 'Close menu') : isSidebarCollapsed ? t('expand') : t('collapse')}
        aria-expanded={isMobileMenuOpen || !isSidebarCollapsed}
        aria-controls="app-sidebar-nav"
        className="group absolute top-1/2 z-[60] flex h-9 w-3 -translate-y-1/2 cursor-col-resize touch-none select-none items-center justify-center rounded-full border border-[#B8956D] bg-[#5F1F30] text-[#D5B58C] shadow-md transition-[width,height,background-color] duration-200 hover:h-11 hover:w-6 hover:bg-[#4F1928] focus-visible:h-11 focus-visible:w-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2"
        style={isAr ? { left: '0' } : { right: '0' }}
      >
        {isMobileMenuOpen ? <X size={16} /> : <SidebarToggleIcon
          size={14}
          className="h-2.5 w-2.5 text-[#D5B58C] transition-[width,height] duration-200 group-hover:h-3.5 group-hover:w-3.5 group-focus-visible:h-3.5 group-focus-visible:w-3.5"
        />}
      </button>

      <motion.div
        initial={false}
        animate={{
          opacity: showFullSidebar ? 1 : 0,
          height: showFullSidebar ? 'auto' : 0,
        }}
        transition={sidebarTransition}
        className="flex flex-col items-center mb-0 mt-0 text-center"
        style={{ marginTop: 0, overflow: 'hidden' }}
      >
        <span className="block font-serif text-[18px] font-black tracking-[0.08em] leading-none text-[#D5B58C]">
          ZANOUN
        </span>
      </motion.div>

      <motion.div
        initial={false}
        animate={{
          opacity: showFullSidebar ? 0 : 1,
          height: showFullSidebar ? 0 : 'auto',
        }}
        transition={sidebarTransition}
        className="flex flex-col items-center mb-1 mt-0"
        style={{ overflow: 'hidden' }}
      >
        <img
          src="./sidebar-logo.png?v=2"
          alt="Zanoun"
          className="sidebar-brand-logo block h-auto w-12 max-w-full object-contain"
        />
      </motion.div>

      <nav id="app-sidebar-nav" className={`sidebar-nav-scroll flex-1 min-h-0 ${isRestrictedManager ? 'space-y-1' : 'space-y-2'} overflow-x-hidden overflow-y-auto pe-0 custom-scrollbar scrollbar-right`}>
        {moduleLaunchedFromHub && !hubFocusMode && !productionManagementTabs.includes(activeTab as (typeof productionManagementTabs)[number]) && (
          <button
            type="button"
            onClick={() => {
              if (!hasHubAccess) {
                toast.error(t('no_permission') || 'No permission');
                return;
              }
              setDashboardSoloMode(false);
              setHubFocusMode(null);
              setRestrictedManagerProductionAccess(false);
              setModuleLaunchedFromHub(false);
              setShowModuleHub(true);
              onMobileMenuClose();
            }}
            title={hasHubAccess ? t('hub_title') : t('no_permission')}
            style={{
              fontFamily: settings.menuFont,
              fontSize: Math.max(settings.menuSize, 13),
              height: 'var(--list-item-height)',
            }}
            className={`w-full flex items-center px-0.5 rounded-lg relative transition-all duration-150 neu-button text-indigo-600 border-2 border-indigo-400/70 bg-indigo-50/50 mb-1 ${hasHubAccess ? 'hover:bg-indigo-50/80 hover:border-indigo-500' : 'opacity-60 cursor-not-allowed'}`}
          >
            <div
              className={`flex-shrink-0 ${!showFullSidebar ? 'mx-auto' : ''}`}
              style={{ color: 'var(--accent)', fontFamily: settings.iconFont }}
            >
              <LayoutGrid size={settings.iconFontSize} />
            </div>
            {showFullSidebar && (
              <span className="mx-0.5 font-black truncate">{t('hub_title')}</span>
            )}
            {!hasHubAccess && showFullSidebar && (
              <span className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400"><Lock size={14} /></span>
            )}
          </button>
        )}
        {menuItems.filter(item => item.show).map((item, idx) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id || `sidebar-item-${idx}`}
              onMouseEnter={() => !item.locked && preloadPage(item.id)}
              onFocus={() => !item.locked && preloadPage(item.id)}
              onClick={() => {
                if (item.isStatic) return;
                if (item.locked) {
                  toast.error(t('no_permission') || 'No permission');
                  return;
                }
                setDashboardSoloMode(false);
                setHubFocusMode(null);
                if (!restrictedManagerProductionAccess) setModuleLaunchedFromHub(false);
                setActiveTab(item.id);
                onMobileMenuClose();
                clearSidebarItemNew(item.id);
                if (item.id === 'orders') {
                  setHasUnseenOrders(false);
                }
                if (item.id === 'purchases') {
                  setHasUnseenPurchases(false);
                }
                if (item.id === 'purchasing') {
                  setHasUnseenPurchasing(false);
                }
                if (item.id === 'maintenance') {
                  setHasUnseenMaintenance(false);
                }
                if (item.id === 'costs') {
                  setHasUnseenCosts(false);
                }
                if (item.id === 'inventory') {
                  setHasUnseenInventory(false);
                }
              }}
              aria-disabled={item.locked || undefined}
              data-active={isActive ? 'true' : undefined}
              title={item.locked ? `${item.label} - ${t('no_permission')}` : item.label}
              className={`group w-full flex items-center ${showFullSidebar ? 'gap-1 px-0.5 rounded-2xl' : 'justify-center px-0 rounded-md'} relative overflow-visible transition-all duration-200 neu-button shadow-xl ${isActive ? 'text-white bg-accent border border-blue-500' : item.locked ? 'text-gray-500 bg-transparent opacity-70 cursor-not-allowed' : 'text-blue-600 bg-transparent hover:text-blue-700'}`}
              style={{
                fontFamily: settings.menuFont,
                fontSize: Math.max(settings.menuSize, 13),
                height: isRestrictedManager ? 'calc(var(--list-item-height) * 0.62)' : 'calc(var(--list-item-height) * 0.78)',
                minHeight: isRestrictedManager ? '28px' : '32px',
                backgroundColor: isActive ? 'var(--accent)' : 'transparent',
                color: isActive ? 'white' : 'var(--accent)',
              }}
            >
              <div 
                className={`flex-shrink-0 relative transition-transform duration-300 ${!showFullSidebar ? 'mx-auto scale-125' : ''} ${isActive && showFullSidebar ? 'scale-110' : ''}`}
                style={{ color: isActive ? 'white' : 'black', fontFamily: settings.iconFont }}
              >
                <div className={`${showFullSidebar ? (isRestrictedManager ? 'w-7 h-7' : 'w-8 h-8') : 'w-10 h-10'} flex items-center justify-center`}>
                  {item.icon}
                </div>
              </div>
              <motion.span
                initial={false}
                animate={{
                  opacity: showFullSidebar ? 1 : 0,
                  maxWidth: showFullSidebar ? 400 : 0,
                }}
                transition={sidebarTransition}
                className={`mx-0.5 font-black truncate ${isActive ? 'translate-x-1' : ''} group-hover:font-black`}
                style={{ overflow: 'hidden', whiteSpace: 'nowrap', display: 'inline-block' }}
              >
                {item.label}
              </motion.span>
              {item.locked && showFullSidebar && (
                <span className="ms-auto shrink-0 text-gray-400" aria-hidden="true">
                  <Lock size={11} />
                </span>
              )}
              {(item.isNew || unseenSidebarItems[item.id]) && (
                <span className={`absolute top-0 -translate-y-1/2 ${isAr ? 'left-0' : 'right-0'} z-10 whitespace-nowrap pointer-events-none bg-emerald-500 text-white text-[7px] font-black px-1.5 py-0.5 rounded shadow-sm animate-bounce`}>
                  {t('new')}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </motion.aside>
    </>
  );
});

export default Sidebar;
