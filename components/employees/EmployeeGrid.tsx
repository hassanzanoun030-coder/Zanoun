import React from 'react';
import { motion } from 'framer-motion';
import { UserCheck, Briefcase, Edit3, Trash2, FileText, TrendingUp } from 'lucide-react';
import { Employee, AttendanceRecord } from '../../types';
import { calculateEmployeeBasicSalaryDue } from '../../src/utils/salaryUtils';
import { useTranslation } from 'react-i18next';
import { getStatusColorClass } from '../../utils/statusColors';

interface EmployeeGridProps {
  isAr: boolean;
  employees: Employee[];
  attendance: AttendanceRecord[];
  currency: string;
  onEdit: (emp: Employee) => void;
  onDelete: (id: string) => void;
  onReport: (emp: Employee) => void;
  onAdjustSalary: (emp: Employee) => void;
  viewMode: 'standard' | 'compact' | 'list' | 'icon';
}

const EmployeeGrid: React.FC<EmployeeGridProps> = ({ isAr, employees, attendance, currency, onEdit, onDelete, onReport, onAdjustSalary, viewMode }) => {
  const { t } = useTranslation();
  const getGridClass = () => {
    switch (viewMode) {
      case 'compact': return 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';
      case 'list': return 'flex flex-col gap-4';
      case 'icon': return 'grid grid-cols-3 md:grid-cols-5 lg:grid-cols-8 gap-4';
      default: return 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8';
    }
  };

  return (
    <div className={getGridClass()}>
      {employees.map(emp => (
        <motion.div 
          key={emp.id} 
          whileHover={{ y: -5 }} 
          style={{ height: viewMode === 'list' ? 'var(--list-item-height)' : undefined }}
          className={`neu-flat relative group border border-white/30 ${
            viewMode === 'compact' ? 'p-4 space-y-3 rounded-[30px]' : 
            viewMode === 'list' ? 'p-4 flex items-center justify-between gap-6 space-y-0 rounded-[25px]' : 
            viewMode === 'icon' ? 'p-2 rounded-2xl' :
            'p-8 space-y-6 rounded-[40px]'
          }`}
        >
          {viewMode === 'icon' ? (
            <div className="flex flex-col items-center gap-2">
              <div className="w-full aspect-[4/5] max-h-48 neu-button rounded-[24px] flex items-center justify-center text-blue-500 shadow-[10px_10px_24px_rgba(148,163,184,0.22),-8px_-8px_20px_rgba(255,255,255,0.9)] overflow-hidden relative group/icon border border-white/70">
                {emp.photo ? (
                  <img loading="lazy" decoding="async" src={emp.photo} alt={emp.name} className="w-full h-full object-cover object-center" referrerPolicy="no-referrer" />
                ) : (
                  <UserCheck size={24} />
                )}
                <div className="absolute inset-0 bg-blue-600/90 opacity-0 group-hover/icon:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <button onClick={() => onEdit(emp)} className="p-1.5 bg-white rounded-lg text-blue-600"><Edit3 size={12} /></button>
                  <button onClick={() => onAdjustSalary(emp)} className="p-1.5 bg-white rounded-lg text-blue-600"><TrendingUp size={12} /></button>
                  <button onClick={() => onReport(emp)} className="p-1.5 bg-white rounded-lg text-blue-600"><FileText size={12} /></button>
                </div>
              </div>
              <span className="text-[8px] font-black text-gray-700 truncate w-full text-center">{emp.name}</span>
            </div>
          ) : (
            <>
              <div className={`flex justify-between items-start ${viewMode === 'list' ? 'flex-none' : ''}`}>
                <div className={`${viewMode === 'compact' ? 'w-20 h-20 rounded-[24px]' : viewMode === 'list' ? 'w-28 h-28 rounded-[30px]' : 'w-24 h-24 rounded-[28px]'} neu-button flex items-center justify-center text-blue-500 shadow-[12px_12px_24px_rgba(148,163,184,0.25),-8px_-8px_20px_rgba(255,255,255,0.9)] overflow-hidden relative border border-white/70`}>
                  {emp.photo ? (
                    <img loading="lazy" decoding="async" src={emp.photo} alt={emp.name} className="w-full h-full object-cover object-center" referrerPolicy="no-referrer" />
                  ) : (
                    <UserCheck size={viewMode === 'compact' ? 24 : 32} />
                  )}
                </div>
                {(() => {
                  const lastPeriod = emp.workPeriods && emp.workPeriods.length > 0 ? emp.workPeriods[emp.workPeriods.length - 1] : null;
                  let status = null;
                  
                  // Check if new (no contract start date)
                  if (!emp.contractStartDate) {
                    status = { label: t('new'), color: getStatusColorClass('new') };
                  } else if (lastPeriod && lastPeriod.startDate && !lastPeriod.stopDate) {
                    status = { label: t('status_present'), color: getStatusColorClass('present') };
                  } else if (lastPeriod && lastPeriod.stopDate) {
                    if (lastPeriod.stopReason === 'leave') status = { label: t('status_leave'), color: getStatusColorClass('leave') };
                    else if (lastPeriod.stopReason === 'final') status = { label: t('status_not_present'), color: getStatusColorClass('absent') };
                  }
                  
                  if (!status) return null;
                  return (
                    <div className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest ${status.color} shadow-sm border`}>
                      {status.label}
                    </div>
                  );
                })()}
                {viewMode !== 'list' && (
                  <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => onEdit(emp)} className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform" title={t('edit')}><Edit3 size={16} /></button>
                    <button onClick={() => onAdjustSalary(emp)} className="p-2 neu-button rounded-lg text-emerald-600 hover:scale-110 transition-transform" title={t('salaryAdjustment')}><TrendingUp size={16} /></button>
                    <button onClick={() => onReport(emp)} className="p-2 neu-button rounded-lg text-blue-600 hover:scale-110 transition-transform" title={t('employeeReport')}><FileText size={16} /></button>
                    <button onClick={() => onDelete(emp.id)} className="p-2 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform" title={t('delete')}><Trash2 size={16} /></button>
                  </div>
                )}
              </div>

              <div className={viewMode === 'list' ? 'flex-1' : ''}>
                <h3 className={`${viewMode === 'compact' ? 'text-sm' : 'text-2xl'} font-black text-gray-700 truncate`}>{emp.name}</h3>
                <div className="flex items-center gap-2 mt-1 text-gray-400">
                  <Briefcase size={14} />
                  <span className="text-[10px] font-bold uppercase tracking-wider truncate">{emp.position}</span>
                </div>
              </div>

              <div className={`${
                viewMode === 'compact' ? 'grid grid-cols-2 gap-2 pt-2' : 
                viewMode === 'list' ? 'flex items-center gap-4 pt-0 border-t-0' : 
                'grid grid-cols-2 gap-4 pt-4 border-t border-gray-100'
              }`}>
                <div className={`neu-inset rounded-xl ${viewMode === 'list' ? 'px-3 py-1.5 min-w-[100px]' : 'p-3'}`}>
                  <p className="text-[8px] font-black text-gray-400 uppercase tracking-tighter">{t('salary')}</p>
                  <p className={`${viewMode === 'compact' ? 'text-[10px]' : 'text-sm'} font-black text-emerald-600 tabular-nums`}>{calculateEmployeeBasicSalaryDue(emp, attendance).toLocaleString()} {currency}</p>
                </div>
                {viewMode !== 'compact' && (
                  <div className={`neu-inset rounded-xl ${viewMode === 'list' ? 'px-3 py-1.5 min-w-[100px]' : 'p-3'}`}>
                    <p className="text-[8px] font-black text-gray-400 uppercase tracking-tighter">{t('monthlyExpenses')}</p>
                    <p className="text-sm font-black text-orange-600 tabular-nums">{emp.monthlyExpenses || 0} {currency}</p>
                  </div>
                )}
                {viewMode !== 'compact' && (
                  <div className={`neu-inset rounded-xl ${viewMode === 'list' ? 'px-3 py-1.5 min-w-[100px]' : 'p-3'}`}>
                    <p className="text-[8px] font-black text-gray-400 uppercase tracking-tighter">{t('dailyCost')}</p>
                    <p className="text-sm font-black text-purple-600 tabular-nums">{emp.dailyRate.toFixed(2)} {currency}</p>
                  </div>
                )}
              </div>

              {viewMode === 'list' && (
                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => onEdit(emp)} className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform" title={t('edit')}><Edit3 size={16} /></button>
                  <button onClick={() => onAdjustSalary(emp)} className="p-2 neu-button rounded-lg text-emerald-600 hover:scale-110 transition-transform" title={t('salaryAdjustment')}><TrendingUp size={16} /></button>
                  <button onClick={() => onReport(emp)} className="p-2 neu-button rounded-lg text-blue-600 hover:scale-110 transition-transform" title={t('employeeReport')}><FileText size={16} /></button>
                  <button onClick={() => onDelete(emp.id)} className="p-2 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform" title={t('delete')}><Trash2 size={16} /></button>
                </div>
              )}
            </>
          )}
        </motion.div>
      ))}
    </div>
  );
};

export default EmployeeGrid;
