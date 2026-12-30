import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { X, Calendar, Clock, User, Briefcase, CheckCircle2, XCircle, AlertCircle, HelpCircle, MinusCircle } from 'lucide-react';
import { Employee, AttendanceRecord } from '../../types';

interface EmployeeDetailedAttendanceModalProps {
  onClose: () => void;
  employee: Employee | null;
  month: string; // YYYY-MM
  attendance: AttendanceRecord[];
  isAr: boolean;
}

const EmployeeDetailedAttendanceModal: React.FC<EmployeeDetailedAttendanceModalProps> = ({
  onClose,
  employee,
  month,
  attendance,
  isAr
}) => {
  const { t } = useTranslation();
  if (!employee) return null;

  const [year, monthNum] = month.split('-').map(Number);
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const getStatusIcon = (record: AttendanceRecord) => {
    if (record.isHoliday) return <Calendar size={14} className="text-blue-500" />;
    switch (record.status) {
      case 'present': return <CheckCircle2 size={14} className="text-emerald-500" />;
      case 'absent': return <XCircle size={14} className="text-red-500" />;
      case 'late': return <AlertCircle size={14} className="text-orange-500" />;
      case 'excused': return <HelpCircle size={14} className="text-blue-500" />;
      default: return null;
    }
  };

  const getStatusLabel = (record: AttendanceRecord) => {
    if (record.isHoliday) return isAr ? 'عطلة' : 'Holiday';
    return t(`status_${record.status}`);
  };

  const employeeAttendance = useMemo(() => {
    return attendance.filter((rec) => rec.employeeId === employee.id);
  }, [attendance, employee.id]);

  const summary = useMemo(() => {
    return employeeAttendance.reduce((acc, rec) => {
      if (!rec.isHoliday) {
        acc[rec.status]++;
      } else {
        acc.holidays++;
      }
      acc.overtime += rec.overtimeHours || 0;
      acc.deductions += rec.deductionHours || 0;
      return acc;
    }, { present: 0, absent: 0, late: 0, excused: 0, overtime: 0, deductions: 0, holidays: 0 });
  }, [employeeAttendance]);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, y: 0 }} 
      className="neu-flat p-8 rounded-[40px] bg-white/50"
    >
      <div className="flex items-center justify-between mb-10">
        <div className="flex items-center gap-6">
          <div className="w-20 h-20 neu-inset rounded-3xl flex items-center justify-center text-blue-600 shadow-lg bg-blue-50 border-4 border-white">
            <User size={40} />
          </div>
          <div>
            <h2 className="text-3xl font-black text-gray-800 tracking-tight">{employee.name}</h2>
            <div className="flex items-center gap-4 mt-2">
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-gray-100 text-gray-500">
                <Briefcase size={14} />
                <span className="text-[10px] font-black uppercase tracking-widest">{employee.position}</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-600">
                <Calendar size={14} />
                <span className="text-[10px] font-black uppercase tracking-widest">{month}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={onClose}
            className="p-4 neu-button rounded-2xl text-gray-400 hover:text-red-500 transition-all active:scale-90"
          >
            <X size={24} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-6 mb-12">
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-blue-400">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Calendar size={12} className="text-blue-400" /> {isAr ? 'عطلات' : 'Holidays'}</p>
          <p className="text-2xl font-black text-blue-500 tabular-nums">{summary.holidays}</p>
        </div>
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-emerald-500">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><CheckCircle2 size={12} className="text-emerald-500" /> {t('pres')}</p>
          <p className="text-2xl font-black text-emerald-600 tabular-nums">{summary.present}</p>
        </div>
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-red-500">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><XCircle size={12} className="text-red-500" /> {t('abs')}</p>
          <p className="text-2xl font-black text-red-600 tabular-nums">{summary.absent}</p>
        </div>
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-orange-500">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><AlertCircle size={12} className="text-orange-500" /> {t('late')}</p>
          <p className="text-2xl font-black text-orange-600 tabular-nums">{summary.late}</p>
        </div>
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-blue-500">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><HelpCircle size={12} className="text-blue-500" /> {t('exc')}</p>
          <p className="text-2xl font-black text-blue-600 tabular-nums">{summary.excused}</p>
        </div>
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-blue-600">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><Clock size={12} className="text-blue-600" /> {t('ot')}</p>
          <p className="text-2xl font-black text-blue-700 tabular-nums">{summary.overtime} <span className="text-xs">{t('hours')}</span></p>
        </div>
        <div className="neu-flat p-6 rounded-[30px] border-b-4 border-red-600">
          <p className="text-[10px] font-black text-gray-400 uppercase mb-2 flex items-center gap-2"><MinusCircle size={12} className="text-red-600" /> {t('deductions')}</p>
          <p className="text-2xl font-black text-red-700 tabular-nums">{summary.deductions} <span className="text-xs">{t('hours')}</span></p>
        </div>
      </div>

      <div className="neu-inset rounded-[40px] overflow-hidden bg-white/50 shadow-inner mb-12">
        <table className="w-full text-right" dir={isAr ? 'rtl' : 'ltr'}>
          <thead className="bg-gray-100 sticky top-0 z-10">
            <tr>
              <th className="p-5 text-[10px] font-black text-gray-500 uppercase tracking-widest">{t('day')}</th>
              <th className="p-5 text-[10px] font-black text-gray-500 uppercase tracking-widest text-center">{t('status')}</th>
              <th className="p-5 text-[10px] font-black text-gray-500 uppercase tracking-widest text-center">{t('hours')}</th>
              <th className="p-5 text-[10px] font-black text-blue-600 uppercase tracking-widest text-center bg-blue-50/30">{t('ot')}</th>
              <th className="p-5 text-[10px] font-black text-gray-500 uppercase tracking-widest text-center">{t('otStart')}</th>
              <th className="p-5 text-[10px] font-black text-gray-500 uppercase tracking-widest text-center">{t('otEnd')}</th>
              <th className="p-5 text-[10px] font-black text-red-500 uppercase tracking-widest text-center bg-red-50/30">{t('deduction')}</th>
              <th className="p-5 text-[10px] font-black text-gray-500 uppercase tracking-widest text-center">{t('reason')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {days.map(day => {
              const dateStr = `${month}-${String(day).padStart(2, '0')}`;
              const record = attendance.find(a => a.date === dateStr && a.employeeId === employee.id);
              
              return (
                <tr key={day} className={`hover:bg-blue-50/20 transition-colors group ${record?.isHoliday ? 'bg-blue-50/30' : ''}`}>
                  <td className="p-5">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-gray-100 flex items-center justify-center text-xs font-black text-gray-500 group-hover:bg-blue-500 group-hover:text-white transition-colors">{day}</span>
                      <span className="text-xs font-bold text-gray-600">{new Date(year, monthNum - 1, day).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { weekday: 'long' })}</span>
                    </div>
                  </td>
                  <td className="p-5 text-center">
                    {record ? (
                      <div className="flex items-center justify-center gap-2">
                        {getStatusIcon(record)}
                        <span className="text-[11px] font-black uppercase tracking-tight">{getStatusLabel(record)}</span>
                      </div>
                    ) : (
                      <span className="text-gray-300 text-[10px] font-bold italic">{t('noRecord')}</span>
                    )}
                  </td>
                  <td className="p-5 text-center font-black text-gray-600 tabular-nums text-sm">
                    {record?.hours || '-'}
                  </td>
                  <td className="p-5 text-center font-black text-blue-600 tabular-nums text-sm bg-blue-50/20">
                    {record?.overtimeHours ? `${record.overtimeHours}` : '-'}
                  </td>
                  <td className="p-5 text-center text-[11px] font-bold text-gray-500 tabular-nums">
                    {record?.overtimeStartTime || '-'}
                  </td>
                  <td className="p-5 text-center text-[11px] font-bold text-gray-500 tabular-nums">
                    {record?.overtimeEndTime || '-'}
                  </td>
                  <td className="p-5 text-center font-black text-red-500 tabular-nums text-sm bg-red-50/20">
                    {record?.deductionHours ? `${record.deductionHours}` : '-'}
                  </td>
                  <td className="p-5 text-center text-[11px] font-bold text-gray-500 max-w-[150px] truncate">
                    {record?.deductionReason || '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end gap-4">
        <button 
          onClick={onClose}
          className="px-10 py-4 neu-button rounded-2xl text-gray-500 font-black active:scale-95 transition-all text-xs"
        >
          {t('close')}
        </button>
      </div>
    </motion.div>
  );
};

export default EmployeeDetailedAttendanceModal;
