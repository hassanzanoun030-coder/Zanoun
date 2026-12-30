import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Columns3 } from 'lucide-react';
import { useApp } from '../../AppContext';

export const TABLE_PAGE_SIZES = [10, 25, 50, 100];

export interface TableColumnOption {
  key: string;
  label: string;
  defaultVisible?: boolean;
}

const readPref = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writePref = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // preference storage is best-effort
  }
};

interface ColumnMenuProps {
  columns: TableColumnOption[];
  visibility: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  onReset: () => void;
  disabled?: boolean;
}

const ColumnMenu: React.FC<ColumnMenuProps> = ({ columns, visibility, onChange, onReset, disabled = false }) => {
  const { isAr } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuWidth = 240;
  const visibleCount = columns.filter(column => visibility[column.key] !== false).length;

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [isOpen]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          const rect = buttonRef.current?.getBoundingClientRect();
          if (rect) {
            const left = isAr ? rect.right - menuWidth : rect.left;
            setPosition({ top: rect.bottom + 8, left: Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8)) });
          }
          setIsOpen(current => !current);
        }}
        aria-label={isAr ? 'التحكم في أعمدة الجدول' : 'Configure table columns'}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title={isAr ? 'إظهار أو إخفاء أعمدة الجدول' : 'Show or hide table columns'}
        className="fc-toolbar-action fc-column-menu-trigger transition-all"
      >
        <Columns3 size={16} strokeWidth={2.5} />
      </button>
      {isOpen && createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label={isAr ? 'إعدادات أعمدة الجدول' : 'Table column settings'}
          dir={isAr ? 'rtl' : 'ltr'}
          style={{ top: position.top, left: position.left }}
          className="fc-column-menu-popover fixed z-[10000] w-60 max-h-[70vh] overflow-y-auto rounded-xl border bg-white p-2 shadow-xl"
        >
          <div className="fc-column-menu-header">
            <div className="min-w-0">
              <span className="fc-column-menu-title">{isAr ? 'أعمدة الجدول' : 'Table columns'}</span>
              <span className="fc-column-menu-count">
                {isAr ? `المعروض ${visibleCount} من ${columns.length}` : `${visibleCount} of ${columns.length} visible`}
              </span>
            </div>
            <button type="button" onClick={onReset} className="fc-column-menu-reset">
              {isAr ? 'إعادة الضبط' : 'Reset'}
            </button>
          </div>
          {columns.map(column => (
            <label key={column.key} className="fc-column-menu-item">
              <input
                type="checkbox"
                checked={visibility[column.key] !== false}
                onChange={event => onChange({ ...visibility, [column.key]: event.target.checked })}
                className="fc-column-menu-checkbox"
              />
              <span className="truncate">{column.label}</span>
            </label>
          ))}
        </div>,
        document.body
      )}
    </>
  );
};

interface TableToolbarViewProps {
  page: number;
  totalPages: number;
  pageSize: number;
  pageSizes?: number[];
  allowAllRows?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  columns?: TableColumnOption[];
  visibility?: Record<string, boolean>;
  onVisibilityChange?: (next: Record<string, boolean>) => void;
  onVisibilityReset?: () => void;
}

export const TableToolbarView: React.FC<TableToolbarViewProps> = ({
  page, totalPages, pageSize, pageSizes = TABLE_PAGE_SIZES, allowAllRows = false, onPageChange, onPageSizeChange, columns, visibility, onVisibilityChange, onVisibilityReset
}) => {
  const { isAr } = useApp();
  const pages = Math.max(1, totalPages);

  return (
    <div dir={isAr ? 'ltr' : 'rtl'} className="flex items-center gap-1 text-[10px] font-black text-slate-600">
      <div className="fc-toolbar-action fc-toolbar-page-size" title={isAr ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}>
        <select
          value={pageSize}
          onChange={event => onPageSizeChange(Number(event.target.value))}
          aria-label={isAr ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}
        >
          {allowAllRows && <option value={-1}>{isAr ? 'الكل' : 'All'}</option>}
          {pageSizes.map(size => (
            <option key={size} value={size}>{size}</option>
          ))}
        </select>
      </div>

      <ColumnMenu
        columns={columns || []}
        visibility={visibility || {}}
        onChange={onVisibilityChange || (() => undefined)}
        onReset={onVisibilityReset || (() => undefined)}
        disabled={!columns?.length || !visibility || !onVisibilityChange || !onVisibilityReset}
      />

      <div className="fc-table-pagination flex items-center">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="fc-toolbar-action transition-all"
          title={isAr ? 'الصفحة السابقة' : 'Previous page'}
          aria-label={isAr ? 'الصفحة السابقة' : 'Previous page'}
        >
          <ChevronLeft size={14} className={isAr ? 'rotate-180' : ''} />
        </button>

        <span dir={isAr ? 'rtl' : 'ltr'} className="text-[10px] font-black text-slate-700 whitespace-nowrap">
          {isAr ? `${page} من ${pages}` : `${page} of ${pages}`}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(pages, page + 1))}
          disabled={page >= pages}
          className="fc-toolbar-action transition-all"
          title={isAr ? 'الصفحة التالية' : 'Next page'}
          aria-label={isAr ? 'الصفحة التالية' : 'Next page'}
        >
          <ChevronRight size={14} className={isAr ? 'rotate-180' : ''} />
        </button>
      </div>
    </div>
  );
};

