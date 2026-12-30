
import React, { useState, useMemo, useCallback, useEffect, useDeferredValue, useRef } from 'react';
import { useApp, useAppData } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { Employee, AttendanceRecord, EmployeeMonthlyReportItem } from '../types';
import { dbService } from '../dbService';
import { soundService } from '../soundService';
import { generateId } from '../utils';
import { calculateEmployeeMonthlySalary, getEmployeeSalaryForDate } from '../src/utils/salaryUtils';
import { employeeSchema, formatEmployeeValidationIssues } from '../src/lib/schemas';
import { getEmployeeWorkPeriodState } from '../src/utils/employeeUtils';
import { toast } from 'sonner';
import isEqual from 'lodash/isEqual';

export const useEmployeeManager = () => {
  const { settings, refreshEmployees, refreshAttendance, employeesSubTab, setEmployeesSubTab, setActiveTab, attendanceReturnDestination, setAttendanceReturnDestination, setShowOvertimeModal, setPreviewData, emitDataUpdated, isWaitingForOvertimeSelection, setIsWaitingForOvertimeSelection, pendingOvertimeStartTime, pendingOvertimeEndTime, selectedOvertimeEmployeeIds, setSelectedOvertimeEmployeeIds, startOvertime, confirm, stopSectionOrders, sendAttendanceEmail, saveAttendance, saveEmployee, deleteEmployee } = useApp();
  const { employees, attendance, sections, operationOrders } = useAppData();
  const { t } = useTranslation();
  const isAr = settings.language === 'ar';

  const [viewMode, setViewMode] = useState<'standard' | 'compact' | 'list' | 'table' | 'icon'>('icon');
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [sectionFilter, setSectionFilter] = useState('all');
  const [nameFilter, setNameFilter] = useState('all');
  const [showDetailedModal, setShowDetailedModal] = useState(false);
  const [selectedDetailedEmp, setSelectedDetailedEmp] = useState<Employee | null>(null);
  const [editingEmp, setEditingEmp] = useState<Partial<Employee> | null>(null);
  const [reportMonth, setReportMonth] = useState(new Date().toISOString().slice(0, 7));
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; employeeId: string | null }>({
    isOpen: false,
    employeeId: null
  });
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyAttendance, setDailyAttendance] = useState<Record<string, { 
    status: AttendanceRecord['status'], 
    overtime: number, 
    hours?: number,
    overtimeStartTime?: string,
    overtimeEndTime?: string,
    deductionHours?: number,
    deductionReason?: string,
    assignedSectionId?: string,
    overtimeSectionId?: string
  }>>({});
  const savedDailyAttendanceRef = useRef<Record<string, any>>({});

  const employeeNameCollator = useMemo(
    () => new Intl.Collator(isAr ? 'ar' : 'en', { sensitivity: 'base', numeric: true }),
    [isAr]
  );

  const filteredEmployeesRef = useRef<Employee[]>([]);
  const filteredEmployees = useMemo(() => {
    const result = employees.filter(e => {
      const matchesSearch = e.name.toLowerCase().includes(deferredSearchTerm.toLowerCase()) || 
                            e.position.toLowerCase().includes(deferredSearchTerm.toLowerCase());
      const matchesSection = sectionFilter === 'all' || e.sectionId === sectionFilter;
      const matchesName = nameFilter === 'all' || e.name === nameFilter;
      
      const { isActive, isArchived } = getEmployeeWorkPeriodState(e);
      const isPresent = isActive;

      if (employeesSubTab === 'list') return matchesSearch && matchesSection && matchesName && isPresent;
      if (employeesSubTab === 'archive') return matchesSearch && matchesSection && matchesName && isArchived;
      if (employeesSubTab === 'attendance') return matchesSearch && matchesSection && matchesName && isPresent;
      if (employeesSubTab === 'detailedReport') return true; // Show all for report selection or handle individually

      return matchesSearch && matchesSection && matchesName;
    });
    result.sort((a, b) => employeeNameCollator.compare(a.name.trim(), b.name.trim()));
    
    if (!isEqual(filteredEmployeesRef.current, result)) {
      filteredEmployeesRef.current = result;
    }
    return filteredEmployeesRef.current;
  }, [employees, deferredSearchTerm, sectionFilter, nameFilter, employeesSubTab, employeeNameCollator]);

  const monthlyReportDataRef = useRef<any>(null);
  const monthlyReportData = useMemo(() => {
    const filteredAttendance = attendance.filter(a => a.date.startsWith(reportMonth));
    
    // Optimization: Create a map for attendance by employeeId
    const attendanceByEmp = new Map<string, AttendanceRecord[]>();
    filteredAttendance.forEach(a => {
      if (!attendanceByEmp.has(a.employeeId)) {
        attendanceByEmp.set(a.employeeId, []);
      }
      attendanceByEmp.get(a.employeeId)!.push(a);
    });

    const monthlyRows: EmployeeMonthlyReportItem[] = filteredEmployees.map(emp => {
      const empAttendance = attendanceByEmp.get(emp.id) || [];
      
      return calculateEmployeeMonthlySalary(
        emp,
        empAttendance,
        settings.daysInMonth,
        settings.workingHoursPerDay,
        reportMonth,
        settings.annualLeaveSettings,
        { weekly: settings.weeklyHolidays, annual: settings.annualHolidays }
      );
    });
    const report = monthlyRows.filter(r => r.workDays > 0);

    const totalBasicSalaries = report.reduce((sum, r) => sum + r.salary, 0);
    const totalOTCost = report.reduce((sum, r) => sum + r.overtimeCost, 0);
    const totalAllowancesCost = report.reduce((sum, r) => sum + r.allowancesCost, 0);
    const totalDeductionsCost = report.reduce((sum, r) => sum + r.deductionsCost, 0);
    const totalDueAll = totalBasicSalaries + totalOTCost + totalAllowancesCost - totalDeductionsCost;

    const [year, month] = reportMonth.split('-').map(Number);
    const monthStart = `${reportMonth}-01`;
    const monthEnd = `${reportMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    const monthlyRowsByEmployee = new Map(monthlyRows.map(row => [row.id, row]));
    const employeesInMonth = filteredEmployees.filter(emp => (
      !emp.workPeriods?.length ||
      emp.workPeriods.some(period => period.startDate <= monthEnd && (!period.stopDate || period.stopDate >= monthStart))
    ));

    const totalMonthlyBaseSalaries = employeesInMonth.reduce(
      (sum, emp) => sum + getEmployeeSalaryForDate(emp, monthEnd),
      0
    );
    const totalExpectedSalaries = employeesInMonth.reduce((sum, emp) => {
      const { stopDate } = getEmployeeWorkPeriodState(emp);
      const activeAttendance = attendanceByEmp.get(emp.id) || [];
      const absenceDeduction = activeAttendance.reduce((deductionSum, record) => {
        if (record.status !== 'absent' || (stopDate && record.date > stopDate)) return deductionSum;
        return deductionSum + getEmployeeSalaryForDate(emp, record.date) / 30;
      }, 0);
      const hourlyDeductions = monthlyRowsByEmployee.get(emp.id)?.deductionsCost || 0;
      const monthlyBaseSalary = getEmployeeSalaryForDate(emp, monthEnd);

      return sum + Math.max(0, monthlyBaseSalary - absenceDeduction - hourlyDeductions);
    }, 0);

    const result = {
      report,
      totalBasicSalaries,
      totalMonthlyBaseSalaries,
      totalExpectedSalaries,
      totalOTCost,
      totalAllowancesCost,
      totalDeductionsCost,
      totalDueAll
    };
    
    if (!isEqual(monthlyReportDataRef.current, result)) {
      monthlyReportDataRef.current = result;
    }
    return monthlyReportDataRef.current;
  }, [attendance, reportMonth, filteredEmployees, settings.daysInMonth, settings.workingHoursPerDay]);

  const isHoliday = useCallback((date: string) => {
    const d = new Date(date);
    const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
    const isWeekly = settings.weeklyHolidays?.includes(dayName);
    const isAnnual = settings.annualHolidays?.some(h => h.date === date);
    return !!(isWeekly || isAnnual);
  }, [settings.weeklyHolidays, settings.annualHolidays]);

  const handleLoadAttendance = useCallback(() => {
    const existing = attendance.filter(a => a.date === attendanceDate);
    const holiday = isHoliday(attendanceDate);
    
    const existingMap = new Map<string, AttendanceRecord>(existing.map(a => [a.employeeId, a]));
    
    const initial: Record<string, any> = {};
    employees.forEach(emp => {
      const { isActive } = getEmployeeWorkPeriodState(emp);
      if (!isActive) return;

      const rec = existingMap.get(emp.id);
      initial[emp.id] = { 
        status: holiday ? 'present' : (rec?.status || 'present'), 
        overtime: rec?.overtimeHours || 0,
        hours: rec?.hours || 0,
        overtimeStartTime: rec?.overtimeStartTime || '',
        overtimeEndTime: rec?.overtimeEndTime || '',
        deductionHours: rec?.deductionHours || 0,
        deductionReason: rec?.deductionReason || '',
        assignedSectionId: rec?.assignedSectionId || emp.sectionId,
        overtimeSectionId: rec?.overtimeSectionId || '',
        isHoliday: holiday || rec?.isHoliday || false
      };
    });

    setDailyAttendance(prev => {
      if (isEqual(prev, initial)) return prev;
      return initial;
    });
    savedDailyAttendanceRef.current = initial;
  }, [attendance, attendanceDate, employees, isHoliday]);

  useEffect(() => {
    handleLoadAttendance();
  }, [attendanceDate, attendance, employees, handleLoadAttendance]); // Only reload when date or source data changes

  const handleSaveAttendance = useCallback(async () => {
    const now = new Date();
    const todayDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (attendanceDate > todayDate) {
      toast.error(isAr ? 'لا يمكن تسجيل الحضور ليوم لم يأتِ بعد' : 'Attendance cannot be recorded for a future date');
      return;
    }

    // Optimization: Use Maps for lookups
    const attendanceMap = new Map<string, AttendanceRecord>(attendance.filter(a => a.date === attendanceDate).map(a => [a.employeeId, a]));
    const employeeMap = new Map<string, Employee>(employees.map(e => [e.id, e]));
    const holiday = isHoliday(attendanceDate);

    const records: AttendanceRecord[] = Object.entries(dailyAttendance).map(([empId, data]) => {
      const attData = data as any;
      const existingRecord = attendanceMap.get(empId);
      const employee = employeeMap.get(empId);
      // If quickstart initiated an overtime selection flow, only apply pending times to selected employees
      if (isWaitingForOvertimeSelection && pendingOvertimeStartTime && selectedOvertimeEmployeeIds && selectedOvertimeEmployeeIds.length > 0) {
        if (selectedOvertimeEmployeeIds.includes(empId)) {
          attData.overtimeStartTime = pendingOvertimeStartTime;
          if (pendingOvertimeEndTime) attData.overtimeEndTime = pendingOvertimeEndTime;
        }
      }
      return {
        id: existingRecord?.id || generateId(),
        employeeId: empId,
        date: attendanceDate,
        status: holiday ? 'present' : attData.status,
        overtimeHours: attData.overtime,
        overtimeStartTime: attData.overtimeStartTime,
        overtimeEndTime: attData.overtimeEndTime,
        hours: attData.hours,
        deductionHours: attData.deductionHours,
        deductionReason: attData.deductionReason,
        assignedSectionId: attData.assignedSectionId || existingRecord?.assignedSectionId || employee?.sectionId,
        overtimeSectionId: attData.overtimeSectionId || existingRecord?.overtimeSectionId,
        isHoliday: holiday
      };
    });

    await saveAttendance(records);
    savedDailyAttendanceRef.current = dailyAttendance;
    emitDataUpdated('attendance');

    // Send automated email if enabled
    if (settings.notifyHROnAttendance) {
      sendAttendanceEmail(records);
    }
    
    if (isWaitingForOvertimeSelection) {
      // If there are selected overtime employee ids in AppContext, persist them to attendance
      try {
        if (selectedOvertimeEmployeeIds && selectedOvertimeEmployeeIds.length > 0) {
          // ensure pending times are applied were already applied above per-record
        }
      } catch (e) {}

      await startOvertime();
      setIsWaitingForOvertimeSelection(false);
      // clear pending overtime times and selections in AppContext
      try { setSelectedOvertimeEmployeeIds([]); } catch (e) {}
      setAttendanceReturnDestination(null);
      setActiveTab('sales');
      setShowOvertimeModal(true);
    } else if (attendanceReturnDestination) {
      setEmployeesSubTab(attendanceReturnDestination.tab === 'employees'
        ? attendanceReturnDestination.employeesSubTab
        : 'list');
      setActiveTab(attendanceReturnDestination.tab);
      setAttendanceReturnDestination(null);
    } else {
      setEmployeesSubTab('list');
    }
    
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  }, [dailyAttendance, attendance, attendanceDate, employees, refreshAttendance, setEmployeesSubTab, settings, emitDataUpdated, isWaitingForOvertimeSelection, setIsWaitingForOvertimeSelection, startOvertime, setActiveTab, setShowOvertimeModal, isAr, attendanceReturnDestination, setAttendanceReturnDestination]);

  const handleSaveEmployee = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Zod validation
    const validation = employeeSchema.safeParse(editingEmp);
    if (!validation.success) {
      const validationMessage = formatEmployeeValidationIssues(validation.error.issues, isAr);
      toast.error(isAr ? 'خطأ في البيانات' : 'Validation error', {
        description: validationMessage,
        duration: 8000,
      });
      return;
    }

    const validatedData = validation.data;

    // Check for section transfer warning
    if (editingEmp?.id) {
      const originalEmp = employees.find(emp => emp.id === editingEmp.id);
      if (originalEmp && originalEmp.sectionId !== editingEmp.sectionId) {
        const originalSection = originalEmp.sectionId;
        const employeesInSection = employees.filter(emp => emp.sectionId === originalSection);
        
        if (employeesInSection.length === 1) {
          const activeOrdersInOriginalSection = operationOrders.filter(order => 
            order.items.some(item => (item.statusPerSection || {})[originalSection] === 'running')
          );

          if (activeOrdersInOriginalSection.length > 0) {
            const confirmed = await confirm({
              title: isAr ? 'تحذير نقل موظف' : 'Employee Transfer Warning',
              message: isAr 
                ? 'هذا هو الموظف الوحيد في هذا القسم. إذا تم نقله، سيتم إيقاف جميع أوامر التشغيل قيد التنفيذ في هذا القسم تلقائياً حتى يتم تعيين موظف آخر. هل تريد الاستمرار؟'
                : 'This is the only employee in this department. If transferred, all active operation orders in this department will be automatically stopped until another employee is assigned. Do you want to continue?',
              type: 'warning'
            });

            if (!confirmed) return;

            // Stop orders in the original section
            await stopSectionOrders(originalSection);
          }
        }
      }
    }

    const totalAllowances = (editingEmp.allowances || []).reduce((sum, a) => sum + (a.amount || 0), 0);

    const nextEmployeeNumber = (() => {
      const existingNumbers = employees
        .map(emp => Number(emp.employeeNumber))
        .filter(n => !Number.isNaN(n))
        .sort((a,b) => a - b);
      if (existingNumbers.length === 0) return '1';
      const max = existingNumbers[existingNumbers.length - 1];
      return String(max + 1);
    })();

    const empToSave: Employee = {
      id: editingEmp.id || `emp-${generateId()}`,
      name: editingEmp.name!,
      position: editingEmp.position || '',
      employeeNumber: editingEmp.employeeNumber || nextEmployeeNumber,
      nationality: editingEmp.nationality,
      birthDate: editingEmp.birthDate,
      maritalStatus: editingEmp.maritalStatus,
      qualification: editingEmp.qualification,
      idNumber: editingEmp.idNumber,
      passportNumber: editingEmp.passportNumber,
      bankAccountNumber: editingEmp.bankAccountNumber,
      trialPeriod: editingEmp.trialPeriod,
      salary: Number(editingEmp.salary),
      monthlyExpenses: Number(editingEmp.monthlyExpenses || 0),
      dailyRate: (Number(editingEmp.salary) + Number(editingEmp.monthlyExpenses || 0) + totalAllowances + Number(editingEmp.iqamaCost || 0)) / 30, 
      sectionId: editingEmp.sectionId!,
      contractStartDate: editingEmp.contractStartDate,
      contractRenewal: editingEmp.contractRenewal,
      noticePeriod: editingEmp.noticePeriod,
      workPeriods: editingEmp.workPeriods || [],
      photo: editingEmp.photo,
      attachmentFile: editingEmp.attachmentFile,
      attachmentName: editingEmp.attachmentName,
      phone: editingEmp.phone,
      email: editingEmp.email,
      allowances: editingEmp.allowances || [],
      contractProfession: editingEmp.contractProfession,
      iqamaCost: editingEmp.iqamaCost,
    };

    await saveEmployee(empToSave);
    emitDataUpdated('employees');
    setEditingEmp(null);
    setEmployeesSubTab('list');
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  }, [editingEmp, employees, operationOrders, confirm, stopSectionOrders, isAr, refreshEmployees, setEmployeesSubTab, settings, emitDataUpdated]);

  const handleDeleteEmployee = useCallback(async (id: string) => {
    setConfirmDelete({ isOpen: true, employeeId: id });
  }, []);

  const executeDeleteEmployee = useCallback(async () => {
    if (confirmDelete.employeeId) {
      await deleteEmployee(confirmDelete.employeeId);
      emitDataUpdated('employees');
      soundService.playActive();
      setConfirmDelete({ isOpen: false, employeeId: null });
    }
  }, [confirmDelete.employeeId, deleteEmployee, refreshEmployees, emitDataUpdated]);

  const hasAttendanceForSelectedDate = employees
    .filter(employee => getEmployeeWorkPeriodState(employee).isActive)
    .every(employee => attendance.some(record => record.date === attendanceDate && record.employeeId === employee.id));

  return useMemo(() => ({
    employees,
    filteredEmployees,
    attendance,
    sections,
    settings,
    isAr,
    t,
    viewMode, setViewMode,
    searchTerm, setSearchTerm,
    sectionFilter, setSectionFilter,
    nameFilter, setNameFilter,
    showDetailedModal, setShowDetailedModal,
    selectedDetailedEmp, setSelectedDetailedEmp,
    editingEmp, setEditingEmp,
    reportMonth, setReportMonth,
    confirmDelete, setConfirmDelete,
    attendanceDate, setAttendanceDate,
    dailyAttendance, setDailyAttendance,
    hasUnsavedAttendanceChanges: !hasAttendanceForSelectedDate || !isEqual(savedDailyAttendanceRef.current, dailyAttendance),
    monthlyReportData,
    employeesSubTab, setEmployeesSubTab,
    isHoliday,
    handleSaveAttendance,
    handleSaveEmployee,
    handleDeleteEmployee,
    executeDeleteEmployee,
    updateEmployee: async (id: string, data: Partial<Employee>) => {
      const emp = employees.find(e => e.id === id);
      if (!emp) return;
      const updatedEmp = { ...emp, ...data };
      await saveEmployee(updatedEmp);
      emitDataUpdated('employees');
    }
  }), [
    employees, filteredEmployees, attendance, sections, settings, isAr, t,
    viewMode, setViewMode, searchTerm, setSearchTerm, sectionFilter, setSectionFilter,
    nameFilter, setNameFilter, showDetailedModal, setShowDetailedModal,
    selectedDetailedEmp, setSelectedDetailedEmp, editingEmp, setEditingEmp,
    reportMonth, setReportMonth, confirmDelete, setConfirmDelete,
    attendanceDate, setAttendanceDate, dailyAttendance, setDailyAttendance,
    savedDailyAttendanceRef.current,
    hasAttendanceForSelectedDate, monthlyReportData, employeesSubTab, setEmployeesSubTab, isHoliday, handleSaveAttendance,
    handleSaveEmployee, handleDeleteEmployee, executeDeleteEmployee,
      refreshEmployees, emitDataUpdated
  ]);
}
