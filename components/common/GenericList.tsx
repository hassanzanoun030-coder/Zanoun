import React, { useRef, useState, useEffect, useMemo } from 'react';
import Portal from './Portal';
import { Search, Plus, LayoutGrid, Grid, List, StretchHorizontal, Image as ImageIcon, Search as SearchIcon, Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { sortNewestFirst } from '../../src/utils/sortNewestFirst';
import { useTableToolbar } from './TableToolbar';
import ExpandableSearch from './ExpandableSearch';
import SubHeaderAddButton from './SubHeaderAddButton';

export type ViewMode = 'standard' | 'compact' | 'list' | 'table' | 'icon';

export interface Column<T> {
  header: string;
  key: keyof T | string;
  render?: (item: T, index: number) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

interface GenericListHeaderProps {
  searchTerm: string;
  onSearchChange: (term: string) => void;
  viewMode: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  onAdd?: () => void;
  addButtonText?: string;
  isAr: boolean;
  searchPlaceholder?: string;
  extraActions?: React.ReactNode;
  hideSearch?: boolean;
  forceSearchExpanded?: boolean;
  availableViewModes?: ViewMode[];
  searchFirst?: boolean;
  hideViewModeControl?: boolean;
  totalCount?: number;
}

export const GenericListHeader: React.FC<GenericListHeaderProps> = ({
  searchTerm,
  onSearchChange,
  viewMode,
  onViewModeChange,
  onAdd,
  addButtonText,
  isAr,
  searchPlaceholder,
  extraActions,
  hideSearch,
  forceSearchExpanded,
  availableViewModes,
  searchFirst,
  hideViewModeControl = false,
  totalCount
}) => {
  const [isSearchExpanded, setIsSearchExpanded] = useState<boolean>(forceSearchExpanded || !!searchTerm);
  const historyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (forceSearchExpanded || searchTerm) {
      setIsSearchExpanded(true);
    } else if (!forceSearchExpanded) {
      setIsSearchExpanded(false);
    }
  }, [forceSearchExpanded, searchTerm]);

  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        // placeholder
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const allViewModeOptions: { mode: ViewMode; icon: React.ReactNode; label: { ar: string; en: string } }[] = [
    { mode: 'standard', icon: <LayoutGrid size={14} />, label: { ar: 'قياسي', en: 'Standard' } },
    { mode: 'compact', icon: <Grid size={14} />, label: { ar: 'مضغوط', en: 'Compact' } },
    { mode: 'list', icon: <List size={14} />, label: { ar: 'قائمة', en: 'List' } },
    { mode: 'table', icon: <StretchHorizontal size={14} />, label: { ar: 'جدول', en: 'Table' } },
    { mode: 'icon', icon: <ImageIcon size={14} />, label: { ar: 'أيقونة', en: 'Icon' } },
  ];
  const viewModeOptions = allViewModeOptions.filter(
    option => !availableViewModes || availableViewModes.includes(option.mode)
  );
  const visibleViewModeOptions = hideViewModeControl ? [] : viewModeOptions;

  const viewModeControl = (
    <div className="flex items-center gap-0.5 rounded-xl neu-inset p-0.5 md:gap-1 md:p-1 shrink-0">
      {viewModeOptions.map(option => (
        <button
          key={option.mode}
          type="button"
          onClick={() => onViewModeChange?.(option.mode)}
          className={`rounded-lg p-1 transition-all md:p-1.5 ${viewMode === option.mode ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
          title={isAr ? option.label.ar : option.label.en}
          aria-label={isAr ? option.label.ar : option.label.en}
          aria-pressed={viewMode === option.mode}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );

  const searchControl = !hideSearch ? (
    <div ref={historyRef} className="contents">
      <ExpandableSearch value={searchTerm} onChange={onSearchChange} placeholder={searchPlaceholder} defaultExpanded={forceSearchExpanded} />
    </div>
  ) : null;

  return (
    <div className="flex flex-nowrap items-center gap-2 md:gap-4 flex-1 w-full min-w-0">
      {searchControl}
      {visibleViewModeOptions.length > 0 && viewModeControl}
      {totalCount !== undefined && (
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl neu-inset px-2.5 py-1.5 text-[10px] font-black text-gray-500" aria-live="polite">
          <span>{isAr ? 'الإجمالي' : 'Total'}</span>
          <span className="min-w-5 rounded-lg bg-white px-1.5 py-0.5 text-center text-blue-600 shadow-sm">{totalCount}</span>
        </div>
      )}
      {onAdd && (
        <SubHeaderAddButton
          type="button"
          onClick={onAdd}
          className="fc-filter-add-button neu-button rounded-xl text-blue-500 font-bold shrink-0"
          title={addButtonText || (isAr ? 'إضافة' : 'Add')}
          aria-label={addButtonText || (isAr ? 'إضافة' : 'Add')}
        >
          <Plus size={14} />
        </SubHeaderAddButton>
      )}
      {extraActions}
    </div>
  );
};

interface GenericListContentProps<T> {
  id?: string;
  data: T[];
  columns: Column<T>[];
  renderItem: (item: T, viewMode: ViewMode) => React.ReactNode;
  viewMode: ViewMode;
  isAr: boolean;
  emptyMessage?: string;
  keyExtractor: (item: T) => string;
  containerClassName?: string;
  tableContainerClassName?: string;
  onRowClick?: (item: T) => void;
  tableHeaderVariant?: 'default' | 'blue';
  preserveDataOrder?: boolean;
  storageKey?: string;
  resetKey?: string | number;
}

export const GenericListContent = <T extends unknown>({
  id,
  data,
  columns,
  renderItem,
  viewMode,
  isAr,
  emptyMessage,
  keyExtractor,
  containerClassName = "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4",
  tableContainerClassName = 'col-span-full overflow-x-auto neu-flat rounded-3xl p-4',
  onRowClick,
  tableHeaderVariant = 'default',
  preserveDataOrder = false,
  storageKey,
  resetKey
}: GenericListContentProps<T>) => {
  const [visibleCount, setVisibleCount] = useState(20);
  const [page, setPage] = useState(1);
  const loaderRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const paginated = !!storageKey;

  useEffect(() => {
    setVisibleCount(20);
    setPage(1);
  }, [data.length, resetKey, viewMode]);

  const orderedData = useMemo(
    () => preserveDataOrder ? data : sortNewestFirst(data),
    [data, preserveDataOrder]
  );
  const toolbar = useTableToolbar({
    storageKey: storageKey || 'generic-list',
    total: orderedData.length,
    tableRef: wrapRef,
    enabled: paginated,
    resetKey: `${data.length}-${viewMode}-${resetKey ?? ''}`
  });
  const showAll = paginated;
  const pageSize = 100;
  const useLocalPagination = !paginated && orderedData.length > pageSize;
  const pageCount = Math.ceil(orderedData.length / pageSize);
  useEffect(() => {
    const table = wrapRef.current?.querySelector<HTMLTableElement>('table');
    if (!table) return;

    table.dataset.appTableFilteredTotal = String(orderedData.length);
    table.dataset.appTableRowStart = String(paginated
      ? (toolbar.page - 1) * toolbar.pageSize
      : useLocalPagination
        ? (page - 1) * pageSize
        : 0);
  }, [orderedData.length, paginated, page, pageSize, toolbar.page, toolbar.pageSize, useLocalPagination]);
  const visibleData = useMemo(
    () => paginated
      ? toolbar.slice(orderedData)
      : useLocalPagination
        ? orderedData.slice((page - 1) * pageSize, page * pageSize)
        : orderedData.slice(0, visibleCount),
    [orderedData, visibleCount, paginated, page, pageSize, toolbar.slice, useLocalPagination]
  );
  const shouldAnimate = data.length < 100;
  const paginationControls = useLocalPagination ? (
    <div className="col-span-full flex items-center justify-center gap-3 py-4" aria-label={isAr ? 'التنقل بين الصفحات' : 'List pagination'}>
      <button
        type="button"
        onClick={() => setPage(current => Math.max(1, current - 1))}
        disabled={page === 1}
        className="neu-button flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ChevronLeft size={14} />
        {isAr ? 'السابق' : 'Previous'}
      </button>
      <span className="text-xs font-bold text-gray-500" aria-live="polite">
        {isAr ? `${page} من ${pageCount}` : `${page} of ${pageCount}`}
      </span>
      <button
        type="button"
        onClick={() => setPage(current => Math.min(pageCount, current + 1))}
        disabled={page === pageCount}
        className="neu-button flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isAr ? 'التالي' : 'Next'}
        <ChevronRight size={14} />
      </button>
    </div>
  ) : null;

  useEffect(() => {
    if (paginated || useLocalPagination || visibleCount >= data.length || !loaderRef.current) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisibleCount(current => Math.min(current + 20, data.length));
      }
    }, { rootMargin: '200px' });

    observer.observe(loaderRef.current);
    return () => observer.disconnect();
  }, [data.length, paginated, useLocalPagination, visibleCount]);

  if (data.length === 0) {
    return (
      <div ref={wrapRef} id={id} className="col-span-full py-20 text-center space-y-4">
        <div className="w-20 h-20 neu-inset rounded-full flex items-center justify-center mx-auto text-gray-300">
          <Search size={40} />
        </div>
        <p className="text-gray-400 font-bold">{emptyMessage || (isAr ? 'لا توجد نتائج' : 'No results found')}</p>
      </div>
    );
  }

  if (viewMode === 'table') {
    return (
      <>
        <div ref={wrapRef} id={id} className={tableContainerClassName}>
          <table className={`table-sticky w-full ${isAr ? 'text-right' : 'text-left'}`}>
            <thead>
              <tr className={tableHeaderVariant === 'blue' ? 'bg-[#702638] text-white' : 'border-b border-gray-100'}>
                {columns.map((col, idx) => (
                  <th key={`header-${idx}`} className={`p-2 text-[10px] font-black uppercase tracking-widest ${tableHeaderVariant === 'blue' ? 'border border-blue-700/40 text-white' : 'text-gray-400'} ${col.headerClassName || ''}`}>{col.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleData.map((item, idx) => {
                const rawKey = (keyExtractor(item) || `${id || 'list-item'}-${idx}`);
                const itemKey = `${id || 'list'}-${rawKey}`;
                return (
                  <tr key={itemKey} className={`border-b ${tableHeaderVariant === 'blue' ? 'border-slate-300/70 odd:bg-[var(--bg)] even:bg-white/30 hover:bg-blue-50/70' : 'border-gray-50 hover:bg-gray-50/50'} transition-colors group ${onRowClick ? 'cursor-pointer' : ''}`} onClick={() => onRowClick?.(item)}>
                    {columns.map((col, cidx) => (
                      <td key={`cell-${itemKey}-${cidx}`} className={`p-2 ${col.className || ''}`}>{col.render ? col.render(item, idx) : (item[col.key as keyof T] as React.ReactNode)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!showAll && !useLocalPagination && visibleCount < data.length && (<div ref={loaderRef} className="py-8 flex justify-center"><Loader2 className="w-6 h-6 text-blue-500 animate-spin" /></div>)}
        </div>
        {paginationControls}
      </>
    );
  }

  return (
    <>
      <div ref={wrapRef} className="space-y-4">
        <div id={id} className={containerClassName}>
          {visibleData.map((item, itemIdx) => {
            const itemKey = (keyExtractor(item) || `${id || 'list-item'}-${itemIdx}`);
            return (<div key={itemKey} className={onRowClick ? 'cursor-pointer' : ''} onClick={() => onRowClick?.(item)}>{renderItem(item, viewMode)}</div>);
          })}
        </div>
        {!showAll && !useLocalPagination && visibleCount < data.length && (<div ref={loaderRef} className="py-8 flex justify-center"><Loader2 className="w-6 h-6 text-blue-500 animate-spin" /></div>)}
      </div>
      {paginationControls}
    </>
  );
};
