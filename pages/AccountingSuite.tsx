import React, { useCallback, useEffect, useMemo, useState, Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../AppContext';
import { accountingApi } from '../services/accountingApi';
import type { ChartAccount, JournalEntry, JournalLine } from '../accounting/types';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  GitBranch,
  BookMarked,
  NotebookText,
  Scale,
  FileSpreadsheet,
  Factory,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle,
  Download,
  Users,
  Building2,
  ClipboardCheck,
  Sliders,
  PenTool,
} from 'lucide-react';
import { AccountingDashboardCards } from '../components/accounting/AccountingDashboardCards';
import Quotations from './Quotations';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { calculateOrderAnalysis } from '../services/costService';
import type { AccountingNavTarget } from '../components/accounting/accountingSidebarMenu.config';
import { findItemLabelKey } from '../components/accounting/accountingSidebarMenu.config';
import type { AccountingTabId } from '../components/accounting/accountingTabId';

const Invoices = lazy(() => import('./Invoices'));
const Customers = lazy(() => import('./Customers'));
const Clients = lazy(() => import('./Clients'));
const FinishedProducts = lazy(() => import('./FinishedProducts'));
const Purchasing = lazy(() => import('./Purchasing'));

const EmbedLoader = () => (
  <div className="flex justify-center items-center py-20">
    <div className="w-9 h-9 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

function AccPlaceholder({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <div className="max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-base font-black text-slate-800">{t(titleKey)}</h3>
      <p className="text-sm text-slate-500 mt-2 leading-relaxed">{t('acc_placeholder_hint')}</p>
    </div>
  );
}

const REPORT_PLACEHOLDER_LEAVES = new Set([
  'rep_cf',
  'rep_partner_gl',
  'rep_aged_ar',
  'rep_aged_ap',
  'rep_tax',
  'rep_fin',
  'rep_inv_an',
  'rep_analytic',
  'rep_exec',
]);

const CFG_PLACEHOLDER_LEAVES = new Set([
  'cfg_journals',
  'cfg_currencies',
  'cfg_fiscal',
  'cfg_multi_ledger',
  'cfg_checks',
  'cfg_depr_models',
  'cfg_declaration_types',
  'cfg_pay_terms',
  'cfg_followup',
  'cfg_prod_cats',
  'cfg_pay_providers',
  'cfg_pay_methods',
  'cfg_closing_dates',
  'cfg_tax_returns',
]);

const CUSTOMER_LEAVES = new Set(['cust_invoices', 'cust_credit', 'cust_payments', 'cust_products', 'cust_directory']);
const VENDOR_LEAVES = new Set(['vend_bills', 'vend_refunds', 'vend_payments', 'vend_products', 'vend_suppliers']);

export type { AccountingTabId };

const today = () => format(new Date(), 'yyyy-MM-dd');
const monthStart = () => format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd');

type AccountingSuiteProps = {
  /** وضع الشريط الجانبي المحاسبي — يخفي تبويبات الشاشة ويربط التنقل بالـ shell */
  sidebarMode?: boolean;
  nav?: AccountingNavTarget;
  onNavigate?: (n: AccountingNavTarget) => void;
};

export default function AccountingSuite({
  sidebarMode = false,
  nav: navProp,
  onNavigate,
}: AccountingSuiteProps) {
  const { t } = useTranslation();
  const { settings, isAr, user, setActiveTab, setShowModuleHub } = useApp();
  const { operationOrders, purchaseRequests, products, materialPrices, employees, costSheets, sections } = useAppData();
  const dir = settings.language === 'ar' ? 'rtl' : 'ltr';

  const [internalTab, setInternalTab] = useState<AccountingTabId>('dashboard');
  const tab = sidebarMode && navProp ? navProp.tab : internalTab;
  const leaf = sidebarMode && navProp ? navProp.leaf : undefined;

  const goNav = useCallback(
    (target: AccountingNavTarget) => {
      if (sidebarMode && onNavigate) onNavigate(target);
      else setInternalTab(target.tab);
    },
    [sidebarMode, onNavigate]
  );

  const setTab = (id: AccountingTabId) => goNav({ tab: id });
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<ChartAccount[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [meta, setMeta] = useState<{ defaultVatRate: number; journalCount: number; postedCount: number } | null>(null);

  const [ledgerAccountId, setLedgerAccountId] = useState('');
  const [ledgerFrom, setLedgerFrom] = useState(monthStart);
  const [ledgerTo, setLedgerTo] = useState(today);
  const [ledgerData, setLedgerData] = useState<any>(null);

  const [trialDate, setTrialDate] = useState(today);
  const [trialData, setTrialData] = useState<any>(null);

  const [repFrom, setRepFrom] = useState(monthStart);
  const [repTo, setRepTo] = useState(today);
  const [incomeData, setIncomeData] = useState<any>(null);
  const [bsData, setBsData] = useState<any>(null);

  const [draftJournal, setDraftJournal] = useState<{
    date: string;
    descriptionAr: string;
    lines: { accountId: string; debit: string; credit: string }[];
  }>({
    date: today(),
    descriptionAr: '',
    lines: [
      { accountId: '', debit: '', credit: '' },
      { accountId: '', debit: '', credit: '' },
    ],
  });

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [prodRaw, setProdRaw] = useState('');
  const [prodLabor, setProdLabor] = useState('');
  const [vatInput, setVatInput] = useState('14');

  const loadAccounts = useCallback(async () => {
    const r = await accountingApi.listAccounts();
    setAccounts(r.accounts);
    if (r.accounts.length && !ledgerAccountId) setLedgerAccountId(r.accounts.find((a) => a.isPostable)?.id || '');
  }, [ledgerAccountId]);

  const loadJournals = useCallback(async () => {
    const r = await accountingApi.listJournals();
    setJournals(r.journals);
  }, []);

  const refreshMeta = useCallback(async () => {
    const m = await accountingApi.meta();
    setMeta(m);
    setVatInput(String(m.defaultVatRate ?? 14));
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadAccounts(), loadJournals(), refreshMeta()]);
    } catch (e) {
      toast.error(t('accounting_server_error'));
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [loadAccounts, loadJournals, refreshMeta, t]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const postableAccounts = useMemo(() => accounts.filter((a) => a.isPostable), [accounts]);

  const chartRows = useMemo(() => {
    const byParent = new Map<string | null, ChartAccount[]>();
    for (const a of accounts) {
      const k = a.parentId;
      if (!byParent.has(k)) byParent.set(k, []);
      byParent.get(k)!.push(a);
    }
    const sortFn = (x: ChartAccount, y: ChartAccount) => x.code.localeCompare(y.code, undefined, { numeric: true });
    const walk = (parentId: string | null, depth: number): React.ReactNode[] => {
      const kids = (byParent.get(parentId) || []).sort(sortFn);
      return kids.flatMap((a) => [
        <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50/80">
          <td className="py-2 px-3 font-mono text-xs" style={{ paddingInlineStart: `${depth * 16 + 8}px` }}>
            {a.code}
          </td>
          <td className="py-2 px-3 font-bold text-slate-800">{isAr ? a.nameAr : a.nameEn}</td>
          <td className="py-2 px-3 text-xs text-slate-500">{a.type}</td>
          <td className="py-2 px-3 text-center">{a.isPostable ? '✓' : '—'}</td>
        </tr>,
        ...walk(a.id, depth + 1),
      ]);
    };
    return walk(null, 0);
  }, [accounts, isAr]);

  const saveDraftJournal = async () => {
    setLoading(true);
    try {
      const lines: Omit<JournalLine, 'id'>[] = draftJournal.lines
        .filter((l) => l.accountId)
        .map((l) => ({
          accountId: l.accountId,
          debit: parseFloat(l.debit) || 0,
          credit: parseFloat(l.credit) || 0,
        }));
      await accountingApi.createJournal({
        date: draftJournal.date,
        descriptionAr: draftJournal.descriptionAr || (isAr ? 'قيد يومي' : 'Journal entry'),
        lines,
        createdBy: user?.username ?? null,
      });
      toast.success(isAr ? 'تم حفظ المسودة' : 'Draft saved');
      await loadJournals();
      setDraftJournal({
        date: today(),
        descriptionAr: '',
        lines: [
          { accountId: '', debit: '', credit: '' },
          { accountId: '', debit: '', credit: '' },
        ],
      });
    } catch (e: any) {
      toast.error(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  const loadLedger = async () => {
    if (!ledgerAccountId) return;
    setLoading(true);
    try {
      const data = await accountingApi.ledger(ledgerAccountId, ledgerFrom, ledgerTo);
      setLedgerData(data);
    } catch (e: any) {
      toast.error(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  const loadTrial = async () => {
    setLoading(true);
    try {
      const data = await accountingApi.trialBalance(trialDate);
      setTrialData(data);
    } catch (e: any) {
      toast.error(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      const [inc, bs] = await Promise.all([
        accountingApi.incomeStatement(repFrom, repTo),
        accountingApi.balanceSheet(repTo),
      ]);
      setIncomeData(inc);
      setBsData(bs);
    } catch (e: any) {
      toast.error(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  const exportTrialExcel = async () => {
    if (!trialData?.rows?.length) {
      toast.message(isAr ? 'حمّل ميزان المراجعة أولاً' : 'Load trial balance first');
      return;
    }
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(isAr ? 'ميزان_مراجعة' : 'TrialBalance');
    ws.addRow([t('accounting_code'), t('accounting_name'), t('accounting_debit'), t('accounting_credit')]);
    for (const r of trialData.rows) {
      ws.addRow([r.code, r.nameAr, r.debit, r.credit]);
    }
    ws.addRow(['', t('accounting_total_debit'), trialData.totalDebit, trialData.totalCredit]);
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `trial_balance_${trialDate}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const selectedOrder = useMemo(
    () => operationOrders.find((o) => o.id === selectedOrderId),
    [operationOrders, selectedOrderId]
  );

  const orderAnalysis = useMemo(() => {
    if (!selectedOrder) return null;
    try {
      return calculateOrderAnalysis(
        selectedOrder,
        purchaseRequests,
        operationOrders,
        products,
        materialPrices,
        employees,
        costSheets,
        sections,
        undefined,
        settings
      );
    } catch {
      return null;
    }
  }, [selectedOrder, purchaseRequests, operationOrders, products, materialPrices, employees, costSheets, sections, settings]);

  useEffect(() => {
    if (orderAnalysis) {
      const raw = Math.round(orderAnalysis.materialCost * 100) / 100;
      const other = Math.round((orderAnalysis.totalCost - orderAnalysis.materialCost) * 100) / 100;
      setProdRaw(String(raw));
      setProdLabor(String(other));
    }
  }, [orderAnalysis]);

  const createProductionDraft = async () => {
    if (!selectedOrder) return;
    setLoading(true);
    try {
      await accountingApi.fromProduction({
        operationOrderId: selectedOrder.id,
        operationOrderNumber: selectedOrder.orderNumber || selectedOrder.id,
        date: today(),
        rawMaterialCost: parseFloat(prodRaw) || 0,
        laborAndOverheadCost: parseFloat(prodLabor) || 0,
        createdBy: user?.username ?? null,
      });
      toast.success(isAr ? 'تم إنشاء مسودة قيد الإنتاج' : 'Production draft created');
      await loadJournals();
      setTab('journals');
    } catch (e: any) {
      toast.error(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'dashboard' || tab === 'reports') {
      loadReports();
    }
    if (tab === 'trial' && !trialData) loadTrial();
  }, [tab]);

  const goFactory = (mainTab: string) => {
    setShowModuleHub(false);
    setActiveTab(mainTab);
  };

  const tabs: { id: AccountingTabId; icon: React.ReactNode; label: string }[] = [
    { id: 'dashboard', icon: <LayoutDashboard size={18} />, label: t('acc_nav_dashboard') },
    { id: 'quotations', icon: <PenTool size={18} />, label: t('acc_nav_quotations') },
    { id: 'customers', icon: <Users size={18} />, label: t('acc_nav_customers') },
    { id: 'vendors', icon: <Building2 size={18} />, label: t('acc_nav_vendors') },
    { id: 'journals', icon: <BookMarked size={18} />, label: t('acc_nav_journals') },
    { id: 'chart', icon: <GitBranch size={18} />, label: t('acc_nav_chart') },
    { id: 'ledger', icon: <NotebookText size={18} />, label: t('acc_nav_ledger') },
    { id: 'trial', icon: <Scale size={18} />, label: t('acc_nav_trial') },
    { id: 'review', icon: <ClipboardCheck size={18} />, label: t('acc_nav_review') },
    { id: 'reports', icon: <FileSpreadsheet size={18} />, label: t('acc_nav_reporting') },
    { id: 'configuration', icon: <Sliders size={18} />, label: t('acc_nav_configuration') },
    { id: 'production', icon: <Factory size={18} />, label: t('acc_nav_production') },
  ];

  return (
    <div className={`min-h-screen flex flex-col ${sidebarMode ? 'gap-0' : 'gap-4'}`} dir={dir}>
      {!sidebarMode && (
        <>
          <header className="shrink-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/50 bg-[#e8edf3]/95 backdrop-blur-md">
            <div className="min-w-0">
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">{t('accounting_suite_title')}</h1>
              <p className="text-xs text-slate-500 font-bold mt-1">
                {meta ? `${t('accounting_journal_no')}: ${meta.journalCount} · ${t('accounting_posted')}: ${meta.postedCount}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refreshAll()}
              disabled={loading}
              className="neu-button rounded-xl px-4 py-2 flex items-center gap-2 text-sm font-black text-blue-700 shrink-0"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              {t('accounting_refresh')}
            </button>
          </header>

          <div className="fc-page-tabs items-center">
            {tabs
              .filter((x) => x.id !== 'quotations' || user?.permissions.quotations !== 'none')
              .map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setTab(x.id)}
                  aria-selected={tab === x.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black transition-all shrink-0 ${
                    tab === x.id ? 'neu-inset text-blue-700' : 'text-slate-600 hover:text-blue-600'
                  }`}
                >
                  {x.icon}
                  {x.label}
                </button>
              ))}
          </div>
        </>
      )}

      {sidebarMode && meta && (
        <p className="px-4 md:px-8 pt-3 text-[11px] font-bold text-slate-500">
          {t('accounting_journal_no')}: {meta.journalCount} · {t('accounting_posted')}: {meta.postedCount}
        </p>
      )}

      <motion.div
        key={`${tab}-${leaf ?? ''}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`flex-1 overflow-auto min-h-0 ${
          sidebarMode ? 'p-4 md:p-6 bg-[#f4f5f8]' : 'neu-flat border border-white/50 rounded-3xl p-4 md:p-6'
        }`}
      >
        {tab === 'dashboard' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase">{t('accounting_revenue')}</p>
                <p className="text-2xl font-black text-emerald-600">{incomeData?.revenue?.toLocaleString() ?? '—'}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase">{t('accounting_expense')}</p>
                <p className="text-2xl font-black text-rose-600">{incomeData?.expense?.toLocaleString() ?? '—'}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase">{t('accounting_net')}</p>
                <p className="text-2xl font-black text-blue-600">{incomeData?.net?.toLocaleString() ?? '—'}</p>
              </div>
            </div>
            <AccountingDashboardCards
              dir={dir}
              incomeData={incomeData}
              loading={loading}
              onRefresh={() => void loadReports()}
              onNavigate={(id) => goNav({ tab: id as AccountingTabId })}
              onOpenFactory={goFactory}
            />
          </div>
        )}

        {tab === 'quotations' &&
          (user?.permissions.quotations !== 'none' ? (
            <div className="min-h-[70vh] -mx-4 md:-mx-6">
              <Quotations />
            </div>
          ) : (
            <p className="text-sm text-slate-500 font-bold">{isAr ? 'لا تملك صلاحية عروض الأسعار.' : 'No permission for quotations.'}</p>
          ))}

        {tab === 'customers' && (
          <>
            {leaf === 'cust_invoices' && (
              <Suspense fallback={<EmbedLoader />}>
                <div className="min-h-[65vh] -mx-4 md:-mx-6">
                  <Invoices />
                </div>
              </Suspense>
            )}
            {leaf === 'cust_credit' && <AccPlaceholder titleKey="acc_sub_cust_credit" />}
            {leaf === 'cust_payments' && <AccPlaceholder titleKey="acc_sub_cust_payments" />}
            {leaf === 'cust_products' && (
              <Suspense fallback={<EmbedLoader />}>
                <div className="min-h-[65vh] -mx-4 md:-mx-6">
                  <FinishedProducts />
                </div>
              </Suspense>
            )}
            {leaf === 'cust_directory' && (
              <Suspense fallback={<EmbedLoader />}>
                <div className="min-h-[65vh] -mx-4 md:-mx-6">
                  <Customers />
                </div>
              </Suspense>
            )}
            {(!leaf || !CUSTOMER_LEAVES.has(leaf)) && (
              <div className="max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-bold text-slate-600">{t('acc_pick_from_sidebar')}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => goNav({ tab: 'customers', leaf: 'cust_directory' })}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-black"
                  >
                    {t('acc_customers_open')}
                  </button>
                  {user?.permissions.quotations !== 'none' && (
                    <button
                      type="button"
                      onClick={() => goNav({ tab: 'quotations' })}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-black text-slate-700 hover:bg-slate-50"
                    >
                      {t('acc_customers_quotations')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'vendors' && (
          <>
            {leaf === 'vend_bills' && (
              <Suspense fallback={<EmbedLoader />}>
                <div className="min-h-[65vh] -mx-4 md:-mx-6">
                  <Purchasing />
                </div>
              </Suspense>
            )}
            {leaf === 'vend_refunds' && <AccPlaceholder titleKey="acc_sub_vend_refunds" />}
            {leaf === 'vend_payments' && <AccPlaceholder titleKey="acc_sub_vend_payments" />}
            {leaf === 'vend_products' && (
              <Suspense fallback={<EmbedLoader />}>
                <div className="min-h-[65vh] -mx-4 md:-mx-6">
                  <FinishedProducts />
                </div>
              </Suspense>
            )}
            {leaf === 'vend_suppliers' && (
              <Suspense fallback={<EmbedLoader />}>
                <div className="min-h-[65vh] -mx-4 md:-mx-6">
                  <Clients />
                </div>
              </Suspense>
            )}
            {(!leaf || !VENDOR_LEAVES.has(leaf)) && (
              <div className="max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-bold text-slate-600">{t('acc_pick_from_sidebar')}</p>
              </div>
            )}
          </>
        )}

        {tab === 'review' && (
          <>
            {leaf === 'rev_reconcile' ? (
              <div className="max-w-2xl space-y-4">
                <h2 className="text-lg font-black text-slate-900">{t('acc_sub_acc_reconcile')}</h2>
                <p className="text-sm text-slate-600">{t('acc_review_hint')}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled className="rounded-xl bg-blue-600/50 text-white px-4 py-2.5 text-xs font-black cursor-not-allowed">
                    {t('acc_review_reconcile')}
                  </button>
                  <button type="button" disabled className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-black text-slate-500 cursor-not-allowed">
                    {t('acc_review_audit')}
                  </button>
                </div>
              </div>
            ) : (
              <AccPlaceholder titleKey={findItemLabelKey({ tab: 'review', leaf }) || 'acc_review_title'} />
            )}
          </>
        )}

        {tab === 'chart' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right border-b border-slate-200">
                  <th className="py-2 px-3 text-start">{t('accounting_code')}</th>
                  <th className="py-2 px-3 text-start">{t('accounting_name')}</th>
                  <th className="py-2 px-3">{t('accounting_type')}</th>
                  <th className="py-2 px-3">{t('accounting_postable')}</th>
                </tr>
              </thead>
              <tbody>{chartRows}</tbody>
            </table>
          </div>
        )}

        {tab === 'journals' && (leaf === 'acc_assets' || leaf === 'acc_loans') && (
          <AccPlaceholder titleKey={findItemLabelKey({ tab: 'journals', leaf }) || 'acc_nav_journals'} />
        )}

        {tab === 'journals' && leaf !== 'acc_assets' && leaf !== 'acc_loans' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3 className="font-black text-slate-700">{t('accounting_new_journal')}</h3>
                <input
                  type="date"
                  className="w-full neu-inset rounded-xl p-2 text-sm"
                  value={draftJournal.date}
                  onChange={(e) => setDraftJournal((d) => ({ ...d, date: e.target.value }))}
                />
                <input
                  className="w-full neu-inset rounded-xl p-2 text-sm"
                  placeholder={t('accounting_description')}
                  value={draftJournal.descriptionAr}
                  onChange={(e) => setDraftJournal((d) => ({ ...d, descriptionAr: e.target.value }))}
                />
                <p className="text-[10px] text-slate-500">{t('accounting_hint_double_entry')}</p>
                {draftJournal.lines.map((line, i) => (
                  <div key={i} className="flex flex-wrap gap-2 items-center">
                    <select
                      className="flex-1 min-w-[140px] neu-inset rounded-xl p-2 text-xs"
                      value={line.accountId}
                      onChange={(e) => {
                        const lines = [...draftJournal.lines];
                        lines[i] = { ...lines[i], accountId: e.target.value };
                        setDraftJournal((d) => ({ ...d, lines }));
                      }}
                    >
                      <option value="">{t('accounting_select_account')}</option>
                      {postableAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {isAr ? a.nameAr : a.nameEn}
                        </option>
                      ))}
                    </select>
                    <input
                      className="w-24 neu-inset rounded-xl p-2 text-xs"
                      placeholder={t('accounting_debit')}
                      value={line.debit}
                      onChange={(e) => {
                        const lines = [...draftJournal.lines];
                        lines[i] = { ...lines[i], debit: e.target.value };
                        setDraftJournal((d) => ({ ...d, lines }));
                      }}
                    />
                    <input
                      className="w-24 neu-inset rounded-xl p-2 text-xs"
                      placeholder={t('accounting_credit')}
                      value={line.credit}
                      onChange={(e) => {
                        const lines = [...draftJournal.lines];
                        lines[i] = { ...lines[i], credit: e.target.value };
                        setDraftJournal((d) => ({ ...d, lines }));
                      }}
                    />
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="neu-button rounded-xl px-3 py-2 text-xs font-black flex items-center gap-1"
                    onClick={() =>
                      setDraftJournal((d) => ({
                        ...d,
                        lines: [...d.lines, { accountId: '', debit: '', credit: '' }],
                      }))
                    }
                  >
                    <Plus size={14} /> {t('accounting_add_line')}
                  </button>
                  <button
                    type="button"
                    className="neu-button rounded-xl px-3 py-2 text-xs font-black text-blue-700"
                    onClick={saveDraftJournal}
                    disabled={loading}
                  >
                    {t('accounting_save_journal')}
                  </button>
                </div>
              </div>
              <div>
                <h3 className="font-black text-slate-700 mb-2">{t('accounting_tab_journals')}</h3>
                <div className="max-h-80 overflow-y-auto space-y-2">
                  {journals.map((j) => (
                    <div key={j.id} className="neu-inset rounded-xl p-3 text-xs flex flex-col gap-1">
                      <div className="flex justify-between font-black">
                        <span>
                          #{j.entryNumber} — {j.date}
                        </span>
                        <span className={j.status === 'posted' ? 'text-emerald-600' : 'text-amber-600'}>
                          {j.status === 'posted' ? t('accounting_posted') : t('accounting_draft')}
                        </span>
                      </div>
                      <p className="text-slate-600">{j.descriptionAr}</p>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {j.status === 'draft' && (
                          <>
                            <button
                              type="button"
                              className="text-blue-600 font-bold"
                              onClick={async () => {
                                try {
                                  await accountingApi.postJournal(j.id);
                                  await loadJournals();
                                  toast.success(isAr ? 'تم الترحيل' : 'Posted');
                                } catch (e: any) {
                                  toast.error(e?.message);
                                }
                              }}
                            >
                              <CheckCircle size={14} className="inline" /> {t('accounting_post')}
                            </button>
                            <button
                              type="button"
                              className="text-rose-600 font-bold"
                              onClick={async () => {
                                try {
                                  await accountingApi.deleteJournal(j.id);
                                  await loadJournals();
                                } catch (e: any) {
                                  toast.error(e?.message);
                                }
                              }}
                            >
                              <Trash2 size={14} className="inline" /> {t('accounting_delete')}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'ledger' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 items-end">
              <select
                className="neu-inset rounded-xl p-2 text-sm min-w-[200px]"
                value={ledgerAccountId}
                onChange={(e) => setLedgerAccountId(e.target.value)}
              >
                {postableAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {isAr ? a.nameAr : a.nameEn}
                  </option>
                ))}
              </select>
              <input type="date" className="neu-inset rounded-xl p-2 text-sm" value={ledgerFrom} onChange={(e) => setLedgerFrom(e.target.value)} />
              <input type="date" className="neu-inset rounded-xl p-2 text-sm" value={ledgerTo} onChange={(e) => setLedgerTo(e.target.value)} />
              <button type="button" className="neu-button rounded-xl px-4 py-2 text-sm font-black" onClick={loadLedger}>
                {t('accounting_apply')}
              </button>
            </div>
            {ledgerData && (
              <div className="overflow-x-auto">
                <p className="text-sm font-bold mb-2">
                  {t('accounting_opening')}: {ledgerData.openingBalance} · {t('accounting_closing')}: {ledgerData.closingBalance}
                </p>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b">
                      <th className="py-2 px-2">{t('accounting_date')}</th>
                      <th className="py-2 px-2">#</th>
                      <th className="py-2 px-2">{t('accounting_description')}</th>
                      <th className="py-2 px-2">{t('accounting_debit')}</th>
                      <th className="py-2 px-2">{t('accounting_credit')}</th>
                      <th className="py-2 px-2">{t('accounting_balance')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerData.lines?.map((ln: any, i: number) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-1 px-2">{ln.date}</td>
                        <td className="py-1 px-2">{ln.entryNumber}</td>
                        <td className="py-1 px-2">{ln.description}</td>
                        <td className="py-1 px-2">{ln.debit}</td>
                        <td className="py-1 px-2">{ln.credit}</td>
                        <td className="py-1 px-2 font-mono">{ln.balance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'trial' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 items-center">
              <input type="date" className="neu-inset rounded-xl p-2 text-sm" value={trialDate} onChange={(e) => setTrialDate(e.target.value)} />
              <button type="button" className="neu-button rounded-xl px-4 py-2 text-sm font-black" onClick={loadTrial}>
                {t('accounting_apply')}
              </button>
              <button
                type="button"
                className="neu-button rounded-xl px-4 py-2 text-sm font-black flex items-center gap-2"
                onClick={exportTrialExcel}
              >
                <Download size={16} /> {t('accounting_export_excel')}
              </button>
            </div>
            {trialData && (
              <div>
                <p className="text-sm font-black mb-2">
                  {t('accounting_total_debit')}: {trialData.totalDebit} — {t('accounting_total_credit')}: {trialData.totalCredit} —{' '}
                  {trialData.balanced ? t('accounting_trial_balanced') : '⚠'}
                </p>
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b">
                        <th className="py-2 px-2">{t('accounting_code')}</th>
                        <th className="py-2 px-2">{t('accounting_name')}</th>
                        <th className="py-2 px-2">{t('accounting_debit')}</th>
                        <th className="py-2 px-2">{t('accounting_credit')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trialData.rows?.map((r: any) => (
                        <tr key={r.accountId} className="border-b border-slate-100">
                          <td className="py-1 px-2 font-mono">{r.code}</td>
                          <td className="py-1 px-2">{r.nameAr}</td>
                          <td className="py-1 px-2">{r.debit}</td>
                          <td className="py-1 px-2">{r.credit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'reports' && REPORT_PLACEHOLDER_LEAVES.has(leaf || '') && (
          <AccPlaceholder titleKey={findItemLabelKey({ tab: 'reports', leaf }) || 'acc_nav_reporting'} />
        )}

        {tab === 'reports' && !REPORT_PLACEHOLDER_LEAVES.has(leaf || '') && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              <input type="date" className="neu-inset rounded-xl p-2 text-sm" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} />
              <input type="date" className="neu-inset rounded-xl p-2 text-sm" value={repTo} onChange={(e) => setRepTo(e.target.value)} />
              <button type="button" className="neu-button rounded-xl px-4 py-2 text-sm font-black" onClick={loadReports}>
                {t('accounting_apply')}
              </button>
            </div>
            {incomeData && (
              <div className="neu-inset rounded-2xl p-4">
                <h3 className="font-black mb-2">{t('accounting_net')}</h3>
                <p className="text-lg font-mono">{incomeData.net}</p>
                <ul className="mt-2 text-xs space-y-1 max-h-40 overflow-y-auto">
                  {incomeData.detail?.map((d: any, i: number) => (
                    <li key={i}>
                      {d.code} {d.nameAr} — {d.amount}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {bsData && (
              <div className="grid md:grid-cols-3 gap-4 text-xs">
                <div className="neu-inset rounded-2xl p-4">
                  <h4 className="font-black mb-2">{t('accounting_assets')}</h4>
                  <p className="text-lg font-mono">{bsData.assets?.total}</p>
                </div>
                <div className="neu-inset rounded-2xl p-4">
                  <h4 className="font-black mb-2">{t('accounting_liabilities')}</h4>
                  <p className="text-lg font-mono">{bsData.liabilities?.total}</p>
                </div>
                <div className="neu-inset rounded-2xl p-4">
                  <h4 className="font-black mb-2">{t('accounting_equity')}</h4>
                  <p className="text-lg font-mono">{bsData.equityPlusNetIncome}</p>
                  <p className="text-[10px] text-slate-500 mt-1">check Δ {bsData.check}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'production' && (
          <div className="space-y-4 max-w-2xl">
            <p className="text-xs text-slate-600">{t('accounting_link_costs_note')}</p>
            <select
              className="w-full neu-inset rounded-xl p-2 text-sm"
              value={selectedOrderId}
              onChange={(e) => setSelectedOrderId(e.target.value)}
            >
              <option value="">{t('accounting_production_order')}</option>
              {operationOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderNumber || o.id}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-black text-slate-500">{t('accounting_raw_cost')}</label>
                <input className="w-full neu-inset rounded-xl p-2 text-sm" value={prodRaw} onChange={(e) => setProdRaw(e.target.value)} />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-500">{t('accounting_labor_oh')}</label>
                <input className="w-full neu-inset rounded-xl p-2 text-sm" value={prodLabor} onChange={(e) => setProdLabor(e.target.value)} />
              </div>
            </div>
            <button
              type="button"
              className="neu-button rounded-xl px-4 py-3 text-sm font-black text-blue-700"
              onClick={createProductionDraft}
              disabled={!selectedOrderId || loading}
            >
              {t('accounting_create_production_entry')}
            </button>
          </div>
        )}

        {tab === 'configuration' && CFG_PLACEHOLDER_LEAVES.has(leaf || '') && (
          <AccPlaceholder titleKey={findItemLabelKey({ tab: 'configuration', leaf }) || 'acc_config_title'} />
        )}

        {tab === 'configuration' && !CFG_PLACEHOLDER_LEAVES.has(leaf || '') && (
          <div className="max-w-lg space-y-5">
            <div>
              <h2 className="text-lg font-black text-slate-900">{t('acc_config_title')}</h2>
              <p className="text-sm text-slate-600 mt-1">{t('acc_config_hint')}</p>
            </div>
            <button
              type="button"
              onClick={() => goNav({ tab: 'chart' })}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-blue-600 hover:bg-slate-50"
            >
              {t('acc_config_open_chart')}
            </button>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <label className="text-sm font-black">{t('accounting_vat_rate')}</label>
              <input
                className="w-full neu-inset rounded-xl p-2 text-sm"
                value={vatInput}
                onChange={(e) => setVatInput(e.target.value)}
              />
              <button
                type="button"
                className="neu-button rounded-xl px-4 py-2 text-sm font-black bg-blue-600 text-white border-0 hover:bg-blue-700"
                onClick={async () => {
                  try {
                    await accountingApi.setVatRate(parseFloat(vatInput) || 0);
                    await refreshMeta();
                    toast.success(isAr ? 'تم الحفظ' : 'Saved');
                  } catch (e: any) {
                    toast.error(e?.message);
                  }
                }}
              >
                {t('accounting_save_vat')}
              </button>
              <p className="text-[10px] text-slate-500">
                {isAr
                  ? 'ربط الفواتير والضريبة التلقائي يُكمّل لاحقاً مع وحدات المبيعات والمشتريات.'
                  : 'Invoice VAT automation can be extended with sales/purchasing modules.'}
              </p>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
