import React, { useMemo, useState, useCallback, Dispatch, SetStateAction, useRef, useEffect } from 'react';
import { Timer, Plus, MinusCircle, MessageSquare, Users, CheckCircle2, XCircle, Save } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Employee, AttendanceRecord } from '@/types';
import { useApp, useAppData } from '@/AppContext';
import { soundService } from '@services/soundService';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import DisplayFilterSelect from './common/DisplayFilterSelect';
import { getStatusColorClass } from '../utils/statusColors';

interface AttendanceTableProps {
  employees: Employee[];
  dailyAttendance: Record<string, { 
    status: AttendanceRecord['status'], 
    overtime: number, 
    hours?: number,
    overtimeStartTime?: string,
    overtimeEndTime?: string,
    deductionHours?: number,
    deductionReason?: string,
    assignedSectionId?: string,
    overtimeSectionId?: string,
    isHoliday?: boolean
  }>;
  setDailyAttendance: Dispatch<SetStateAction<Record<string, { 
    status: AttendanceRecord['status'], 
    overtime: number, 
    hours?: number,
    overtimeStartTime?: string,
    overtimeEndTime?: string,
    deductionHours?: number,
    deductionReason?: string,
    assignedSectionId?: string,
    overtimeSectionId?: string,
    isHoliday?: boolean
  }>>>;
  isAr: boolean;
  isHoliday?: boolean;
  onSaveAttendance: () => void;
  hasUnsavedChanges: boolean;
}

const timeOptions = Array.from({ length: 96 }, (_, index) => {
  const hours = String(Math.floor(index / 4)).padStart(2, '0');
  const minutes = String((index % 4) * 15).padStart(2, '0');
  return `${hours}:${minutes}`;
});

const TimeSelect: React.FC<{
  value?: string;
  onChange: (value: string) => void;
  placeholder: string;
}> = ({ value = '', onChange, placeholder }) => (
  <select
    value={value}
    onChange={event => onChange(event.target.value)}
    onClick={event => event.stopPropagation()}
    onMouseDown={event => event.stopPropagation()}
    className="h-6 w-[68px] rounded-md border border-orange-100 bg-white/85 px-0.5 text-center text-[8px] font-black text-orange-700 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
    aria-label={placeholder}
  >
    <option value="">{placeholder}</option>
    {value && !timeOptions.includes(value) && <option value={value}>{value}</option>}
    {timeOptions.map(time => <option key={time} value={time}>{time}</option>)}
  </select>
);