export const TableToolbarPlaceholder: React.FC = () => {
  const { isAr } = useApp();

  return (
    <div dir={isAr ? 'ltr' : 'rtl'} className="flex items-center gap-1 text-[10px] font-black text-slate-600">
      <div className="fc-toolbar-action fc-toolbar-page-size" title={isAr ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}>
        <select disabled defaultValue={25} aria-label={isAr ? 'عدد الصفوف لكل صفحة' : 'Rows per page'}>
          {TABLE_PAGE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}
        </select>
      </div>
      <button
        type="button"
        disabled
        className="fc-toolbar-action"
        title={isAr ? 'إظهار أو إخفاء أعمدة الجدول' : 'Show or hide table columns'}
        aria-label={isAr ? 'إظهار أو إخفاء أعمدة الجدول' : 'Show or hide table columns'}
      >
        <Columns3 size={16} strokeWidth={2.5} />
      </button>
      <div className="fc-table-pagination flex items-center">
        <button type="button" disabled className="fc-toolbar-action" title={isAr ? 'الصفحة السابقة' : 'Previous page'} aria-label={isAr ? 'الصفحة السابقة' : 'Previous page'}>
          <ChevronLeft size={14} className={isAr ? 'rotate-180' : ''} />
        </button>
        <span dir={isAr ? 'rtl' : 'ltr'} className="text-[10px] font-black text-slate-700 whitespace-nowrap">
          {isAr ? '1 من 1' : '1 of 1'}
        </span>
        <button type="button" disabled className="fc-toolbar-action" title={isAr ? 'الصفحة التالية' : 'Next page'} aria-label={isAr ? 'الصفحة التالية' : 'Next page'}>
          <ChevronRight size={14} className={isAr ? 'rotate-180' : ''} />
        </button>
      </div>
    </div>
  );
};

export const useColumnPrefs = (storageKey: string, columns?: TableColumnOption[]) => {
  const colsKey = `tbl:cols:${storageKey}`;
  const defaults = useMemo(() => {
    const result: Record<string, boolean> = {};
    (columns || []).forEach(column => { result[column.key] = column.defaultVisible !== false; });
    return result;
  }, [columns]);
  const [stored, setStored] = useState<Record<string, boolean>>(() => readPref<Record<string, boolean>>(colsKey, {}));
  useEffect(() => { setStored(readPref<Record<string, boolean>>(colsKey, {})); }, [colsKey]);
  const visibility = useMemo(() => ({ ...defaults, ...stored }), [defaults, stored]);
  const setVisibility = useCallback((next: Record<string, boolean>) => {
    setStored(next);
    writePref(colsKey, next);
  }, [colsKey]);
  const resetVisibility = useCallback(() => {
    setStored({});
    writePref(colsKey, {});
  }, [colsKey]);
  const isVisible = useCallback((key: string) => visibility[key] !== false, [visibility]);
  return { visibility, setVisibility, resetVisibility, isVisible };
};

interface DomColumn { key: string; label: string }

/**
 * Column visibility for tables whose markup lives in several places: columns are
 * discovered from the header cells of the first <table> inside `containerRef`
 * and hidden/shown directly in the DOM (kept in sync by a MutationObserver).
 */
