
import React, { useEffect, Suspense, lazy, useState } from 'react';
import { AppProvider, useApp, useAppChrome } from './AppContext';
import { ContentRouter } from './components/ContentRouter';
import { LicenseGuard } from './LicenseGuard';
import { ServerConfigGuard } from './ServerConfigGuard';
import { ChatModal } from './components/ChatModal';
import { Toaster } from 'sonner';
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { AttendanceReminder } from './components/AttendanceReminder';
import { ServerDashboard } from './src/server/ServerDashboard';
import { ServerLogin } from './src/server/ServerLogin';
import LoadingPanel from './components/common/LoadingPanel';
import { toast } from 'sonner';

const StartupDataGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, settings } = useApp();
  const { isInitialDataLoading, initialDataLoadFailed, retryInitialDataLoad } = useAppChrome();

  if (!user || !isInitialDataLoading) return <>{children}</>;

  const isAr = settings.language === 'ar';
  return (
    <LoadingPanel
      isAr={isAr}
      status={initialDataLoadFailed ? 'error' : 'loading'}
      title={initialDataLoadFailed
        ? (isAr ? 'تعذر تحميل بيانات النظام' : 'Could not load system data')
        : (isAr ? 'جارٍ تجهيز مساحة العمل' : 'Preparing your workspace')}
      message={initialDataLoadFailed
        ? (isAr
          ? 'تعذر تحميل جميع البيانات المحفوظة. لم يتم فتح الصفحات ببيانات ناقصة.'
          : 'Could not load all saved data. Pages were not opened with incomplete data.')
        : (isAr ? 'جارٍ تحميل البيانات المحفوظة...' : 'Loading saved data...')}
    >
      {initialDataLoadFailed && (
        <button
          type="button"
          onClick={retryInitialDataLoad}
          className="rounded-xl bg-[#702638] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#5B1D2D]"
        >
          {isAr ? 'إعادة المحاولة' : 'Retry'}
        </button>
      )}
    </LoadingPanel>
  );
};

const ReportAutomator = lazy(() => import('./ReportAutomator').then(m => ({ default: m.ReportAutomator })));
const ManagersModal = lazy(() => import('./components/ManagersModal'));
const EmailSettingsModal = lazy(() => import('./components/EmailSettingsModal').then(m => ({ default: m.EmailSettingsModal })));

