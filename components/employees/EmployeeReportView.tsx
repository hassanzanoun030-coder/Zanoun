
import React, { useState } from 'react';
import { Employee, Section } from '../../types';
import { useTranslation } from 'react-i18next';
import { 
  User, 
  Calendar, 
  Briefcase, 
  Clock, 
  DollarSign, 
  FileText, 
  History, 
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
  ArrowLeft,
  ArrowRight,
  StretchHorizontal,
  Image as ImageIcon
} from 'lucide-react';
import { useApp, useAppData } from '../../AppContext';

interface EmployeeDetailsTableProps {
  isAr: boolean;
  headers: string[];
  rows: Array<{ id: string; cells: Array<string | number> }>;
}

const EmployeeDetailsTable: React.FC<EmployeeDetailsTableProps> = ({ isAr, headers, rows }) => (
  <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
    <table className="w-full min-w-[420px] border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
      <thead className="bg-[#5f1f30] text-white">
        <tr className="h-8">
          {headers.map(header => (
            <th key={header} className="h-8 whitespace-nowrap px-3 py-0 text-start text-[10px] font-bold">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.id} className="h-[30px] border-b border-gray-100 even:bg-[#fcfaf8] hover:bg-blue-50/70">
            {row.cells.map((cell, index) => (
              <td key={`${row.id}-${index}`} title={String(cell)} className="h-[30px] whitespace-nowrap px-3 py-0 text-[11px] leading-4 text-gray-700">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

interface EmployeeReportViewProps {
  employee: Employee;
  onBack: () => void;
  isAr: boolean;
}

const EmployeeReportView: React.FC<EmployeeReportViewProps> = ({ employee, onBack, isAr }) => {
  const { t } = useTranslation();
  const { settings } = useApp();
  const { sections } = useAppData();
  const [detailViewMode, setDetailViewMode] = useState<'cards' | 'table'>('cards');
  const section = sections.find(s => s.id === employee.sectionId);
  const infoTableHeaders = isAr ? ['البيان', 'التفاصيل'] : ['Field', 'Details'];
  const contractRows = [
    { id: 'contractProfession', cells: [t('contractProfession'), employee.contractProfession || '---'] },
    { id: 'workSystem', cells: [t('workSystem'), employee.workSystem || '---'] },
    { id: 'contractRenewal', cells: [t('contractRenewal'), employee.contractRenewal ? `${employee.contractRenewal} ${t('years')}` : '---'] },
    { id: 'noticePeriod', cells: [t('noticePeriod'), employee.noticePeriod ? `${employee.noticePeriod} ${t('months')}` : '---'] },
    { id: 'annualLeaveDays', cells: [t('annualLeaveDays'), employee.annualLeaveDays ?? '---'] }
  ];
  const financialRows = [
    { id: 'monthlySalary', cells: [t('monthlySalary'), `${employee.salary} ${settings.currency}`] },
    { id: 'monthlyExpenses', cells: [t('monthlyExpenses'), `${employee.monthlyExpenses || 0} ${settings.currency}`] },
    { id: 'iqamaCost', cells: [t('iqamaCost'), `${employee.iqamaCost || 0} ${settings.currency}`] },
    { id: 'dailyCost', cells: [t('dailyCost'), `${employee.dailyRate.toFixed(2)} ${settings.currency}`] }
  ];
  const allowanceRows = (employee.allowances || []).map((allowance, index) => ({
    id: `${allowance.type}-${index}`,
    cells: [allowance.type, `${allowance.amount} ${settings.currency}`]
  }));
  const salaryHistoryRows = (employee.salaryHistory || []).map((adjustment, index) => ({
    id: `${adjustment.date}-${index}`,
    cells: [
      adjustment.date,
      `${adjustment.oldSalary} ${settings.currency}`,
      `${adjustment.newSalary} ${settings.currency}`,
      adjustment.reason
    ]
  }));
  const workPeriodRows = (employee.workPeriods || []).map((period, index) => ({
    id: `${period.startDate}-${index}`,
    cells: [period.startDate, period.stopDate || '---']
  }));
  const listViewHeaders = isAr ? ['التاريخ', 'الراتب السابق', 'الراتب الجديد', 'سبب التعديل'] : ['Date', 'Previous salary', 'New salary', 'Reason'];
  const workPeriodHeaders = isAr ? ['تاريخ البداية', 'تاريخ التوقف'] : ['Start date', 'Stop date'];

  const InfoRow = ({ label, value, icon: Icon }: { label: string; value: string | number | undefined; icon: any }) => (
    <div className="flex items-center justify-between p-4 bg-white/50 rounded-2xl border border-white/20 hover:bg-white/80 transition-all group">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-blue-50 text-blue-600 rounded-xl group-hover:scale-110 transition-transform">
          <Icon size={18} />
        </div>
        <span className="text-sm font-bold text-gray-500 uppercase tracking-wider">{label}</span>
      </div>
      <span className="text-sm font-black text-gray-700">{value || '---'}</span>
    </div>
  );

  return (
    <div className="space-y-8 print:space-y-4 print:p-0">
      {/* Header Actions - Hidden in Print */}
      <div className="flex items-center justify-between print:hidden">
        <button 
          onClick={onBack}
          className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl neu-flat text-gray-600 hover:text-blue-600 transition-all font-bold text-sm"
        >
          {isAr ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
          {t('back')}
        </button>
        <div role="group" aria-label={isAr ? 'طريقة عرض بيانات الموظف' : 'Employee detail view'} className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            aria-pressed={detailViewMode === 'table'}
            onClick={() => setDetailViewMode('table')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${detailViewMode === 'table' ? 'bg-[var(--zanoun-primary)] text-white' : 'text-gray-500 hover:bg-gray-100'}`}
          >
            <StretchHorizontal size={14} />
            {isAr ? 'جدول' : 'Table'}
          </button>
          <button
            type="button"
            aria-pressed={detailViewMode === 'cards'}
            onClick={() => setDetailViewMode('cards')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${detailViewMode === 'cards' ? 'bg-[var(--zanoun-primary)] text-white' : 'text-gray-500 hover:bg-gray-100'}`}
          >
            <ImageIcon size={14} />
            {isAr ? 'بطاقات' : 'Cards'}
          </button>
        </div>
      </div>

      {/* Main Report Card */}
      <div className="bg-white/80 backdrop-blur-xl rounded-[2.5rem] p-8 border border-white/40 shadow-2xl shadow-gray-200/50 print:shadow-none print:border-none print:p-0">
        
        {/* Profile Header */}
        <div className="flex flex-col md:flex-row gap-8 items-start mb-12 border-b border-gray-100 pb-12">
          <div className="relative group">
            <div className="w-32 h-32 rounded-[2rem] overflow-hidden neu-flat p-1 bg-white">
              {employee.photo ? (
                <img 
                  src={employee.photo} 
                  alt={employee.name} 
                  className="w-full h-full object-cover rounded-[1.8rem]"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full bg-gray-50 flex items-center justify-center text-gray-300">
                  <User size={48} />
                </div>
              )}
            </div>
            <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-lg">
              <ShieldCheck size={20} />
            </div>
          </div>

          <div className="flex-1 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-black text-gray-800 tracking-tight">{employee.name}</h2>
                <div className="flex items-center gap-2 mt-2">
                  <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-lg text-xs font-black uppercase tracking-widest">
                    {employee.position}
                  </span>
                  <span className="px-3 py-1 bg-gray-50 text-gray-500 rounded-lg text-xs font-black uppercase tracking-widest">
                    {section?.name || t('unassigned')}
                  </span>
                </div>
              </div>
              <div className="flex gap-3">
                {employee.phone && (
                  <div className="p-3 bg-white rounded-2xl neu-flat text-gray-500">
                    <Phone size={18} />
                  </div>
                )}
                {employee.email && (
                  <div className="p-3 bg-white rounded-2xl neu-flat text-gray-500">
                    <Mail size={18} />
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <div className="flex items-center gap-3 text-gray-500">
                <MapPin size={16} className="text-blue-400" />
                <span className="text-sm font-bold">{employee.nationality || '---'}</span>
              </div>
              <div className="flex items-center gap-3 text-gray-500">
                <FileText size={16} className="text-blue-400" />
                <span className="text-sm font-bold">{employee.idNumber || '---'}</span>
              </div>
              <div className="flex items-center gap-3 text-gray-500">
                <Calendar size={16} className="text-blue-400" />
                <span className="text-sm font-bold">{employee.contractStartDate || '---'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          
          {/* Left Column: Contract & Work Info */}
          <div className="space-y-8">
            <section>
              <h3 className="text-lg font-black text-gray-800 mb-6 flex items-center gap-3">
                <div className="w-2 h-8 bg-blue-600 rounded-full" />
                {t('contractAndDepartmentDetails')}
              </h3>
              {detailViewMode === 'table' ? (
                <EmployeeDetailsTable isAr={isAr} headers={infoTableHeaders} rows={contractRows} />
              ) : (
                <div className="space-y-3">
                  <InfoRow label={t('contractProfession')} value={employee.contractProfession} icon={Briefcase} />
                  <InfoRow label={t('workSystem')} value={employee.workSystem} icon={Clock} />
                  <InfoRow label={t('contractRenewal')} value={employee.contractRenewal ? `${employee.contractRenewal} ${t('years')}` : '---'} icon={History} />
                  <InfoRow label={t('noticePeriod')} value={employee.noticePeriod ? `${employee.noticePeriod} ${t('months')}` : '---'} icon={Clock} />
                  <InfoRow label={t('annualLeaveDays')} value={employee.annualLeaveDays} icon={Calendar} />
                </div>
              )}
            </section>

            <section>
              <h3 className="text-lg font-black text-gray-800 mb-6 flex items-center gap-3">
                <div className="w-2 h-8 bg-emerald-500 rounded-full" />
                {t('financialInformation')}
              </h3>
              {detailViewMode === 'table' ? (
                <EmployeeDetailsTable isAr={isAr} headers={infoTableHeaders} rows={financialRows} />
              ) : (
                <div className="space-y-3">
                  <InfoRow label={t('monthlySalary')} value={`${employee.salary} ${settings.currency}`} icon={DollarSign} />
                  <InfoRow label={t('monthlyExpenses')} value={`${employee.monthlyExpenses || 0} ${settings.currency}`} icon={DollarSign} />
                  <InfoRow label={t('iqamaCost')} value={`${employee.iqamaCost || 0} ${settings.currency}`} icon={FileText} />
                  <InfoRow label={t('dailyCost')} value={`${employee.dailyRate.toFixed(2)} ${settings.currency}`} icon={Clock} />
                </div>
              )}
            </section>
          </div>

          {/* Right Column: History & Allowances */}
          <div className="space-y-8">
            <section>
              <h3 className="text-lg font-black text-gray-800 mb-6 flex items-center gap-3">
                <div className="w-2 h-8 bg-purple-500 rounded-full" />
                {t('allowances')}
              </h3>
              <div className="bg-gray-50/50 rounded-3xl p-6 border border-gray-100">
                {employee.allowances && employee.allowances.length > 0 ? detailViewMode === 'table' ? (
                  <EmployeeDetailsTable
                    isAr={isAr}
                    headers={isAr ? ['نوع البدل', 'القيمة'] : ['Allowance', 'Amount']}
                    rows={allowanceRows}
                  />
                ) : (
                  <div className="space-y-4">
                    {employee.allowances.map((allowance, idx) => (
                      <div key={`${allowance.type}-${idx}`} className="flex items-center justify-between p-3 bg-white rounded-2xl border border-gray-100 shadow-sm">
                        <span className="text-sm font-bold text-gray-600">{allowance.type}</span>
                        <span className="text-sm font-black text-blue-600">{allowance.amount} {settings.currency}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400 font-bold italic">
                    {t('noRecord')}
                  </div>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-lg font-black text-gray-800 mb-6 flex items-center gap-3">
                <div className="w-2 h-8 bg-orange-500 rounded-full" />
                {t('salaryHistory')}
              </h3>
              <div className="bg-gray-50/50 rounded-3xl p-6 border border-gray-100">
                {employee.salaryHistory && employee.salaryHistory.length > 0 ? detailViewMode === 'table' ? (
                  <EmployeeDetailsTable isAr={isAr} headers={listViewHeaders} rows={salaryHistoryRows} />
                ) : (
                  <div className="space-y-6">
                    {employee.salaryHistory.map((adj, idx) => (
                      <div key={`${adj.date}-${idx}`} className="relative pl-6 border-l-2 border-orange-100 pb-6 last:pb-0">
                        <div className="absolute -left-[9px] top-0 w-4 h-4 bg-orange-500 rounded-full border-4 border-white shadow-sm" />
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-gray-400 uppercase tracking-widest">{adj.date}</span>
                            <span className="text-sm font-black text-orange-600">
                              {adj.oldSalary} → {adj.newSalary}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-gray-600 bg-white p-3 rounded-xl border border-gray-100">
                            {adj.reason}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400 font-bold italic">
                    {t('noRecord')}
                  </div>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-lg font-black text-gray-800 mb-6 flex items-center gap-3">
                <div className="w-2 h-8 bg-gray-400 rounded-full" />
                {t('workPeriods')}
              </h3>
              <div className="bg-gray-50/50 rounded-3xl p-6 border border-gray-100">
                {employee.workPeriods && employee.workPeriods.length > 0 ? detailViewMode === 'table' ? (
                  <EmployeeDetailsTable isAr={isAr} headers={workPeriodHeaders} rows={workPeriodRows} />
                ) : (
                  <div className="space-y-4">
                    {employee.workPeriods.map((period, idx) => (
                      <div key={`${period.startDate}-${idx}`} className="flex items-center justify-between p-3 bg-white rounded-2xl border border-gray-100 shadow-sm">
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('startDate')}</span>
                          <span className="text-sm font-bold text-gray-700">{period.startDate}</span>
                        </div>
                        {period.stopDate && (
                          <div className="flex flex-col items-end">
                            <span className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('stopDate')}</span>
                            <span className="text-sm font-bold text-red-500">{period.stopDate}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-400 font-bold italic">
                    {t('noWorkPeriods')}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Footer Info */}
        <div className="mt-12 pt-12 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="p-6 bg-blue-50/50 rounded-[2rem] border border-blue-100">
            <h4 className="text-sm font-black text-blue-600 uppercase tracking-widest mb-4">{t('notes')}</h4>
            <p className="text-sm font-bold text-gray-600 leading-relaxed">
              {isAr 
                ? 'تم استخراج هذا التقرير آلياً من نظام إدارة الموارد البشرية. جميع البيانات المذكورة أعلاه هي البيانات المسجلة حالياً في قاعدة البيانات.'
                : 'This report was automatically generated from the HR management system. All data mentioned above is currently recorded in the database.'}
            </p>
          </div>
          <div className="flex items-end justify-end gap-12 px-8">
            <div className="text-center">
              <div className="w-32 h-px bg-gray-200 mb-4" />
              <span className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('hrManager')}</span>
            </div>
            <div className="text-center">
              <div className="w-32 h-px bg-gray-200 mb-4" />
              <span className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('financialManager')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeReportView;