const AttendanceRow = React.memo(({ 
  emp, 
  att, 
  isAr, 
  idx,
  t, 
  selected,
  onRowClick,
  onStatusChange, 
  onOvertimeChange, 
  onOvertimeToggle, 
  onOvertimeStartChange, 
  onOvertimeEndChange, 
  onHoursChange,
  onDeductionHoursChange,
  onDeductionReasonChange,
  onSectionChange,
  onOvertimeSectionChange,
  isHoliday
}: {
  emp: Employee;
  att: { 
    status: AttendanceRecord['status'], 
    overtime: number, 
    hours?: number,
    overtimeStartTime?: string,
    overtimeEndTime?: string,
    deductionHours?: number,
    deductionReason?: string,
    assignedSectionId?: string,
    overtimeSectionId?: string,
    isHoliday?: boolean
  };
  isAr: boolean;
  idx: number;
  t: any;
  selected: boolean;
  onRowClick: (event: React.MouseEvent<HTMLTableRowElement>) => void;
  onStatusChange: (id: string, s: AttendanceRecord['status']) => void;
  onOvertimeChange: (id: string, val: number) => void;
  onOvertimeToggle: (id: string) => void;
  onOvertimeStartChange: (id: string, val: string) => void;
  onOvertimeEndChange: (id: string, val: string) => void;
  onHoursChange: (id: string, val: number) => void;
  onDeductionHoursChange: (id: string, val: number) => void;
  onDeductionReasonChange: (id: string, val: string) => void;
  onSectionChange: (id: string, sectionId: string) => void;
  onOvertimeSectionChange: (id: string, sectionId: string) => void;
  isHoliday?: boolean;
}) => {
  const [showDeduction, setShowDeduction] = useState(att.deductionHours ? att.deductionHours > 0 : false);
  const { sections } = useAppData();
  const getSectionId = (value?: string) => sections.find(section =>
    [section.id, section.name, section.nameAr, section.nameEn].includes(value || '')
  )?.id;
  const assignedSectionId = getSectionId(att.assignedSectionId);
  const employeeSectionId = getSectionId(emp.sectionId);
  const selectedSectionId = assignedSectionId || employeeSectionId || '';

  return (
    <tr
      tabIndex={0}
      data-row={idx}
      onClick={onRowClick}
      className={`group h-[44px] transition-colors border-b border-gray-100/60 cursor-pointer ${selected ? 'bg-blue-50/80 border-blue-500/80 ring-1 ring-blue-300' : 'hover:bg-blue-50/70'} ${att.status === 'absent' ? 'bg-red-50/20' : att.status === 'late' ? 'bg-orange-50/20' : ''}`}
    >
      <td className="px-2 py-1 text-center text-[10px] font-black text-gray-500">{idx + 1}</td>
      <td className="px-2 py-1 align-middle">
        <div className="flex min-w-[220px] items-center gap-2">
          <div className="flex-1 min-w-0">
            <p className="font-black text-gray-700 text-[11px] truncate group-hover:text-blue-700">{emp.name}</p>
            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tighter truncate">{emp.position}</p>
          </div>
        </div>
      </td>
      <td className="px-2 py-1 align-middle">
        <div className="flex h-6 gap-0.5 justify-center items-center">
          {(['present', 'absent', 'late', 'excused'] as const).map(s => (
            <button 
              key={s}
              disabled={isHoliday}
              onClick={(event) => {
                event.stopPropagation();
                onStatusChange(emp.id, s);
              }}
              className={`h-6 min-w-[36px] px-1 rounded-md text-[7px] font-black transition-all ${
                att.status === s
                  ? `${getStatusColorClass(isHoliday && s === 'present' ? 'available' : s)} shadow-inner scale-95`
                  : (isHoliday ? 'opacity-20 cursor-not-allowed' : 'neu-button text-gray-400')
              }`}>
              {isHoliday && s === 'present' ? (isAr ? 'عطلة' : 'Holiday') : t(`status_${s}`)}
            </button>
          ))}
        </div>
      </td>
      <td className="px-2 py-1 text-center align-middle">
        <select
          value={selectedSectionId}
          onChange={(event) => onSectionChange(emp.id, event.target.value)}
          onClick={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          aria-label={`${t('department')}: ${emp.name}`}
          className="h-6 min-w-24 max-w-40 rounded-md border border-blue-100 bg-white/90 px-1.5 text-center text-[8px] font-bold text-blue-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        >
          <option value="">{isAr ? 'اختر القسم' : 'Select department'}</option>
          {sections.map(section => (
            <option key={section.id} value={section.id}>
              {isAr ? (section.nameAr || section.name) : (section.nameEn || section.name)}
            </option>
          ))}
        </select>
      </td>
      <td className="px-2 py-1 align-middle">
        <div className="flex h-6 items-center justify-center gap-1 min-w-[210px]">
          <div className={`h-6 w-12 rounded-md flex items-center justify-center gap-0.5 border ${att.overtimeStartTime ? 'bg-orange-500 text-white border-orange-600' : 'bg-white/70 border-orange-100'}`}>
            <Timer size={12} className={att.overtimeStartTime ? 'text-white' : 'text-orange-400'} />
            <input 
              type="number" 
              min="0"
              step="0.5"
              data-row={idx}
              data-col="overtime"
              className={`w-8 p-0 bg-transparent text-center font-black outline-none border-none tabular-nums text-[8px] ${att.overtimeStartTime ? 'text-white' : 'text-orange-600'}`}
              value={att.overtime ?? 0}
              onClick={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onChange={e => onOvertimeChange(emp.id, Number(e.target.value))}
            />
          </div>
          <TimeSelect value={att.overtimeStartTime} onChange={value => onOvertimeStartChange(emp.id, value)} placeholder={isAr ? 'بدء' : 'Start'} />
          <span className="text-[8px] text-gray-400">-</span>
          <TimeSelect value={att.overtimeEndTime} onChange={value => onOvertimeEndChange(emp.id, value)} placeholder={isAr ? 'انتهاء' : 'End'} />
          <button 
            onClick={(event) => {
              event.stopPropagation();
              onOvertimeToggle(emp.id);
            }}
            className={`h-6 w-6 rounded-md transition-all ${att.overtimeStartTime ? 'bg-orange-500 text-white shadow-inner' : 'neu-button text-orange-500 hover:text-orange-600'}`}
          >
            <Plus size={12} />
          </button>
          {(att.overtime > 0 || att.overtimeStartTime) && (
            <select
              value={att.overtimeSectionId || ''}
              onChange={(e) => onOvertimeSectionChange(emp.id, e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="h-6 bg-white/80 px-1 rounded-md text-[8px] font-bold text-orange-600 outline-none border border-orange-100 cursor-pointer w-28"
            >
              <option value="">{isAr ? 'نفس القسم' : 'Same Section'}</option>
              {sections.map(s => (
                <option key={s.id} value={s.id}>{isAr ? (s.nameAr || s.name) : (s.nameEn || s.name)}</option>
              ))}
            </select>
          )}
        </div>
      </td>
      <td className="px-2 py-1 align-middle">
        <div className="flex h-6 items-center justify-center gap-1 min-w-[140px]">
          {(att.status === 'late' || att.status === 'excused') && (
            <input 
              type="number" 
              min="0"
              step="0.5"
              data-row={idx}
              data-col="hours"
              className="h-6 w-11 bg-white/80 border border-orange-100 rounded-md text-center font-black text-orange-600 outline-none tabular-nums text-[9px]"
              value={att.hours || 0}
              onClick={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onChange={e => onHoursChange(emp.id, Number(e.target.value))}
              title={t('deduction')}
            />
          )}
          <button 
            onClick={(event) => {
              event.stopPropagation();
              setShowDeduction(!showDeduction);
            }}
            className={`h-6 w-6 rounded-md transition-all ${showDeduction ? 'bg-red-500 text-white shadow-inner' : 'neu-button text-red-500 hover:bg-red-50'}`}
            title={t('deduction')}
          >
            <MinusCircle size={12} />
          </button>
        </div>
        {showDeduction && (
          <div className="mt-1 flex items-center gap-2 w-full min-w-[170px]">
            <input 
              type="number" 
              min="0"
              step="0.5"
              data-row={idx}
              data-col="deductionHours"
              className="h-6 w-11 bg-white/80 border border-red-100 rounded-md text-center font-black text-red-600 outline-none tabular-nums text-[9px]"
              value={att.deductionHours || 0}
              onClick={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onChange={e => onDeductionHoursChange(emp.id, Number(e.target.value))}
            />
            <input 
              type="text"
              placeholder={t('reason') + '...'}
              data-row={idx}
              data-col="deductionReason"
              className="h-6 flex-1 bg-white/80 border border-red-100 rounded-md px-1.5 text-[8px] font-bold text-gray-600 outline-none"
              value={att.deductionReason || ''}
              onClick={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onChange={e => onDeductionReasonChange(emp.id, e.target.value)}
            />
          </div>
        )}
      </td>
    </tr>
  );
});

const AttendanceTable: React.FC<AttendanceTableProps> = ({
  employees,
  dailyAttendance,
  setDailyAttendance,
  isAr,
  isHoliday
  , onSaveAttendance, hasUnsavedChanges
}) => {
  const { t } = useTranslation();
  const { settings, startOvertime } = useApp();
  const tableContainerRef = useRef<HTMLDivElement>(null);
  
  // إعدادات الـ Virtualization
  const [startIndex, setStartIndex] = useState(0);
  const [activeNamesFilter, setActiveNamesFilter] = useState<'present' | 'absent' | 'late' | 'excused' | 'overtime' | null>(null);
  const { pendingOvertimeStartTime, pendingOvertimeEndTime, selectedOvertimeEmployeeIds, setSelectedOvertimeEmployeeIds, setIsWaitingForOvertimeSelection, isWaitingForOvertimeSelection } = useApp();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>(selectedOvertimeEmployeeIds || []);
  const visibleRows = 20; // عدد الصفوف المرئية في نفس الوقت
  const rowHeight = 40; // الارتفاع التقريبي لكل صف بالبكسل

  // Disable generic arrow navigation for this table (we handle row-level navigation below)
  useArrowNavigation(tableContainerRef, false);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const newIndex = Math.floor(target.scrollTop / rowHeight);
    // تحديث الحالة فقط عند حدوث تغيير ملموس لتقليل دورات الرندرة
    if (Math.abs(newIndex - startIndex) > 2) {
      setStartIndex(Math.max(0, newIndex - 4)); // إضافة 4 صفوف كمنطقة أمان (Buffer)
    }
  }, [startIndex, rowHeight]);

  const tableEmployees = employees;

  const virtualEmployees = useMemo(() => {
    return tableEmployees.slice(startIndex, startIndex + visibleRows + 8);
  }, [tableEmployees, startIndex]);

  const paddingTop = startIndex * rowHeight;
  const paddingBottom = Math.max(0, (tableEmployees.length - (startIndex + virtualEmployees.length)) * rowHeight);

  const calculateOvertime = useCallback((start?: string, end?: string): number => {
    if (!start || !end) return 0;
    const [startH, startM] = start.split(':').map(Number);
    const [endH, endM] = end.split(':').map(Number);
    if (isNaN(startH) || isNaN(startM) || isNaN(endH) || isNaN(endM)) return 0;

    let startMinutes = startH * 60 + startM;
    let endMinutes = endH * 60 + endM;

    if (endMinutes < startMinutes) {
      endMinutes += 24 * 60; // Handle overnight
    }

    const diff = endMinutes - startMinutes;
    return Number((diff / 60).toFixed(2));
  }, []);

  const handleStatusChange = useCallback((id: string, s: AttendanceRecord['status']) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], status: s }}));
  }, [setDailyAttendance]);

  const handleOvertimeChange = useCallback((id: string, val: number) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], overtime: val }}));
  }, [setDailyAttendance]);

  const handleOvertimeToggle = useCallback((id: string) => {
    const currentAtt = dailyAttendance[id] || { status: 'present', overtime: 0 };
    
    // If current time is outside registered/global shift, and global overtime is not active,
    // start the global overtime session using configured settings so Plus activates immediately.
    try {
      const now = new Date();
      if (settings.globalShiftStart && settings.globalShiftEnd && !settings.overtimeSession?.isActive) {
        const [sh, sm] = settings.globalShiftStart.split(':').map(Number);
        const [eh, em] = settings.globalShiftEnd.split(':').map(Number);
        const shiftStart = new Date(now);
        shiftStart.setHours(sh, sm, 0, 0);
        const shiftEnd = new Date(now);
        shiftEnd.setHours(eh, em, 0, 0);
        if (shiftEnd < shiftStart) shiftEnd.setDate(shiftEnd.getDate() + 1);
        // if now is before shiftStart or after shiftEnd -> outside shift
        if (now < shiftStart || now > shiftEnd) {
          // use configured overtime session times if present, otherwise start now
          const startTime = settings.overtimeSession?.startTime ? new Date(settings.overtimeSession.startTime).getTime() : now.getTime();
          const endTime = settings.overtimeSession?.endTime ? new Date(settings.overtimeSession.endTime).getTime() : null;
          // startOvertime is async but we don't need to await it here
          startOvertime?.(startTime, endTime);
        }
      }
    } catch (e) {
      // ignore parsing errors and continue
    }

    setDailyAttendance(prev => {
      const att = prev[id] || { status: 'present', overtime: 0 };
      if (att.overtimeStartTime) {
        return {...prev, [id]: { ...att, overtimeStartTime: '', overtime: 0 }};
      } else {
        let startTimeStr = '';
        if (settings.overtimeSession?.isActive && settings.overtimeSession?.startTime) {
          startTimeStr = new Date(settings.overtimeSession.startTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        } else {
          startTimeStr = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        }
        return {...prev, [id]: { ...att, overtimeStartTime: startTimeStr, overtime: calculateOvertime(startTimeStr, att.overtimeEndTime) }};
      }
    });
    soundService.playActive();
  }, [setDailyAttendance, dailyAttendance, settings.overtimeSession, calculateOvertime]);

  const handleOvertimeStartChange = useCallback((id: string, val: string) => {
    setDailyAttendance(prev => {
      const att = prev[id];
      return {
        ...prev, 
        [id]: { 
          ...att, 
          overtimeStartTime: val,
          overtime: calculateOvertime(val, att.overtimeEndTime)
        }
      };
    });
  }, [setDailyAttendance, calculateOvertime]);

  const handleOvertimeEndChange = useCallback((id: string, val: string) => {
    setDailyAttendance(prev => {
      const att = prev[id];
      return {
        ...prev, 
        [id]: { 
          ...att, 
          overtimeEndTime: val,
          overtime: calculateOvertime(att.overtimeStartTime, val)
        }
      };
    });
  }, [setDailyAttendance, calculateOvertime]);

  const handleHoursChange = useCallback((id: string, val: number) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], hours: val }}));
  }, [setDailyAttendance]);

  const handleDeductionHoursChange = useCallback((id: string, val: number) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], deductionHours: val }}));
  }, [setDailyAttendance]);

  const handleDeductionReasonChange = useCallback((id: string, val: string) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], deductionReason: val }}));
  }, [setDailyAttendance]);

  const handleSectionChange = useCallback((id: string, sectionId: string) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], assignedSectionId: sectionId }}));
  }, [setDailyAttendance]);

  const handleOvertimeSectionChange = useCallback((id: string, sectionId: string) => {
    setDailyAttendance(prev => ({...prev, [id]: { ...prev[id], overtimeSectionId: sectionId }}));
  }, [setDailyAttendance]);

  const stats = useMemo(() => {
    const total = employees.length;
    if (isHoliday) {
      return { total, presentCount: total, absentCount: 0, lateCount: 0, excusedCount: 0, overtimeCount: 0 };
    }
    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;
    let overtimeCount = 0;
    
    employees.forEach(emp => {
      const status = dailyAttendance[emp.id]?.status || 'present';
      const att = dailyAttendance[emp.id] || { status: 'present' as AttendanceRecord['status'], overtime: 0, overtimeStartTime: '', overtimeEndTime: '' };
      const isOvertime = !!att.overtimeStartTime || (att.overtime || 0) > 0;
      if (isOvertime) {
        overtimeCount++;
      }
      if (status === 'absent') {
        absentCount++;
      } else {
        // Count late/excused as present
        presentCount++;
        if (status === 'late') lateCount++;
        if (status === 'excused') excusedCount++;
      }
    });
    
    return { total, presentCount, absentCount, lateCount, excusedCount, overtimeCount };
  }, [employees, dailyAttendance, isHoliday]);

  const tableHoursSummary = useMemo(() => {
    return employees.reduce((summary, emp) => {
      const att = dailyAttendance[emp.id];
      summary.overtime += Number(att?.overtime || 0);
      summary.deductions += Number(att?.deductionHours || 0);
      return summary;
    }, { overtime: 0, deductions: 0 });
  }, [employees, dailyAttendance]);

  useEffect(() => {
    if (!tableContainerRef.current) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement as HTMLElement | null;
      if (activeElement && !tableContainerRef.current?.contains(activeElement)) return;
      if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;

      e.preventDefault();

      // If nothing selected, initialize selection to first or last depending on key
      let currentIndex = selectedEmployeeId ? tableEmployees.findIndex(emp => emp.id === selectedEmployeeId) : -1;
      if (currentIndex === -1) {
        currentIndex = e.key === 'ArrowDown' ? 0 : tableEmployees.length - 1;
      } else {
        currentIndex = e.key === 'ArrowDown' ? Math.min(tableEmployees.length - 1, currentIndex + 1) : Math.max(0, currentIndex - 1);
      }

      const nextEmployee = tableEmployees[currentIndex];
      if (nextEmployee) {
        setSelectedEmployeeId(nextEmployee.id);
        const row = tableContainerRef.current?.querySelector(`[data-row="${currentIndex}"]`);
        if (row instanceof HTMLElement) {
          row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          try { row.focus(); } catch (err) { /* ignore */ }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedEmployeeId, tableEmployees]);

  // Sync selectedEmployeeIds with context when entering from quickstart
  useEffect(() => {
    if (pendingOvertimeStartTime && selectedOvertimeEmployeeIds && selectedOvertimeEmployeeIds.length > 0) {
      setSelectedEmployeeIds(selectedOvertimeEmployeeIds);
    }
  }, [pendingOvertimeStartTime, selectedOvertimeEmployeeIds]);

  const filteredNames = useMemo(() => {
    if (!activeNamesFilter) return [];
    return employees
      .filter((emp) => {
        const status = (dailyAttendance[emp.id]?.status || 'present') as AttendanceRecord['status'];
        const att = dailyAttendance[emp.id] || { status: 'present' as AttendanceRecord['status'], overtime: 0, overtimeStartTime: '', overtimeEndTime: '' };
        const isOvertime = !!att.overtimeStartTime || (att.overtime || 0) > 0;

        if (activeNamesFilter === 'present') return status !== 'absent';
        if (activeNamesFilter === 'absent') return status === 'absent';
        if (activeNamesFilter === 'late') return status === 'late';
        if (activeNamesFilter === 'excused') return status === 'excused';
        return isOvertime;
      })
      .map((emp) => emp.name);
  }, [activeNamesFilter, employees, dailyAttendance]);

  const attendanceFilterOptions = [
    { value: 'all', label: isAr ? 'كل الحالات' : 'All statuses', icon: <Users size={14} />, count: stats.total },
    { value: 'present', label: t('status_present'), icon: <CheckCircle2 size={14} />, count: stats.presentCount },
    { value: 'absent', label: t('status_absent'), icon: <XCircle size={14} />, count: stats.absentCount },
    { value: 'late', label: t('status_late'), icon: <Timer size={14} />, count: stats.lateCount },
    { value: 'excused', label: t('status_excused'), icon: <MessageSquare size={14} />, count: stats.excusedCount },
    { value: 'overtime', label: t('attendance_overtime'), icon: <Timer size={14} />, count: stats.overtimeCount }
  ];

  return (
    <div className="space-y-6 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-6">
          <h3 className="text-sm font-black text-gray-700 flex items-center gap-2">
            <Timer size={16} className="text-orange-500" />
            {t('attendance')}
          </h3>

          <div className="flex flex-wrap items-center gap-3">
            <div className="attendance-toolbar-height-30 flex items-center gap-2 bg-white/60 px-3 py-1.5 rounded-xl shadow-sm border border-white/40">
              <Users size={14} className="text-blue-500" />
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{t('totalStaff')}</span>
              <span className="text-xs font-black text-blue-600 tabular-nums">{stats.total}</span>
            </div>
            
            <DisplayFilterSelect
              value={activeNamesFilter || 'all'}
              onChange={(value) => setActiveNamesFilter(value === 'all' ? null : value as NonNullable<typeof activeNamesFilter>)}
              options={attendanceFilterOptions}
              ariaLabel={isAr ? 'فلتر حالة الحضور' : 'Attendance status filter'}
              isAr={isAr}
              widthClassName="w-[180px]"
              className="attendance-toolbar-height-30"
            />

            <div className="attendance-toolbar-height-30 flex items-center gap-2 bg-white/70 px-3 py-1.5 rounded-xl border border-white/60 shadow-sm">
              <Timer size={14} className="text-purple-500" />
              <span className="text-[10px] font-bold text-gray-400">{isAr ? 'إضافي' : 'Overtime'}</span>
              <span className="text-xs font-black text-purple-600 tabular-nums">{tableHoursSummary.overtime.toFixed(2)}</span>
              <span className="text-[9px] text-gray-400">{isAr ? 'س' : 'h'}</span>
            </div>
            <div className="attendance-toolbar-height-30 flex items-center gap-2 bg-white/70 px-3 py-1.5 rounded-xl border border-white/60 shadow-sm">
              <MinusCircle size={14} className="text-red-500" />
              <span className="text-[10px] font-bold text-gray-400">{isAr ? 'خصم' : 'Deductions'}</span>
              <span className="text-xs font-black text-red-600 tabular-nums">{tableHoursSummary.deductions.toFixed(2)}</span>
              <span className="text-[9px] text-gray-400">{isAr ? 'س' : 'h'}</span>
            </div>
            
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSaveAttendance}
          disabled={!hasUnsavedChanges}
          className={`attendance-toolbar-height-30 px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all ${hasUnsavedChanges ? 'bg-emerald-500 text-white border border-emerald-600 shadow-lg shadow-emerald-200 hover:bg-emerald-600 active:scale-95' : 'bg-gray-100 text-gray-400 cursor-not-allowed opacity-70'}`}
          title={isAr ? (hasUnsavedChanges ? 'حفظ التغييرات' : 'تم الحفظ') : (hasUnsavedChanges ? 'Save changes' : 'Already saved')}
        >
          <Save size={14} />
          {isAr ? 'حفظ' : 'Save'}
        </button>
        <button 
          onClick={() => {
            let startTimeStr = '';
            if (settings.overtimeSession?.isActive && settings.overtimeSession?.startTime) {
              startTimeStr = new Date(settings.overtimeSession.startTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
            } else {
              startTimeStr = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
            }
              
            setDailyAttendance(prev => {
              const next = { ...prev };
              employees.forEach(emp => {
                if (next[emp.id]?.status === 'present') {
                  next[emp.id] = { 
                    ...next[emp.id], 
                    overtimeStartTime: startTimeStr
                  };
                }
              });
              return next;
            });
            soundService.playActive();
          }}
          className="attendance-toolbar-height-30 px-4 py-2 neu-button rounded-xl text-xs font-black text-orange-600 hover:bg-orange-50 flex items-center gap-2 transition-all"
        >
          <Plus size={14} />
          {t('selectAllOvertime')}
        </button>
        </div>
      </div>

      {activeNamesFilter && (
        <div className="mx-6 neu-flat rounded-2xl border border-white/60 bg-white/55 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className={`text-[11px] font-black ${activeNamesFilter === 'present' ? 'text-emerald-600' : 'text-red-600'}`}>
              {activeNamesFilter === 'present'
                ? (isAr ? 'أسماء الحاضرين' : 'Present employees')
                : (isAr ? 'أسماء الغائبين' : 'Absent employees')}
            </span>
            <button
              type="button"
              onClick={() => setActiveNamesFilter(null)}
              className="text-[10px] font-black text-gray-500 hover:text-gray-700"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {filteredNames.length > 0 ? (
              filteredNames.map((name) => (
                <span key={name} className="px-2 py-1 rounded-xl bg-white/80 border border-gray-200 text-[10px] font-bold text-gray-700">
                  {name}
                </span>
              ))
            ) : (
              <span className="text-[10px] font-bold text-gray-400">
                {isAr ? 'لا توجد أسماء لعرضها' : 'No names to display'}
              </span>
            )}
          </div>
        </div>
      )}

      <div ref={tableContainerRef} onScroll={handleScroll} className="attendance-table-container neu-inset overflow-y-auto bg-white/50 shadow-inner max-h-[70vh] scrollbar-right rounded-2xl border border-white/70">
        <div className="overflow-x-auto">
        <table className="attendance-table table-sticky w-full text-right" dir={isAr ? 'rtl' : 'ltr'}>
            <thead className="table-brand-header sticky top-0 z-20 shadow-md">
                <tr>
                  <th className="p-3 text-[9px] font-black text-white uppercase tracking-widest text-center">{isAr ? 'م' : 'No.'}</th>
                  <th className="p-3 text-[9px] font-black text-white uppercase tracking-widest">{t('employee')}</th>
                  <th className="p-3 text-[9px] font-black text-white uppercase tracking-widest text-center">{t('status')}</th>
                  <th className="p-3 text-[9px] font-black text-white uppercase tracking-widest text-center">{t('department')}</th>
                  <th className="p-3 text-[9px] font-black text-white uppercase tracking-widest text-center">{isAr ? 'الإضافي من / إلى' : 'Overtime From / To'}</th>
                  <th className="p-3 text-[9px] font-black text-white uppercase tracking-widest text-center">{isAr ? 'تأخير / إذن / خصم' : 'Late / Leave / Deduction'}</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
                {paddingTop > 0 && <tr><td colSpan={6} style={{ height: paddingTop }} /></tr>}
                {virtualEmployees.map((emp, idx) => (
                  <AttendanceRow 
                    key={emp.id}
                    idx={startIndex + idx}
                    emp={emp}
                    att={dailyAttendance[emp.id] || { status: 'present', overtime: 0, hours: 0 }}
                    isAr={isAr}
                    t={t}
                    selected={selectedEmployeeIds.includes(emp.id)}
                    onRowClick={(e) => { 
                      // toggle selection
                      setSelectedEmployeeIds(prev => prev.includes(emp.id) ? prev.filter(i => i !== emp.id) : [...prev, emp.id]);
                      // reflect selection to AppContext when in waiting mode
                      if (isWaitingForOvertimeSelection) {
                        try { setSelectedOvertimeEmployeeIds(prev => prev.includes(emp.id) ? prev.filter(i => i !== emp.id) : [...prev, emp.id]); } catch (err) {}
                      }
                      e.currentTarget.focus(); 
                    }}
                    onStatusChange={handleStatusChange}
                    onOvertimeChange={handleOvertimeChange}
                    onOvertimeToggle={handleOvertimeToggle}
                    onOvertimeStartChange={handleOvertimeStartChange}
                    onOvertimeEndChange={handleOvertimeEndChange}
                    onHoursChange={handleHoursChange}
                    onDeductionHoursChange={handleDeductionHoursChange}
                    onDeductionReasonChange={handleDeductionReasonChange}
                    onSectionChange={handleSectionChange}
                    onOvertimeSectionChange={handleOvertimeSectionChange}
                    isHoliday={isHoliday}
                  />
                ))}
                {paddingBottom > 0 && <tr><td colSpan={6} style={{ height: paddingBottom }} /></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AttendanceTable;