const GlobalProgressBar: React.FC = () => {
  const { isGlobalLoading, loadingProgress } = useAppChrome();

  return (
    <AnimatePresence>
      {isGlobalLoading && (
        <motion.div
          initial={{ width: "0%", opacity: 0 }}
          animate={{ width: `${loadingProgress}%`, opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-[var(--zanoun-primary-pressed)] via-[var(--zanoun-primary)] to-[var(--zanoun-gold)] z-[10001] shadow-[0_1px_10px_rgba(112,38,56,0.28)]"
        />
      )}
    </AnimatePresence>
  );
};

const GlobalLoadingOverlay: React.FC = () => {
  const { loadingMessage, operationProgress } = useAppChrome();

  if (!loadingMessage) return null;

  return (
    <LoadingPanel
      message={loadingMessage}
      progress={operationProgress ?? undefined}
    />
  );
};

const App: React.FC = () => {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isServerAuthenticated, setIsServerAuthenticated] = useState(false);
  const isServerView = typeof window !== 'undefined' && (
    window.location.pathname === '/server' ||
    new URLSearchParams(window.location.search).get('mode') === 'server'
  );
  const isServerSetupView = typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'setup';

  useEffect(() => {
    if (isServerView) return;

    const hasTouchInput = window.matchMedia('(pointer: coarse), (any-pointer: coarse)').matches;
    const isCompactScreen = Math.min(window.screen.width, window.screen.height) <= 1024;
    if (!hasTouchInput || !isCompactScreen) return;

    const orientation = window.screen.orientation;
    const isArabic = document.documentElement.lang.toLowerCase().startsWith('ar');
    const showOrientationHint = () => {
      toast.info(isArabic
        ? 'المتصفح لا يسمح بقفل اتجاه الشاشة تلقائيًا. ثبّت التطبيق أو أدر الهاتف إلى الوضع الأفقي.'
        : 'This browser cannot lock screen orientation automatically. Install the app or rotate your phone to landscape.',
        { id: 'landscape-orientation-hint' }
      );
    };

    if (!window.isSecureContext || typeof orientation?.lock !== 'function') {
      showOrientationHint();
      return;
    }

    void orientation.lock('landscape').catch((error: unknown) => {
      console.info('Automatic landscape orientation is unavailable in this browser context.', error);
      showOrientationHint();
    });
  }, [isServerView]);

  useEffect(() => {
    const pendingTables = new Set<HTMLTableElement>();
    let updateFrame: number | null = null;

    const addTables = (node: Node) => {
      if (!(node instanceof Element)) return;
      if (node instanceof HTMLTableElement && node.dataset.appTableFloatingClone !== 'true') pendingTables.add(node);
      node.querySelectorAll<HTMLTableElement>('table:not([data-app-table-floating-clone="true"])').forEach(table => pendingTables.add(table));
    };

    const updateTables = () => {
      updateFrame = null;
      pendingTables.forEach(table => {
        pendingTables.delete(table);
        if (!table.isConnected || !table.tHead || table.tBodies.length === 0) return;

        table.dataset.appTableEnhanced = 'true';
        const firstHeaderRow = table.tHead.rows[0];
        const firstHeaderCell = firstHeaderRow?.cells[0];
        const firstHeaderText = firstHeaderCell?.textContent?.trim() || '';
        const disableAutomaticNumbering = table.dataset.appTableDisableNumbering === 'true'
          || table.closest('[data-app-table-disable-numbering="true"], .a4-page, .pdf-page') !== null;
        const hasExistingSerialColumn = table.dataset.appTableHasSerial === 'true'
          || /^(?:#|no\.?|s\/n|serial(?:\s+(?:no|number))?|row(?:\s+(?:no|number))?|م|ت|تسلسل|مسلسل|رقم\s*(?:التسلسل|المسلسل|تسلسلي))(?:\s*\(\s*[\d٠-٩]+\s*\))?$/i.test(firstHeaderText);
        table.dataset.appTableNumbered = disableAutomaticNumbering || hasExistingSerialColumn ? 'false' : 'true';
        const rowStart = Math.max(0, Number(table.dataset.appTableRowStart) || 0);
        let visibleRowCount = 0;
        let rowIndex = rowStart;

        Array.from(table.tBodies).forEach(body => {
          Array.from(body.rows).forEach(row => {
            const cells = Array.from(row.cells);
            const isSummary = cells.some(cell => cell.colSpan > 1)
              || (cells.length > 0 && cells.every(cell => cell.tagName === 'TH'));
            const style = window.getComputedStyle(row);
            const isVisible = !row.hidden
              && row.getAttribute('aria-hidden') !== 'true'
              && style.display !== 'none'
              && style.visibility !== 'collapse'
              && row.getClientRects().length > 0;

            if (isSummary) row.dataset.appTableSummary = 'true';
            else delete row.dataset.appTableSummary;

            if (!isVisible) row.dataset.appTableHidden = 'true';
            else delete row.dataset.appTableHidden;

            if (isVisible && !isSummary) {
              visibleRowCount += 1;
              row.dataset.appTableRowIndex = String(++rowIndex);
            } else {
              delete row.dataset.appTableRowIndex;
            }
          });
        });

        const requestedTotal = Number(table.dataset.appTableFilteredTotal);
        const total = Number.isFinite(requestedTotal) && table.dataset.appTableFilteredTotal !== undefined
          ? requestedTotal
          : visibleRowCount;
        if (firstHeaderRow && firstHeaderRow.dataset.appTableVisibleCount !== String(total)) {
          firstHeaderRow.dataset.appTableVisibleCount = String(total);
        }
        if (!disableAutomaticNumbering && hasExistingSerialColumn && firstHeaderCell && !/[\d٠-٩]/.test(firstHeaderText)) {
          firstHeaderCell.dataset.appTableSerialCount = String(total);
        } else if (firstHeaderCell) {
          delete firstHeaderCell.dataset.appTableSerialCount;
        }
      });
    };

    const scheduleUpdate = () => {
      if (updateFrame === null) updateFrame = window.requestAnimationFrame(updateTables);
    };

    const observer = new MutationObserver(mutations => {
      mutations.forEach(mutation => {
        const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
        const table = target?.closest<HTMLTableElement>('table');
        if (table) pendingTables.add(table);
        else if (target) addTables(target);
        mutation.addedNodes.forEach(addTables);
      });
      if (pendingTables.size > 0) scheduleUpdate();
    });

    document.querySelectorAll<HTMLTableElement>('table').forEach(table => pendingTables.add(table));
    scheduleUpdate();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-hidden', 'class', 'data-app-table-filtered-total', 'data-app-table-has-serial', 'data-app-table-row-start', 'hidden', 'style'],
    });

    return () => {
      observer.disconnect();
      if (updateFrame !== null) window.cancelAnimationFrame(updateFrame);
    };
  }, []);

  useEffect(() => {
    type SelectedTableRow = {
      row: Element;
      index: number;
      identity: string;
    };

    const selectedRows = new Map<Element, SelectedTableRow>();
    const originalCellColors = new WeakMap<HTMLElement, string>();
    const selectedColor = 'var(--zanoun-primary-soft)';
    let restoreFrameId: number | null = null;
    let lastInteractedRow: Element | null = null;

    const getRows = (container: Element) =>
      Array.from(container.querySelectorAll('tr, [role="row"]'))
        .filter((row) => row.closest('table, [role="grid"], [role="table"]') === container);

    const isSelectionIgnored = (element: Element) =>
      Boolean(
        element.closest('[data-app-table-selection-ignore], [data-app-table-selection-ignore-descendants]')
        || element.querySelector('[data-app-table-selection-ignore-descendants]')
      );

    const getRowIdentity = (row: Element) => {
      const stableId = row.getAttribute('data-order-row-id')
        || row.getAttribute('data-row-id')
        || row.id;
      if (stableId) return `id:${stableId}`;

      const firstCell = row.querySelector('th, td, [role="gridcell"], [role="cell"]');
      return `text:${(firstCell?.textContent || '').trim()}`;
    };

    const clearRowHighlight = (row: Element) => {
      row.removeAttribute('data-app-table-selected');
      row.querySelectorAll<HTMLElement>('th, td, [role="gridcell"], [role="cell"]').forEach((cell) => {
        const originalColor = originalCellColors.get(cell);
        if (originalColor === undefined) return;

        if (originalColor) {
          cell.style.setProperty('background-color', originalColor);
        } else {
          cell.style.removeProperty('background-color');
        }
        originalCellColors.delete(cell);
      });
    };

    const clearAllRowHighlights = () => {
      selectedRows.forEach((selection, container) => {
        getRows(container).forEach((row) => {
          if (row.hasAttribute('data-app-table-selected')) clearRowHighlight(row);
        });
        if (selection.row.hasAttribute('data-app-table-selected')) clearRowHighlight(selection.row);
      });
      selectedRows.clear();
      lastInteractedRow = null;
    };

    const highlightRow = (row: Element) => {
      row.setAttribute('data-app-table-selected', '');
      row.querySelectorAll<HTMLElement>('th, td, [role="gridcell"], [role="cell"]').forEach((cell) => {
        if (!originalCellColors.has(cell)) {
          originalCellColors.set(cell, cell.style.getPropertyValue('background-color'));
        }
        cell.style.setProperty('background-color', selectedColor, 'important');
      });
    };

    const selectTableRow = (event: Event) => {
      if (!(event.target instanceof Element)) return;

      const row = event.target.closest('tr, [role="row"]');
      const container = row?.closest('table, [role="grid"], [role="table"]');
      if (!row || !container) return;
      if (isSelectionIgnored(row)) {
        getRows(container).forEach((tableRow) => {
          if (tableRow.hasAttribute('data-app-table-selected')) clearRowHighlight(tableRow);
        });
        selectedRows.delete(container);
        selectedRows.forEach((selection, selectedContainer) => {
          if (!selection.row.contains(event.target as Node)) return;
          clearRowHighlight(selection.row);
          selectedRows.delete(selectedContainer);
        });
        return;
      }

      const currentSelection = selectedRows.get(container);
      if (currentSelection?.row === row && row.hasAttribute('data-app-table-selected')) return;

      getRows(container).forEach((otherRow) => {
        if (otherRow.hasAttribute('data-app-table-selected')) clearRowHighlight(otherRow);
      });

      const rows = getRows(container);
      selectedRows.set(container, {
        row,
        index: rows.indexOf(row),
        identity: getRowIdentity(row),
      });
      lastInteractedRow = row;
      highlightRow(row);
    };

    const restoreSelectedRows = () => {
      selectedRows.forEach((selection, container) => {
        if (!container.isConnected) {
          selectedRows.delete(container);
          return;
        }

        let row = selection.row;
        const isCurrentRow = row.isConnected && row.closest('table, [role="grid"], [role="table"]') === container;
        if (isCurrentRow && isSelectionIgnored(row)) {
          clearRowHighlight(row);
          selectedRows.delete(container);
          return;
        }
        if (!isCurrentRow) {
          const rows = getRows(container);
          const matchingRow = rows.find((candidate) => getRowIdentity(candidate) === selection.identity);
          row = matchingRow || rows[selection.index];
          if (!row) return;

          selection.row = row;
          if (isSelectionIgnored(row)) {
            selectedRows.delete(container);
            return;
          }
        }

        if (!row.hasAttribute('data-app-table-selected')) highlightRow(row);
      });
    };

    const scheduleRestoreSelectedRows = () => {
      if (restoreFrameId !== null) return;
      restoreFrameId = window.requestAnimationFrame(() => {
        restoreFrameId = null;
        restoreSelectedRows();
      });
    };

    const getNavigableRows = (container: Element) =>
      getRows(container).filter((row) =>
        row.parentElement?.tagName !== 'THEAD'
        && !isSelectionIgnored(row)
      );

    const handleTableKeyboardNavigation = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

      const target = event.target;
      if (target instanceof HTMLElement
        && (target.isContentEditable
          || target.closest('input, textarea, select, button, [role="button"]'))) return;

      const currentRow = lastInteractedRow?.isConnected
        ? lastInteractedRow
        : document.querySelector<Element>('tr[data-app-table-selected]');
      const container = currentRow?.closest('table, [role="grid"], [role="table"]');
      let rows: Element[] = [];

      if (container) {
        rows = getNavigableRows(container);
      } else {
        const visibleTable = Array.from(document.querySelectorAll<HTMLTableElement>('table'))
          .find((table) => {
            const rect = table.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
        if (visibleTable) rows = getNavigableRows(visibleTable);
      }

      if (rows.length === 0) return;

      const currentIndex = currentRow ? rows.indexOf(currentRow) : -1;
      const nextIndex = event.key === 'ArrowDown'
        ? (currentIndex < 0 ? 0 : Math.min(rows.length - 1, currentIndex + 1))
        : (currentIndex < 0 ? rows.length - 1 : Math.max(0, currentIndex - 1));
      const nextRow = rows[nextIndex];
      if (!nextRow) return;

      const nextContainer = nextRow.closest('table, [role="grid"], [role="table"]');
      if (!nextContainer) return;

      getRows(nextContainer).forEach((row) => {
        if (row.hasAttribute('data-app-table-selected')) clearRowHighlight(row);
      });
      selectedRows.set(nextContainer, {
        row: nextRow,
        index: rows.indexOf(nextRow),
        identity: getRowIdentity(nextRow),
      });
      lastInteractedRow = nextRow;
      highlightRow(nextRow);
      nextRow.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      event.preventDefault();
    };

    const observer = new MutationObserver(scheduleRestoreSelectedRows);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('pointerdown', selectTableRow, true);
    document.addEventListener('click', selectTableRow, true);
    document.addEventListener('keydown', handleTableKeyboardNavigation, true);
    document.addEventListener('clearAppTableSelection', clearAllRowHighlights);

    return () => {
      document.removeEventListener('pointerdown', selectTableRow, true);
      document.removeEventListener('click', selectTableRow, true);
      document.removeEventListener('keydown', handleTableKeyboardNavigation, true);
      document.removeEventListener('clearAppTableSelection', clearAllRowHighlights);
      observer.disconnect();
      if (restoreFrameId !== null) window.cancelAnimationFrame(restoreFrameId);
      selectedRows.clear();
    };
  }, []);

  useEffect(() => {
    let lastSelectedRow: HTMLTableRowElement | null = null;
    let headerOverlay: HTMLDivElement | null = null;

    const ensureHeaderOverlay = () => {
      if (headerOverlay?.isConnected) return headerOverlay;
      headerOverlay = document.createElement('div');
      headerOverlay.className = 'app-table-floating-header';
      headerOverlay.setAttribute('aria-hidden', 'true');
      Object.assign(headerOverlay.style, {
        position: 'fixed',
        zIndex: '55',
        display: 'flex',
        alignItems: 'stretch',
        height: '24px',
        overflow: 'hidden',
        pointerEvents: 'none',
        background: 'var(--zanoun-primary)',
        color: '#ffffff',
        border: '1px solid rgba(255,255,255,0.35)',
        boxShadow: '0 4px 12px rgba(15,23,42,0.18)',
        fontSize: '10px',
        fontWeight: '900',
        lineHeight: '1',
      });
      document.body.appendChild(headerOverlay);
      return headerOverlay;
    };

    const getHeaderLabels = (table: HTMLTableElement) => {
      const headerRows = table.tHead ? Array.from(table.tHead.rows) : [];
      const headerRow = [...headerRows].reverse().find(row => row.cells.length > 0);
      if (!headerRow) return [];

      const labels: string[] = [];
      Array.from(headerRow.cells).forEach((headerCell) => {
        if (headerCell.hidden || getComputedStyle(headerCell).display === 'none') return;
        const label = headerCell.textContent?.trim()
          || headerCell.getAttribute('aria-label')
          || headerCell.getAttribute('title')
          || '';
        for (let index = 0; index < headerCell.colSpan; index += 1) labels.push(label);
      });
      return labels;
    };

    const hideHeaderOverlay = () => {
      if (headerOverlay) headerOverlay.style.display = 'none';
    };

    const showHeaderOverlay = (row: HTMLTableRowElement | null) => {
      if (!row || row.parentElement?.tagName === 'THEAD') {
        hideHeaderOverlay();
        return;
      }

      const table = row.closest<HTMLTableElement>('table');
      if (
        !table
        || table.dataset.appTableEnhanced === 'true'
        || table.closest('[data-disable-app-table-hover]')
        || document.querySelector('[data-disable-app-table-hover="overlay"]')
      ) {
        hideHeaderOverlay();
        return;
      }
      if (table.tBodies[0]?.rows[0] === row) {
        hideHeaderOverlay();
        return;
      }
      const rowRect = row.getBoundingClientRect();
      if (!rowRect.width || !rowRect.height) {
        hideHeaderOverlay();
        return;
      }

      const overlay = ensureHeaderOverlay();
      const labels = getHeaderLabels(table);
      overlay.replaceChildren();
      overlay.style.display = 'flex';
      overlay.style.direction = getComputedStyle(table).direction;
      overlay.style.left = `${rowRect.left}px`;
      overlay.style.top = `${Math.max(0, rowRect.top - 26)}px`;
      overlay.style.width = `${rowRect.width}px`;

      let headerIndex = 0;
      Array.from(row.cells).forEach((cell) => {
        if (cell.hidden || getComputedStyle(cell).display === 'none') return;
        const cellRect = cell.getBoundingClientRect();
        const label = labels[headerIndex]
          || cell.getAttribute('aria-label')
          || cell.textContent?.trim()
          || '';
        const item = document.createElement('span');
        item.textContent = label;
        item.title = label;
        Object.assign(item.style, {
          position: 'absolute',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          left: `${cellRect.left - rowRect.left}px`,
          top: '0',
          width: `${cellRect.width}px`,
          height: '24px',
          padding: '0 6px',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          borderInlineEnd: '1px solid rgba(255,255,255,0.28)',
        });
        overlay.appendChild(item);
        headerIndex += cell.colSpan;
      });
    };

    const showSelectedRowHeader = () => {
      if (lastSelectedRow?.isConnected) {
        showHeaderOverlay(lastSelectedRow);
      } else {
        hideHeaderOverlay();
      }
    };

    const getTableRow = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      const row = target.closest<HTMLTableRowElement>('tr');
      if (!row || row.parentElement?.tagName === 'THEAD') return null;
      return row;
    };

    const handlePointerMove = (event: PointerEvent) => {
      const row = getTableRow(document.elementFromPoint(event.clientX, event.clientY));
      if (row) showHeaderOverlay(row);
      else showSelectedRowHeader();
    };

    const handlePointerOut = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      const table = event.target.closest<HTMLTableElement>('table');
      if (table && event.relatedTarget instanceof Node && table.contains(event.relatedTarget)) return;
      showSelectedRowHeader();
    };

    const handleClick = () => {
      window.requestAnimationFrame(() => {
        const selected = document.querySelector<HTMLTableRowElement>('tr[data-app-table-selected]');
        lastSelectedRow = selected?.isConnected ? selected : null;
        showSelectedRowHeader();
      });
    };

    const handleClearSelection = () => {
      lastSelectedRow = null;
      hideHeaderOverlay();
    };

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (!(mutation.target instanceof HTMLTableRowElement)) continue;
        if (mutation.target.hasAttribute('data-app-table-selected')) {
          lastSelectedRow = mutation.target;
          showHeaderOverlay(lastSelectedRow);
        } else if (mutation.target === lastSelectedRow) {
          lastSelectedRow = null;
          hideHeaderOverlay();
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-app-table-selected'],
    });

    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('clearAppTableSelection', handleClearSelection);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('clearAppTableSelection', handleClearSelection);
      observer.disconnect();
      headerOverlay?.remove();
    };
  }, []);

  useEffect(() => {
    let headerOverlay: HTMLDivElement | null = null;
    let renderedTable: HTMLTableElement | null = null;
    let frameId: number | null = null;
    let rebuildHeader = true;

    const ensureHeaderOverlay = () => {
      if (headerOverlay?.isConnected) return headerOverlay;
      headerOverlay = document.createElement('div');
      headerOverlay.className = 'app-table-sticky-header';
      headerOverlay.setAttribute('aria-hidden', 'true');
      Object.assign(headerOverlay.style, {
        position: 'fixed',
        zIndex: '55',
        display: 'none',
        overflow: 'hidden',
        pointerEvents: 'none',
        background: '#fff',
        boxShadow: '0 2px 8px rgba(15,23,42,0.12)',
      });
      document.body.appendChild(headerOverlay);
      return headerOverlay;
    };

    const findScrollParent = (table: HTMLTableElement, axis: 'x' | 'y') => {
      let parent = table.parentElement;
      while (parent && parent !== document.body) {
        const style = window.getComputedStyle(parent);
        const overflow = axis === 'x' ? style.overflowX : style.overflowY;
        const hasScroll = axis === 'x'
          ? parent.scrollWidth > parent.clientWidth + 1
          : parent.scrollHeight > parent.clientHeight + 1;
        if (/(auto|scroll|hidden|clip)/.test(overflow) && (axis === 'x' || hasScroll)) return parent;
        parent = parent.parentElement;
      }
      return null;
    };

    const renderHeader = (source: HTMLTableElement) => {
      const overlay = ensureHeaderOverlay();
      const clone = source.cloneNode(false) as HTMLTableElement;
      clone.removeAttribute('id');
      clone.dataset.appTableFloatingClone = 'true';
      const clonedHead = source.tHead.cloneNode(true) as HTMLTableSectionElement;
      clone.appendChild(clonedHead);

      const copyHeaderStyle = (from: HTMLElement, to: HTMLElement) => {
        const style = window.getComputedStyle(from);
        Object.assign(to.style, {
          backgroundColor: style.backgroundColor,
          color: style.color,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          lineHeight: style.lineHeight,
          textAlign: style.textAlign,
          verticalAlign: style.verticalAlign,
        });
      };
      copyHeaderStyle(source, clone);
      copyHeaderStyle(source.tHead, clonedHead);
      Array.from(source.tHead.rows).forEach((row, rowIndex) => {
        const clonedRow = clonedHead.rows[rowIndex];
        if (!clonedRow) return;
        copyHeaderStyle(row, clonedRow);
        Array.from(row.cells).forEach((cell, cellIndex) => {
          const clonedCell = clonedRow.cells[cellIndex];
          if (!clonedCell) return;
          copyHeaderStyle(cell, clonedCell);
          const style = window.getComputedStyle(cell);
          clonedCell.style.padding = style.padding;
          clonedCell.style.borderTop = style.borderTop;
          clonedCell.style.borderRight = style.borderRight;
          clonedCell.style.borderBottom = style.borderBottom;
          clonedCell.style.borderLeft = style.borderLeft;
        });
      });

      const sourceCells = Array.from(source.tHead.querySelectorAll<HTMLTableCellElement>('th, td'));
      const cloneCells = Array.from(clone.tHead!.querySelectorAll<HTMLTableCellElement>('th, td'));
      sourceCells.forEach((cell, index) => {
        const target = cloneCells[index];
        if (!target) return;
        const rect = cell.getBoundingClientRect();
        target.style.width = `${rect.width}px`;
        target.style.minWidth = `${rect.width}px`;
        target.style.height = `${rect.height}px`;
      });

      Object.assign(clone.style, {
        position: 'absolute',
        top: '0',
        tableLayout: 'fixed',
        borderCollapse: 'collapse',
        borderSpacing: '0',
      });
      overlay.replaceChildren(clone);
      renderedTable = source;
    };

    const updateHeader = () => {
      frameId = null;
      const hasVisibleDialog = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [aria-modal="true"]'))
        .some(dialog => {
          const style = window.getComputedStyle(dialog);
          return style.display !== 'none'
            && style.visibility !== 'hidden'
            && dialog.getClientRects().length > 0;
        });
      if (hasVisibleDialog) {
        if (headerOverlay) headerOverlay.style.display = 'none';
        renderedTable = null;
        return;
      }

      const viewportBottom = window.innerHeight;
      const candidates = Array.from(document.querySelectorAll<HTMLTableElement>(
        'table[data-app-table-enhanced="true"]:not([data-app-table-floating-clone="true"])'
      )).map(table => {
        if (!table.isConnected || !table.tHead || table.closest('[hidden], [aria-hidden="true"]')) return null;
        const tableRect = table.getBoundingClientRect();
        const headerRect = table.tHead.getBoundingClientRect();
        const verticalParent = findScrollParent(table, 'y');
        const verticalRect = verticalParent?.getBoundingClientRect();
        const stickyTop = verticalParent ? verticalRect!.top + verticalParent.clientTop : 0;
        const scrollBottom = verticalParent
          ? verticalRect!.bottom - (verticalParent.offsetHeight - verticalParent.clientHeight - verticalParent.clientTop)
          : viewportBottom;
        if (
          headerRect.bottom > stickyTop + 1
          || tableRect.bottom <= stickyTop + 1
          || tableRect.top >= scrollBottom
          || tableRect.right <= 0
          || tableRect.left >= window.innerWidth
        ) return null;
        return { table, tableRect, headerRect, stickyTop };
      }).filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
        .sort((a, b) => b.tableRect.top - a.tableRect.top);

      const active = candidates[0];
      if (!active) {
        if (headerOverlay) headerOverlay.style.display = 'none';
        renderedTable = null;
        return;
      }

      const { table, tableRect, headerRect, stickyTop } = active;
      if (renderedTable !== table || rebuildHeader) renderHeader(table);
      rebuildHeader = false;

      const overlay = ensureHeaderOverlay();
      const horizontalParent = findScrollParent(table, 'x');
      const clipRect = horizontalParent?.getBoundingClientRect();
      const left = horizontalParent ? clipRect!.left + horizontalParent.clientLeft : tableRect.left;
      const width = horizontalParent ? horizontalParent.clientWidth : tableRect.width;
      const clone = overlay.firstElementChild as HTMLTableElement | null;
      if (clone) {
        const cloneWidth = `${tableRect.width}px`;
        const cloneLeft = `${tableRect.left - left}px`;
        if (clone.style.width !== cloneWidth) clone.style.width = cloneWidth;
        if (clone.style.minWidth !== cloneWidth) clone.style.minWidth = cloneWidth;
        if (clone.style.left !== cloneLeft) clone.style.left = cloneLeft;
      }
      const overlayLeft = `${left}px`;
      const overlayTop = `${stickyTop}px`;
      const overlayWidth = `${width}px`;
      const overlayHeight = `${headerRect.height}px`;
      const direction = window.getComputedStyle(table).direction;
      if (overlay.style.display !== 'block') overlay.style.display = 'block';
      if (overlay.style.left !== overlayLeft) overlay.style.left = overlayLeft;
      if (overlay.style.top !== overlayTop) overlay.style.top = overlayTop;
      if (overlay.style.width !== overlayWidth) overlay.style.width = overlayWidth;
      if (overlay.style.height !== overlayHeight) overlay.style.height = overlayHeight;
      if (overlay.style.direction !== direction) overlay.style.direction = direction;
    };

    const scheduleUpdate = (rebuild = false) => {
      rebuildHeader ||= rebuild;
      if (frameId === null) frameId = window.requestAnimationFrame(updateHeader);
    };
    const handleScroll = () => scheduleUpdate();
    const handleResize = () => scheduleUpdate(true);

    const mutationObserver = new MutationObserver(mutations => {
      const hasPageMutation = mutations.some(mutation => !headerOverlay?.contains(mutation.target));
      if (hasPageMutation) scheduleUpdate(true);
    });
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'data-app-table-filtered-total', 'data-app-table-has-serial', 'hidden', 'style'],
    });
    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    scheduleUpdate(true);

    return () => {
      mutationObserver.disconnect();
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      headerOverlay?.remove();
    };
  }, []);

  if (isServerView) {
    return (
      <AppProvider>
        {isServerAuthenticated ? (
          <ServerDashboard />
        ) : (
          <ServerLogin onAuthenticated={() => setIsServerAuthenticated(true)} />
        )}
      </AppProvider>
    );
  }

  return (
    <ErrorBoundary>
      <Suspense fallback={<LoadingPanel message={document.documentElement.lang.toLowerCase().startsWith('ar') ? 'يتم تحميل موارد النظام...' : 'Loading system resources...'} />}>
        <AppProvider>
          <StartupDataGate>
            <LicenseGuard>
              <ServerConfigGuard showSetup={isServerSetupView}>
                <GlobalLoadingOverlay />
                <GlobalProgressBar />
                <ContentRouter onOpenChat={() => setIsChatOpen(true)} />
                <Toaster
                  position="bottom-center"
                  visibleToasts={4}
                  closeButton
                  richColors
                  toastOptions={{
                    duration: 4000,
                    style: {
                      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
                      borderRadius: '10px',
                      padding: '12px 14px',
                    },
                    classNames: {
                      toast: 'group toast',
                      title: 'text-sm font-black leading-5',
                      description: 'text-[11px] leading-4 opacity-90',
                      actionButton: 'border-0 bg-blue-600 text-white hover:bg-blue-700 rounded-lg',
                      cancelButton: 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 rounded-lg',
                      closeButton: 'border-0 bg-gray-100 text-gray-700 hover:bg-gray-200',
                    },
                  }}
                  icons={{
                    warning: <TriangleAlert className="h-5 w-5 text-amber-600" />,
                    info: <Info className="h-5 w-5 text-sky-600" />,
                    success: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
                    error: <CircleAlert className="h-5 w-5 text-red-600" />,
                  }}
                />
                <Suspense fallback={null}>
                  <ReportAutomator />
                  <ManagersModal />
                  <EmailSettingsModal />
                </Suspense>
                <AttendanceReminder />
                <ChatModal isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} isAr={true} />
              </ServerConfigGuard>
            </LicenseGuard>
          </StartupDataGate>
        </AppProvider>
      </Suspense>
    </ErrorBoundary>
  );
};

export default App;
