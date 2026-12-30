import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, FileUp, LineChart, ClipboardList, Landmark, Sparkles } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const ACCENT = 'bg-blue-600 hover:bg-blue-700 text-white';

type IncomeSnapshot = { revenue: number; expense: number; net: number } | null;

export type AccountingDashboardCardsProps = {
  dir: 'rtl' | 'ltr';
  incomeData: IncomeSnapshot;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
  onOpenFactory: (tab: string) => void;
};

export const AccountingDashboardCards: React.FC<AccountingDashboardCardsProps> = ({
  dir,
  incomeData,
  loading,
  onRefresh,
  onNavigate,
  onOpenFactory,
}) => {
  const { t } = useTranslation();

  const salesBars = useMemo(() => {
    if (!incomeData) {
      return [
        { name: '—', v: 0 },
        { name: '—', v: 0 },
      ];
    }
    const r = Math.max(0, Number(incomeData.revenue) || 0);
    const e = Math.max(0, Number(incomeData.expense) || 0);
    return [
      { name: t('accounting_revenue'), v: r },
      { name: t('accounting_expense'), v: e },
    ];
  }, [incomeData, t]);

  const cardClass =
    'rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] flex flex-col min-h-[200px] overflow-hidden';

  const titleClass = 'text-sm font-black text-slate-800 tracking-tight';

  return (
    <div className="space-y-4" dir={dir}>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* Bank */}
        <div className={cardClass}>
          <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <Landmark className="shrink-0 text-blue-600" size={20} />
              <h3 className={`${titleClass} truncate`}>{t('acc_dash_bank')}</h3>
            </div>
          </div>
          <div className="flex-1 p-4 flex flex-col gap-3">
            <p className="text-xs text-slate-500 leading-relaxed">{t('acc_dash_bank_hint')}</p>
            <div className="flex flex-wrap gap-2 opacity-80">
              {['CBC', 'KBC', 'ING', 'Chase'].map((b) => (
                <span
                  key={b}
                  className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80"
                >
                  {b}
                </span>
              ))}
            </div>
            <button type="button" disabled className={`mt-auto rounded-xl px-4 py-2.5 text-xs font-black ${ACCENT} opacity-70 cursor-not-allowed`}>
              {t('acc_dash_search_banks')}
            </button>
          </div>
        </div>

        {/* Purchases / vendor bills */}
        <div className={cardClass}>
          <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <FileUp className="shrink-0 text-blue-600" size={20} />
              <h3 className={`${titleClass} truncate`}>{t('acc_dash_purchases')}</h3>
            </div>
          </div>
          <div className="flex-1 p-4 flex flex-col gap-3">
            <p className="text-xs text-slate-500">{t('acc_dash_purchases_hint')}</p>
            <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/80 py-8 px-3 text-center text-xs text-slate-500">
              {t('acc_dash_dropzone')}
            </div>
            <div className="flex flex-wrap gap-2 mt-auto">
              <button
                type="button"
                onClick={() => onOpenFactory('purchasing')}
                className={`rounded-xl px-4 py-2.5 text-xs font-black ${ACCENT}`}
              >
                {t('acc_dash_upload')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('journals')}
                className="rounded-xl px-4 py-2.5 text-xs font-black border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                {t('acc_dash_manual_bill')}
              </button>
            </div>
          </div>
        </div>

        {/* Sales */}
        <div className={cardClass}>
          <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 border-b border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <LineChart className="shrink-0 text-blue-600" size={20} />
              <h3 className={`${titleClass} truncate`}>{t('acc_dash_sales')}</h3>
            </div>
            <button
              type="button"
              onClick={() => onOpenFactory('invoices')}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black ${ACCENT}`}
            >
              {t('acc_dash_new')}
            </button>
          </div>
          <div className="flex-1 p-3 min-h-[160px]">
            <ResponsiveContainer width="100%" height={160} minHeight={160}>
              <BarChart data={salesBars} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e9e1de" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={40} />
                <Tooltip />
                <Bar dataKey="v" fill="#702638" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Tax returns checklist */}
        <div className={cardClass}>
          <div className="px-4 pt-4 pb-2 flex items-center gap-2 border-b border-slate-100">
            <ClipboardList className="text-blue-600" size={20} />
            <h3 className={titleClass}>{t('acc_dash_tax')}</h3>
          </div>
          <div className="flex-1 p-4 flex flex-col gap-2">
            <ul className="text-xs text-slate-600 space-y-2">
              <li className="flex items-start gap-2">
                <span className="text-slate-400">○</span> {t('acc_dash_tax_step1')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-slate-400">○</span> {t('acc_dash_tax_step2')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-slate-400">○</span> {t('acc_dash_tax_step3')}
              </li>
            </ul>
            <button
              type="button"
              onClick={() => onNavigate('configuration')}
              className={`mt-auto rounded-xl px-4 py-2.5 text-xs font-black ${ACCENT}`}
            >
              {t('acc_dash_tax_cta')}
            </button>
          </div>
        </div>

        {/* IFRS / standards placeholder */}
        <div className={cardClass}>
          <div className="px-4 pt-4 pb-2 flex items-center gap-2 border-b border-slate-100">
            <Building2 className="text-blue-600" size={20} />
            <h3 className={titleClass}>{t('acc_dash_ifrs')}</h3>
          </div>
          <div className="flex-1 p-4 flex flex-col">
            <p className="text-xs text-slate-500 flex-1">{t('acc_dash_ifrs_hint')}</p>
            <button type="button" disabled className={`rounded-xl px-4 py-2.5 text-xs font-black ${ACCENT} opacity-70 cursor-not-allowed`}>
              {t('acc_dash_new')}
            </button>
          </div>
        </div>

        {/* Zakat */}
        <div className={cardClass}>
          <div className="px-4 pt-4 pb-2 flex items-center gap-2 border-b border-slate-100">
            <Sparkles className="text-blue-600" size={20} />
            <h3 className={titleClass}>{t('acc_dash_zakat')}</h3>
          </div>
          <div className="flex-1 p-4 flex flex-col">
            <p className="text-xs text-slate-500 flex-1">{t('acc_dash_zakat_hint')}</p>
            <button type="button" onClick={() => onNavigate('review')} className={`rounded-xl px-4 py-2.5 text-xs font-black ${ACCENT}`}>
              {t('acc_dash_new')}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {t('accounting_refresh')}
        </button>
        <span className="text-[11px] text-slate-400">{t('acc_dash_footer_note')}</span>
      </div>
    </div>
  );
};
