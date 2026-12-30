
import React, { useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  PenTool,
  ClipboardList,
  Contact2,
  Coins,
  ShoppingCart,
  Package,
  Truck,
  Settings as SettingsIcon,
  Lock,
  Unlock,
  LogOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp, type HubFocusMode } from '../AppContext';
import { isRestrictedManagerUser } from '../types';
import ZLogo from '../components/ZLogo';
import WindowControls from '../components/WindowControls';

type HubTile = {
  id: string;
  tab: string;
  labelKey: string;
  icon: React.ReactNode;
  show: boolean;
  disabled?: boolean;
};

const LOCKED_EMPHASIS_HUB_TILE_IDS = new Set(['sales', 'accounting', 'purchasing', 'warehouses']);

export default function DepartmentsHub() {
  const { t, i18n } = useTranslation();
  const {
    user,
    settings,
    logout,
    setActiveTab,
    setShowModuleHub,
    setDashboardSoloMode,
    setModuleLaunchedFromHub,
    setRestrictedManagerProductionAccess,
    setHubFocusMode,
    setIsSidebarCollapsed,
    setHasUnseenOrders,
    setHasUnseenPurchases,
    setHasUnseenPurchasing,
    setHasUnseenMaintenance,
    setHasUnseenCosts,
    setHasUnseenInventory,
    clearSidebarItemNew,
    setAccountingPendingView,
  } = useApp();

  const isDept = user?.role === 'department';
  const isPurchasesMgr = user?.role === 'purchases_manager';
  const isAdmin = user?.role === 'hassan';
  const isRestrictedManager = isRestrictedManagerUser(user);
  const perms = user?.permissions;
  const isServerRuntime = typeof window !== 'undefined' && (
    window.location.pathname === '/server' ||
    new URLSearchParams(window.location.search).get('mode') === 'server'
  );
  const isServerDataMode = typeof window !== 'undefined' &&
    localStorage.getItem('zanoun_shared_mode') === 'true';
  const hideClientSettings = isServerDataMode && !isServerRuntime;

  const isDisabledRedTile = useCallback(
    (tileId: string) => (isAdmin || isRestrictedManager) && LOCKED_EMPHASIS_HUB_TILE_IDS.has(tileId),
    [isAdmin, isRestrictedManager]
  );

  const purchasesTab = useMemo(() => {
    if (isPurchasesMgr) return 'purchases';
    if (perms?.purchasing !== 'none') return 'purchasing';
    if (perms?.purchases !== 'none') return 'purchases';
    return null;
  }, [isPurchasesMgr, perms?.purchasing, perms?.purchases]);

  const tiles: HubTile[] = useMemo(
    () => [
      {
        id: 'dashboard',
        tab: 'sales',
        labelKey: 'hub_dashboard',
        icon: <LayoutDashboard size={32} strokeWidth={2.2} />,
        show: Boolean(!isDept && !isPurchasesMgr && perms?.sales !== 'none'),
      },
      {
        id: 'sales',
        tab: 'accounting',
        labelKey: 'hub_sales',
        icon: <PenTool size={32} strokeWidth={2.2} />,
        show: Boolean(!isDept && !isPurchasesMgr && (perms?.quotations !== 'none' || isRestrictedManager)),
        disabled: isDisabledRedTile('sales'),
      },
      {
        id: 'production',
        tab: 'orders',
        labelKey: 'hub_production',
        icon: <ClipboardList size={32} strokeWidth={2.2} />,
        show: Boolean(!isPurchasesMgr && perms?.orders !== 'none'),
      },
      {
        id: 'hr',
        tab: 'employees',
        labelKey: 'hub_hr',
        icon: <Contact2 size={32} strokeWidth={2.2} />,
        show: Boolean(
          !isDept &&
            !isPurchasesMgr &&
            (isAdmin || user?.role === 'manager' || perms?.employees !== 'none')
        ),
      },
      {
        id: 'accounting',
        tab: 'accounting',
        labelKey: 'hub_accounting',
        icon: <Coins size={32} strokeWidth={2.2} />,
        show: Boolean(
          !isDept &&
            !isPurchasesMgr &&
            (isAdmin || user?.role === 'manager' || perms?.costs !== 'none')
        ),
        disabled: isDisabledRedTile('accounting'),
      },
      {
        id: 'purchasing',
        tab: purchasesTab || 'purchasing',
        labelKey: 'hub_purchasing',
        icon: <ShoppingCart size={32} strokeWidth={2.2} />,
        show: purchasesTab !== null || isRestrictedManager,
        disabled: isDisabledRedTile('purchasing'),
      },
      {
        id: 'warehouses',
        tab: 'inventory',
        labelKey: 'hub_warehouses',
        icon: <Package size={32} strokeWidth={2.2} />,
        show: Boolean(!isDept && !isPurchasesMgr && (perms?.inventory !== 'none' || isRestrictedManager)),
        disabled: isDisabledRedTile('warehouses'),
      },
      {
        id: 'settings',
        tab: 'settings',
        labelKey: 'hub_settings',
        icon: <SettingsIcon size={28} strokeWidth={2} />,
        show: (user?.role === 'hassan' || isRestrictedManager) && !hideClientSettings,
      },
      {
        id: 'transport',
        tab: 'transport',
        labelKey: 'hub_transport',
        icon: <Truck size={32} strokeWidth={2.2} />,
        show: false,
      },
    ],
    [
      isDept,
      isPurchasesMgr,
      isAdmin,
      isRestrictedManager,
      user?.role,
      perms?.sales,
      perms?.quotations,
      perms?.orders,
      perms?.employees,
      perms?.costs,
      perms?.inventory,
      purchasesTab,
      hideClientSettings,
    ]
  );

  const visibleTiles = useMemo(
    () => tiles.filter((tile) => tile.id !== 'transport'),
    [tiles]
  );

  const onSelectTile = useCallback(
    (tile: HubTile) => {
      const { tab, id } = tile;
      if (tab === 'orders') setHasUnseenOrders(false);
      if (tab === 'purchases') setHasUnseenPurchases(false);
      if (tab === 'purchasing') setHasUnseenPurchasing(false);
      if (tab === 'maintenance') setHasUnseenMaintenance(false);
      if (tab === 'costs') setHasUnseenCosts(false);
      if (tab === 'inventory') setHasUnseenInventory(false);
      clearSidebarItemNew(tab);

      setDashboardSoloMode(id === 'dashboard');
      setRestrictedManagerProductionAccess(isRestrictedManager && id === 'production');
      const focus: HubFocusMode =
        id === 'dashboard'
          ? 'dashboard'
          : id === 'hr'
            ? 'employees'
            : id === 'purchasing'
              ? 'purchasing'
              : id === 'warehouses'
                ? 'warehouses'
                : null;
      setHubFocusMode(focus);
      setModuleLaunchedFromHub(true);
      setIsSidebarCollapsed(false);
      if (id === 'sales') {
        setAccountingPendingView('quotations');
      }
      setActiveTab(tab);
      setShowModuleHub(false);
    },
    [
      setActiveTab,
      setShowModuleHub,
      setAccountingPendingView,
      setDashboardSoloMode,
      setModuleLaunchedFromHub,
      setRestrictedManagerProductionAccess,
      setHubFocusMode,
      setIsSidebarCollapsed,
      setHasUnseenCosts,
      setHasUnseenInventory,
      setHasUnseenMaintenance,
      setHasUnseenOrders,
      setHasUnseenPurchases,
      setHasUnseenPurchasing,
      clearSidebarItemNew,
    ]
  );

  return (
    <div
      className="window-drag-surface min-h-screen flex flex-col items-center justify-start bg-[#eaf2ff] p-4 md:p-8 overflow-y-auto"
      dir={settings.language === 'ar' ? 'rtl' : 'ltr'}
      style={{ WebkitAppRegion: 'drag' as any }}
    >
      <WindowControls />
      <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-blue-100 opacity-30 blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-indigo-100 opacity-30 blur-3xl pointer-events-none" />

      <header className="relative z-10 w-full max-w-5xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8 md:mb-10">
        <div className="flex items-center gap-4">
          <ZLogo size={72} />
          <div>
            <h1
              className="text-xl md:text-2xl font-black text-slate-800 tracking-tight"
              style={{ fontFamily: settings.headingFont }}
            >
              {t('hub_title')}
            </h1>
            <p className="text-xs md:text-sm text-slate-500 font-bold mt-1">
              {user?.username ? `${t('hub_welcome')} ${user.username}` : t('hub_subtitle')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const next = i18n.language === 'ar' ? 'en' : 'ar';
              i18n.changeLanguage(next);
            }}
            className="neu-button rounded-2xl px-3 py-2 flex items-center justify-center gap-2 text-gray-600 font-black text-sm"
            title={t('login_change_language') || 'Change Language'}
          >
            <ClipboardList size={18} />
            <span className="text-sm">{t('login_change_language') || 'تغيير اللغة'}</span>
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="neu-button rounded-2xl px-5 py-3 flex items-center justify-center gap-2 text-rose-600 font-black text-sm shrink-0"
          >
            <LogOut size={18} />
            {t('logout')}
          </button>
        </div>
      </header>

      {visibleTiles.length === 0 ? (
        <p className="relative z-10 text-slate-600 font-bold text-center max-w-md">
          {t('hub_no_modules')}
        </p>
      ) : (
        <motion.ul
          className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5 w-full max-w-5xl pb-8"
          initial="hidden"
          animate="show"
          variants={{
            hidden: {},
            show: { transition: { staggerChildren: 0.05 } },
          }}
        >
          {visibleTiles.map((tile) => (
            <motion.li
              key={tile.id}
              variants={{
                hidden: { opacity: 0, y: 16 },
                show: { opacity: 1, y: 0 },
              }}
            >
              {
                // If tile.show is false, render disabled locked tile
              }
              <button
                type="button"
                onClick={() => {
                  if (!tile.show || tile.disabled) {
                    toast.error(t('no_permission') || 'No permission');
                    return;
                  }
                  onSelectTile(tile);
                }}
                className={`module-hub-card relative w-full h-full min-h-[130px] md:min-h-[150px] neu-inset rounded-[2rem] p-5 md:p-7 flex flex-col items-center justify-center gap-4 text-center transition-all duration-200 ${tile.show && !tile.disabled ? 'hover:scale-[1.02] active:scale-[0.98] group hub-tile-prominent' : 'cursor-not-allowed hub-tile-disabled'}`}
                style={{
                  fontFamily: settings.menuFont,
                }}
              >
                <span
                  className="module-hub-card-icon w-16 h-16 rounded-2xl flex items-center justify-center neu-inset p-4 transition-colors"
                >
                  {tile.icon}
                </span>
                <span className={`module-hub-card-title text-sm md:text-base font-extrabold leading-tight px-1 ${tile.show && !tile.disabled ? 'text-white' : tile.disabled ? 'text-white' : 'text-gray-200'}`}>
                  {t(tile.labelKey)}
                </span>
                {tile.show && !tile.disabled && (
                  <span
                    className="absolute left-3 bottom-3 pointer-events-none"
                    style={{
                      width: 32,
                      height: 32,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 6,
                      // Outer shadow (bottom-right) + inner highlight (top-left) for embossed/raised look
                      boxShadow: '2px 3px 6px rgba(0,0,0,0.18), inset -1px -1px 0 rgba(255,255,255,0.7)'
                    }}
                  >
                    <Unlock size={20} strokeWidth={2} stroke="currentColor" className="text-[#f6dc91] drop-shadow-[0_1px_1px_rgba(74,38,7,0.6)]" fill="none" />
                  </span>
                )}
                {(!tile.show || tile.disabled) && (
                  <span className="mt-2 flex items-center gap-1 text-[11px] font-black text-[#fff1bd] drop-shadow-[0_1px_1px_rgba(74,38,7,0.6)]">
                    <Lock size={12} />
                    {t('no_permission_short') || 'Locked'}
                  </span>
                )}
              </button>
            </motion.li>
          ))}
        </motion.ul>
      )}
    </div>
  );
}