export const useDomColumns = (containerRef: React.RefObject<HTMLElement> | undefined, storageKey: string) => {
  const [domColumns, setDomColumns] = useState<DomColumn[]>([]);
  const prefs = useColumnPrefs(storageKey);
  const hiddenRef = useRef<Record<string, boolean>>({});
  hiddenRef.current = prefs.visibility;

  const observedRef = useRef<{ element: HTMLElement | null; observer: MutationObserver | null; apply: () => void }>({
    element: null, observer: null, apply: () => undefined
  });

  const apply = useCallback(() => {
    const container = containerRef?.current;
    const table = container?.querySelector('table');
    if (!table) return;
    const headerRow = table.querySelector('thead tr:last-child');
    const labels: DomColumn[] = headerRow
      ? Array.from(headerRow.children).map((cell, index) => ({
          key: `c${index}`,
          label: (cell.textContent || '').trim().slice(0, 40) || `#${index + 1}`
        }))
      : [];
    setDomColumns(previous => (
      previous.length === labels.length && previous.every((item, i) => item.label === labels[i].label) ? previous : labels
    ));
    table.querySelectorAll('tr').forEach(row => {
      if (row.children.length !== labels.length) return;
      Array.from(row.children).forEach((cell, index) => {
        const element = cell as HTMLElement;
        const next = hiddenRef.current[`c${index}`] === false ? 'none' : '';
        if (element.style.display !== next) element.style.display = next;
      });
    });
  }, [containerRef]);

  // Runs after every render so a container mounted later is picked up.
  useEffect(() => {
    const state = observedRef.current;
    const element = containerRef?.current || null;
    if (state.element !== element) {
      state.observer?.disconnect();
      state.observer = null;
      state.element = element;
      if (element) {
        state.observer = new MutationObserver(apply);
        state.observer.observe(element, { childList: true, subtree: true });
      }
    }
    apply();
  });

  useEffect(() => () => observedRef.current.observer?.disconnect(), []);

  return { domColumns, ...prefs };
};

interface UseTableToolbarOptions {
  tableRef?: React.RefObject<HTMLElement>;
  storageKey: string;
  total: number;
  columns?: TableColumnOption[];
  enabled?: boolean;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  defaultPageSize?: number;
  pageSizes?: number[];
  allowAllRows?: boolean;
  resetKey?: string | number;
}

/**
 * Registers the shared pagination / columns / rows-per-page toolbar in the page
 * title bar (same place used by the operation orders list) and returns helpers
 * that slice the rows and tell which columns are visible.
 */
export const useTableToolbar = ({
  storageKey, total, columns, tableRef, enabled = true, leading, trailing, defaultPageSize = 25, pageSizes = TABLE_PAGE_SIZES, allowAllRows = false, resetKey
}: UseTableToolbarOptions) => {
  const { setRightPageTitleContent } = useApp();
  const sizeKey = `tbl:size:${storageKey}${allowAllRows ? ':all-rows' : ''}`;

  const [pageSize, setPageSizeState] = useState<number>(() => {
    const stored = readPref<number>(sizeKey, defaultPageSize);
    return pageSizes.includes(stored) || (allowAllRows && stored === -1) ? stored : defaultPageSize;
  });
  const [page, setPage] = useState(1);

  const explicit = useColumnPrefs(storageKey, columns);
  const dom = useDomColumns(tableRef, storageKey);
  const useDom = !!tableRef;
  const { visibility, setVisibility, resetVisibility, isVisible } = useDom ? dom : explicit;
  const columnOptions = useMemo<TableColumnOption[] | undefined>(
    () => (useDom ? dom.domColumns : columns),
    [useDom, dom.domColumns, columns]
  );

  const effectivePageSize = pageSize === -1 ? Math.max(1, total) : pageSize;
  const totalPages = Math.max(1, Math.ceil(total / effectivePageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => { setPage(1); }, [resetKey]);

  useEffect(() => {
    const container = tableRef?.current;
    const table = container instanceof HTMLTableElement
      ? container
      : container?.querySelector<HTMLTableElement>('table');
    if (!table) return;

    table.dataset.appTableFilteredTotal = String(total);
    table.dataset.appTableRowStart = String(pageSize === -1 ? 0 : (safePage - 1) * pageSize);
  });

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setPage(1);
    writePref(sizeKey, size);
  }, [sizeKey]);

  const node = useMemo(() => {
    if (!enabled) return null;
    return (
      <div className="flex items-center gap-2">
        {leading}
        <TableToolbarView
          page={safePage}
          totalPages={totalPages}
          pageSize={pageSize}
          pageSizes={pageSizes}
          allowAllRows={allowAllRows}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          columns={columnOptions}
          visibility={visibility}
          onVisibilityChange={setVisibility}
          onVisibilityReset={resetVisibility}
        />
        {trailing}
      </div>
    );
  }, [enabled, leading, trailing, safePage, totalPages, pageSize, pageSizes, allowAllRows, setPageSize, columnOptions, visibility, setVisibility, resetVisibility]);

  useEffect(() => {
    setRightPageTitleContent(node);
    return () => setRightPageTitleContent(null);
  }, [node, setRightPageTitleContent]);

  const slice = useCallback(
    <T,>(rows: T[]): T[] => pageSize === -1 ? rows : rows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [safePage, pageSize]
  );

  return { page: safePage, pageSize: effectivePageSize, totalPages, slice, isVisible, visibility };
};
