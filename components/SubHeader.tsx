
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp, useAppChrome } from '../AppContext';
import { FileSpreadsheet, FileDown, LayoutGrid, Package, Eye, Settings, UserIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import PageTitleBar from './PageTitleBar';
import ManagerEmailToggle from './ManagerEmailToggle';
import { TableToolbarPlaceholder } from './common/TableToolbar';
import SortByFilter from './common/SortByFilter';
import { SubHeaderSearchContext } from './common/SubHeaderSearchContext';
import { SubHeaderAddButtonContext } from './common/SubHeaderAddButton';

const SubHeader: React.FC = React.memo(() => {
  const subHeaderRef = useRef<HTMLDivElement>(null);
  const [searchHost, setSearchHost] = useState<HTMLDivElement | null>(null);
  const [addButtonHost, setAddButtonHost] = useState<HTMLDivElement | null>(null);
  const { subHeaderContent, subHeaderActions, rightPageTitleContent } = useAppChrome();
  const {
    settings,
    hubFocusMode,
    activeTab,
    setActiveTab,
    setShowManagersModal,
    user,
    setHubFocusMode,
    setDashboardSoloMode,
    setShowModuleHub,
  } = useApp();
  const { t } = useTranslation();
  const isAr = settings.language === 'ar';

  const openHub = useCallback(() => {
    setHubFocusMode(null);
    setDashboardSoloMode(false);
    setShowModuleHub(true);
  }, [setDashboardSoloMode, setHubFocusMode, setShowModuleHub]);

  const linkedCount = settings.linkedEmails?.[activeTab]?.length || 0;
  const canRawStore = Boolean(user?.permissions.inventory !== 'none');
  const canProdStore = Boolean(user?.permissions.finishedProducts !== 'none');

  useEffect(() => {
    const fitPageTabLabels = () => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) return;

      document.querySelectorAll<HTMLButtonElement>('.fc-page-tabs button:not(.fc-filter-add-button)').forEach((button) => {
        const computedSize = Number.parseFloat(window.getComputedStyle(button).fontSize);
        const baseSize = Number(button.dataset.fcPageTabBaseFontSize) || computedSize;
        button.dataset.fcPageTabBaseFontSize = String(baseSize);
        const computedStyle = window.getComputedStyle(button);
        const label = button.textContent?.trim() || '';
        const icons = Array.from(button.querySelectorAll('svg')).filter((icon) => window.getComputedStyle(icon).display !== 'none');
        const toPixels = (value: string) => Number.parseFloat(value) || 0;
        const iconWidth = icons.reduce((width, icon) => {
          const iconStyle = window.getComputedStyle(icon);
          return width + icon.getBoundingClientRect().width + toPixels(iconStyle.marginLeft) + toPixels(iconStyle.marginRight);
        }, 0);
        const padding = toPixels(computedStyle.paddingLeft) + toPixels(computedStyle.paddingRight);
        const gaps = toPixels(computedStyle.columnGap) * icons.length;
        const availableTextWidth = Math.max(0, button.clientWidth - padding - iconWidth - gaps);
        let fontSize = baseSize;

        const textWidth = (size: number) => {
          context.font = `${computedStyle.fontWeight} ${size}px ${computedStyle.fontFamily}`;
          return context.measureText(label).width;
        };

        while (label && textWidth(fontSize) > availableTextWidth && fontSize > 8) {
          fontSize = Math.max(8, fontSize - 0.5);
        }
        button.style.setProperty('font-size', `${fontSize}px`, 'important');
        if (label && !button.title) button.title = label;
      });
    };

    let frame = 0;
    const scheduleFit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fitPageTabLabels);
    };
    const observer = new MutationObserver((mutations) => {
      const pageTabsChanged = mutations.some((mutation) => {
        const target = mutation.target instanceof Element
          ? mutation.target
          : mutation.target.parentElement;
        if (target?.closest('.fc-page-tabs')) return true;

        return Array.from(mutation.addedNodes).some((node) =>
          node instanceof Element && (
            node.matches('.fc-page-tabs') || Boolean(node.querySelector('.fc-page-tabs'))
          )
        );
      });
      if (pageTabsChanged) scheduleFit();
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
      childList: true,
      characterData: true,
      subtree: true
    });
    window.addEventListener('resize', scheduleFit);
    scheduleFit();
    void document.fonts.ready.then(scheduleFit);

    return () => {
      window.removeEventListener('resize', scheduleFit);
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  const handlePrint = useCallback(() => {
    if (subHeaderActions?.onPrint) {
      subHeaderActions.onPrint();
    } else {
      window.print();
    }
  }, [subHeaderActions]);

  // Removed the conditional return to ensure the bar always shows for layout consistency
  // if (!subHeaderContent && !subHeaderActions) return null;

  return (
    <div ref={subHeaderRef} className="bg-white/95 backdrop-blur-2xl border-b border-gray-200/50 relative z-[50] shadow-md print-hidden fc-subheader" style={{ minHeight: 'var(--filter-bar-size)', height: 'auto' }}>
      <div className="bar-inner w-full px-0 flex items-center justify-between gap-4 h-full overflow-visible flex-nowrap">
        <SubHeaderAddButtonContext.Provider value={addButtonHost}>
        {!['settings', 'users-manager'].includes(activeTab) && (
          <PageTitleBar embedded />
        )}

        {/* Dynamic Filters Section */}
        <div className="fc-subheader-page-tools flex items-center gap-4 flex-1 overflow-x-auto overflow-y-hidden py-0 min-w-0 max-w-full no-scrollbar">
          <div className="fc-subheader-leading-controls flex shrink-0 items-center gap-1" dir={isAr ? 'rtl' : 'ltr'}>
            <div ref={setAddButtonHost} className="fc-subheader-add-button-host flex shrink-0 items-center" />
            <div ref={setSearchHost} className="fc-subheader-search flex shrink-0 items-center" />
          </div>
          {hubFocusMode && (
            <>
              <button
                type="button"
                onClick={openHub}
                className="neu-button shrink-0 p-2 rounded-xl flex items-center justify-center filter-item-height filter-icon-custom text-indigo-600 hover:bg-indigo-50 border border-indigo-200/50"
                title={t('hub_title')}
                aria-label={t('hub_title')}
              >
                <LayoutGrid size={16} strokeWidth={2} />
              </button>
              {hubFocusMode === 'warehouses' && (canRawStore || canProdStore) && (
                <div className="fc-page-tabs shrink-0">
                  {canRawStore && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      title={t('rawMaterialsStore')}
                      className={`rounded-xl px-2 py-1 flex items-center gap-1 text-[10px] font-black uppercase tracking-tight transition-colors ${
                        activeTab === 'inventory'
                          ? 'bg-white text-blue-600 shadow-sm'
                          : 'text-gray-500 hover:text-blue-600'
                      }`}
                    >
                      <Package size={11} strokeWidth={2} />
                      <span className="truncate">{t('rawMaterialsStore')}</span>
                    </button>
                  )}
                  {canProdStore && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('finished-products')}
                      title={t('productsStore')}
                      className={`rounded-xl px-2 py-1 flex items-center gap-1 text-[10px] font-black uppercase tracking-tight transition-colors ${
                        activeTab === 'finished-products'
                          ? 'bg-white text-blue-600 shadow-sm'
                          : 'text-gray-500 hover:text-blue-600'
                      }`}
                    >
                      <Package size={11} strokeWidth={2} />
                      <span className="truncate">{t('productsStore')}</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          <SubHeaderSearchContext.Provider value={searchHost}>
            {subHeaderContent || (
              <div className="flex items-center gap-2 text-gray-400 text-[12px] font-bold italic opacity-60">
                {isAr ? 'لا توجد فلاتر متاحة لهذه الصفحة' : 'No filters available for this page'}
              </div>
            )}
          </SubHeaderSearchContext.Provider>
        </div>
        
        {/* Fixed Actions Section */}
        <div className="fc-subheader-actions flex items-center gap-2 print-hidden shrink-0 h-full" dir={isAr ? 'ltr' : 'rtl'}>
          {user?.role === 'hassan' && (
            <>
              <button
                type="button"
                onClick={() => setShowManagersModal(true)}
                className="fc-toolbar-action group relative"
                title={isAr ? 'بيانات المديرين' : 'Managers Info'}
                aria-label={isAr ? 'بيانات المديرين' : 'Managers Info'}
              >
                <Settings size={16} className="group-hover:rotate-90 transition-transform duration-500" />
                <UserIcon size={8} className="fc-manager-indicator absolute top-1 right-1 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                {linkedCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-blue-600 text-white text-[9px] font-black rounded-full flex items-center justify-center shadow-lg border border-white">
                    {linkedCount}
                  </span>
                )}
              </button>
              <ManagerEmailToggle className="fc-toolbar-action" />
            </>
          )}

          <button
            type="button"
            onClick={subHeaderActions?.onExportPDF}
            disabled={!subHeaderActions?.onExportPDF}
            className="fc-toolbar-action"
            title={t('exportPdf')}
            aria-label={t('exportPdf')}
          >
            <FileDown size={16} />
          </button>

          <button
            type="button"
            onClick={subHeaderActions?.onExportExcel}
            disabled={!subHeaderActions?.onExportExcel}
            className="fc-toolbar-action"
            title={t('exportExcel')}
            aria-label={t('exportExcel')}
          >
            <FileSpreadsheet size={16} />
          </button>

          <button
            onClick={handlePrint}
            disabled={!subHeaderActions?.onPrint}
            className="fc-toolbar-action"
            title={isAr ? 'معاينة قبل الطباعة' : 'Print preview'}
            aria-label={isAr ? 'معاينة قبل الطباعة' : 'Print preview'}
          >
            <Eye size={16} />
          </button>

          <SortByFilter config={subHeaderActions?.sortFilter} isAr={isAr} />

          {rightPageTitleContent || <TableToolbarPlaceholder />}
        </div>
        </SubHeaderAddButtonContext.Provider>
      </div>
    </div>
  );
});

export default SubHeader;
