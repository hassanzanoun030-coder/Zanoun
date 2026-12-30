import React, { useMemo, useEffect, useCallback, useRef, useState } from 'react';
import { useApp, useAppData } from '../AppContext';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useTranslation } from 'react-i18next';
import { 
  Users,
  Settings as SettingsIcon,
  Plus
} from 'lucide-react';
import { Employee, SalaryAdjustment } from '../types';
import EmployeeDetailedAttendanceModal from '../components/employees/EmployeeDetailedAttendanceModal';
import OperatingCostCard from '../components/settings/OperatingCostCard';
import EmployeeFilters from '../components/employees/EmployeeFilters';
import EmployeeMonthlyReport from '../components/employees/EmployeeMonthlyReport';
import EmployeeAttendanceManager from '../components/employees/EmployeeAttendanceManager';
import EmployeeListManager from '../components/employees/EmployeeListManager';
import EmployeeFormManager from '../components/employees/EmployeeFormManager';
import EmployeeSettingsView from '../components/employees/EmployeeSettingsView';
import EmployeeReportView from '../components/employees/EmployeeReportView';
import SalaryAdjustmentModal from '../components/employees/SalaryAdjustmentModal';
import ConfirmDialog from '../components/ConfirmDialog';
import { useEmployeeManager } from '../hooks/useEmployeeManager';
import { reportingService } from '../services/reportingService';
import { reportService } from '../services/reportService';
import { soundService } from '../soundService';
import isEqual from 'lodash/isEqual';

const Employees: React.FC = () => {
  const { setSubHeaderContent, setSubHeaderActions, setPageTitleContent, user } = useApp();
  const { operationOrders } = useAppData();
  
  const {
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
    hasUnsavedAttendanceChanges,
    monthlyReportData,
    employeesSubTab, setEmployeesSubTab,
    isHoliday,
    handleSaveAttendance,
    handleSaveEmployee,
    handleDeleteEmployee,
    executeDeleteEmployee,
    updateEmployee
  } = useEmployeeManager();

  const formViewMode = 'excel';
  const [reportViewMode, setReportViewMode] = useState<'table' | 'sheet'>('table');
  const [adjustingSalaryEmp, setAdjustingSalaryEmp] = React.useState<Employee | null>(null);
  const [showAdjustSalaryModal, setShowAdjustSalaryModal] = React.useState(false);

  const handleExportExcel = useCallback(() => reportingService.exportEmployeesToExcel(filteredEmployees, t, isAr, settings.companyName, user?.username, settings.currency), [filteredEmployees, t, isAr, settings.companyName, settings.currency, user?.username]);
  const handleExportAttendanceExcel = useCallback(() => {
    reportingService.exportAttendanceToExcel(dailyAttendance, employees, filteredEmployees, sections, operationOrders, attendanceDate, isAr, settings.companyName, user?.username);
  }, [dailyAttendance, employees, filteredEmployees, sections, operationOrders, attendanceDate, isAr, settings.companyName, user?.username]);
  
  const handleExportPDF = useCallback(async () => {
    try {
      let columns: string[] = [];
      let rows: any[][] = [];
      let title = t('employees');
      let subtitle = '';
      let summary = null;

      if (employeesSubTab === 'list' || employeesSubTab === 'archive') {
        columns = [t('employeeName'), t('position'), t('salary'), t('status'), t('monthlyExpenses'), t('phone')];
        rows = filteredEmployees.map(e => [
          e.name,
          e.position,
          e.salary.toLocaleString(),
          e.workPeriods && e.workPeriods.length > 0 && e.workPeriods[e.workPeriods.length - 1].startDate && !e.workPeriods[e.workPeriods.length - 1].stopDate
            ? t('status_present')
            : t('status_not_present'),
          `${e.monthlyExpenses || 0} ${settings.currency}`,
          e.phone || '-'
        ]);
      } else if (employeesSubTab === 'report') {
        title = `${t('salaryReport')} - ${reportMonth}`;
        columns = [
          isAr ? 'الموظف' : 'Employee',
          isAr ? 'الوظيفة' : 'Position',
          isAr ? 'أيام العمل' : 'Work Days',
          isAr ? 'حضور' : 'Present',
          isAr ? 'غياب' : 'Absent',
          isAr ? 'تأخير' : 'Late',
          isAr ? 'إذن' : 'Excused',
          isAr ? 'ساعات إضافي' : 'Overtime Hrs',
          isAr ? 'الراتب' : 'Salary',
          isAr ? 'تكلفة الإضافي' : 'OT Cost',
          isAr ? 'المستحق' : 'Total Due'
        ];
        rows = monthlyReportData.report.map(r => [
          r.name,
          r.position,
          r.workDays,
          r.present,
          r.absent,
          r.late,
          r.excused,
          r.overtime,
          r.salary.toLocaleString(),
          r.overtimeCost.toLocaleString(),
          r.totalDue.toLocaleString()
        ]);
        summary = `${monthlyReportData.totalDueAll.toLocaleString()} ${settings.currency}`;
      } else if (employeesSubTab === 'attendance') {
        title = `${t('attendance')} - ${attendanceDate}`;
        columns = [
          isAr ? 'اسم الموظف' : 'Employee Name',
          isAr ? 'القسم' : 'Section',
          isAr ? 'الحالة' : 'Status',
          isAr ? 'إضافي' : 'Overtime',
          isAr ? 'وقت البداية' : 'Start Time',
          isAr ? 'وقت النهاية' : 'End Time',
          isAr ? 'ساعات' : 'Hours',
          isAr ? 'ملاحظات' : 'Notes'
        ];
        rows = filteredEmployees.map(emp => {
          const attData = dailyAttendance[emp.id] as any || {};
          const sectionName = sections.find(s => s.id === (attData.assignedSectionId || emp.sectionId))?.name || (attData.assignedSectionId || emp.sectionId);
          return [
            emp.name,
            sectionName,
            isAr
              ? (attData.status === 'present' ? 'حاضر' : attData.status === 'absent' ? 'غائب' : attData.status === 'late' ? 'متأخر' : 'إجازة')
              : attData.status || 'present',
            attData.overtime || 0,
            attData.overtimeStartTime || '-',
            attData.overtimeEndTime || '-',
            attData.hours || 0,
            attData.deductionReason || '-'
          ];
        });
      }

      const blob = await reportService.generateGenericReport(title, subtitle, columns, rows, summary, settings, isAr, user);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${title.replace(/\s+/g, '_')}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      soundService.playSuccess();
    } catch (error) {
      console.error('Error exporting PDF:', error);
      soundService.playError();
    }
  }, [employeesSubTab, filteredEmployees, monthlyReportData, dailyAttendance, employees, reportMonth, attendanceDate, isAr, sections, t, settings]);

  const exportToExcel = useCallback(() => reportingService.exportMonthlyReportToExcel(monthlyReportData.report, reportMonth, isAr, settings.companyName, user?.username, monthlyReportData, employees), [monthlyReportData.report, monthlyReportData, reportMonth, isAr, settings.companyName, user?.username, employees]);

  const handleExportOvertimeExcel = useCallback(async () => {
    const summary = monthlyReportData.report
      .filter(r => r.overtime > 0)
      .map(r => ({ employeeName: r.name, totalHours: r.overtime, overtimeCost: r.overtimeCost }));
    await reportingService.exportOvertimeSummaryToExcel(summary, isAr, settings.companyName, user?.username);
  }, [monthlyReportData.report, isAr, settings.companyName, user?.username]);

  const handleExportOvertimePDF = useCallback(async () => {
    try {
      const title = isAr ? 'ملخص الساعات الإضافية' : 'Overtime Summary';
      const columns = [
        isAr ? 'الموظف' : 'Employee',
        isAr ? 'إجمالي الساعات الإضافية' : 'Total OT Hrs',
        isAr ? 'المستحق' : 'OT Cost'
      ];
      const rows = monthlyReportData.report
        .filter(r => r.overtime > 0)
        .map(r => [r.name, r.overtime, r.overtimeCost.toLocaleString()]);
      const blob = await reportService.generateGenericReport(title, '', columns, rows, null, settings, isAr, user);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${title.replace(/\s+/g, '_')}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      soundService.playSuccess();
    } catch (error) {
      console.error('Error exporting overtime PDF:', error);
      soundService.playError();
    }
  }, [monthlyReportData.report, isAr, settings, user]);

  const pageTitleRef = useRef<React.ReactNode>(null);
  const pageTitle = useMemo(() => {
    if (employeesSubTab === 'detailed' && selectedDetailedEmp) {
      return (
        <div className="flex items-center gap-4">
          <button 
            onClick={() => { setEmployeesSubTab('report'); soundService.playActive(); }}
            className="p-2 hover:bg-gray-100 rounded-xl transition-colors text-gray-500"
          >
            <Users size={20} />
          </button>
          <div className="flex flex-col">
            <h1 className="text-lg font-black text-gray-700 leading-none">{selectedDetailedEmp.name}</h1>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
              {employeesSubTab === 'detailed' ? t('detailedAttendance') : `${t('detailedAttendance')} - ${reportMonth}`}
            </span>
          </div>
        </div>
      );
    }

    const result = (
      <div className="fc-page-tabs fc-employee-page-tabs flex items-center gap-1 bg-white/40 p-1 rounded-2xl neu-inset border border-white/20">
        <button 
          onClick={() => { setEmployeesSubTab('list'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${employeesSubTab === 'list' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {t('list')}
        </button>
        <button 
          onClick={() => { setEmployeesSubTab('attendance'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${employeesSubTab === 'attendance' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {t('attendance')}
        </button>
        <button 
          onClick={() => { setEmployeesSubTab('archive'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${employeesSubTab === 'archive' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {t('archive')}
        </button>
        <button 
          onClick={() => { setEmployeesSubTab('report'); soundService.playActive(); }}
          className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${employeesSubTab === 'report' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
        >
          {t('monthlyReport')}
        </button>
        <SubHeaderAddButton
          onClick={() => { 
            setEditingEmp({ sectionId: sections[0]?.name || '' }); 
            setEmployeesSubTab('add'); 
            soundService.playActive(); 
          }}
          className={`fc-filter-add-button ${employeesSubTab === 'add' ? 'fc-filter-add-button-active' : ''}`}
          title={t('add')}
          aria-label={t('add')}
        >
          <Plus size={16} />
        </SubHeaderAddButton>
        {user?.role === 'hassan' && (
          <button 
            onClick={() => { setEmployeesSubTab('settings'); soundService.playActive(); }}
            className={`fc-employee-settings-tab rounded-lg transition-all ${employeesSubTab === 'settings' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-400 hover:text-gray-600'}`}
            title={t('settings')}
            aria-label={t('settings')}
          >
            <SettingsIcon size={14} />
          </button>
        )}
      </div>
    );
    // JSX is hard to compare, but we can rely on dependencies to only update when needed
    return result;
  }, [t, employeesSubTab, sections, setEmployeesSubTab, setEditingEmp, user]);

  const subHeaderRef = useRef<React.ReactNode>(null);
  const subHeader = useMemo(() => {
    if (employeesSubTab === 'detailed' || employeesSubTab === 'settings') return null;
    const result = (
      <div className="flex items-center gap-3 flex-1 justify-end">
        <EmployeeFilters 
          isAr={isAr}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          nameFilter={nameFilter}
          setNameFilter={setNameFilter}
          sectionFilter={sectionFilter}
          setSectionFilter={setSectionFilter}
          employees={employees}
          sections={sections}
          activeSubTab={employeesSubTab}
          viewMode={viewMode}
          setViewMode={setViewMode}
          attendanceDate={attendanceDate}
          setAttendanceDate={setAttendanceDate}
          reportMonth={reportMonth}
          setReportMonth={setReportMonth}
          reportViewMode={reportViewMode}
          setReportViewMode={setReportViewMode}
          compact={true}
        />
      </div>
    );
    return result;
  }, [isAr, employeesSubTab, reportMonth, sections, employees, searchTerm, nameFilter, sectionFilter, viewMode, attendanceDate, handleSaveAttendance, setSearchTerm, setNameFilter, setSectionFilter, setViewMode, setAttendanceDate, setReportMonth, reportViewMode, setReportViewMode]);

  const subHeaderActionsRef = useRef<any>(null);
  const subHeaderActionsObj = useMemo(() => {
    if (employeesSubTab === 'detailed' || employeesSubTab === 'settings' || employeesSubTab === 'add') return undefined;

    const result = {
      onExportExcel: employeesSubTab === 'report'
        ? exportToExcel
        : employeesSubTab === 'attendance'
          ? handleExportAttendanceExcel
          : handleExportExcel,
      onExportPDF: undefined
    };
    
    if (!isEqual(subHeaderActionsRef.current, result)) {
      subHeaderActionsRef.current = result;
    }
    return subHeaderActionsRef.current;
  }, [employeesSubTab, exportToExcel, handleExportExcel, handleExportAttendanceExcel, handleExportPDF]);

  useEffect(() => {
    setPageTitleContent(pageTitle);
    return () => setPageTitleContent(null);
  }, [pageTitle, setPageTitleContent]);

  useEffect(() => {
    setSubHeaderContent(subHeader);
    return () => setSubHeaderContent(null);
  }, [subHeader, setSubHeaderContent]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActionsObj);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActionsObj, setSubHeaderActions]);

  const handleAdjustSalary = async (empId: string, adjustment: SalaryAdjustment) => {
    try {
      const emp = employees.find(e => e.id === empId);
      if (!emp) return;

      const updatedHistory = [...(emp.salaryHistory || []), adjustment];
      const latestAdjustment = updatedHistory.reduce((latest, current) => (
        current.date >= latest.date ? current : latest
      ));
      const totalAllowances = (emp.allowances || []).reduce((sum, allowance) => sum + (allowance.amount || 0), 0);
      await updateEmployee(empId, {
        salary: latestAdjustment.newSalary,
        dailyRate: (latestAdjustment.newSalary + (emp.monthlyExpenses || 0) + totalAllowances + (emp.iqamaCost || 0)) / 30,
        salaryHistory: updatedHistory
      });
      
      soundService.playSuccess();
    } catch (error) {
      console.error('Error adjusting salary:', error);
      soundService.playError();
    }
  };

  const renderContent = () => {
    if (employeesSubTab === 'add') {
      return (
        <EmployeeFormManager 
          editingEmp={editingEmp}
          setEditingEmp={setEditingEmp}
          handleSaveEmployee={handleSaveEmployee}
          sections={sections}
          isAr={isAr}
          onCancel={() => setEmployeesSubTab('list')}
          formViewMode={formViewMode}
        />
      );
    }

    if (employeesSubTab === 'report') {
      return (
        <EmployeeMonthlyReport 
          employees={employees}
          reportData={monthlyReportData}
          attendance={attendance}
          reportMonth={reportMonth}
          isAr={isAr}
          settings={settings}
          viewMode={reportViewMode}
          onEmployeeClick={(emp) => {
            setSelectedDetailedEmp(emp);
            setEmployeesSubTab('detailed');
            soundService.playActive();
          }}
        />
      );
    }

    if (employeesSubTab === 'attendance') {
      return (
        <EmployeeAttendanceManager 
          employees={filteredEmployees}
          attendance={attendance}
          attendanceDate={attendanceDate}
          isAr={isAr}
          dailyAttendance={dailyAttendance}
          setDailyAttendance={setDailyAttendance}
          isHoliday={isHoliday(attendanceDate)}
          onSaveAttendance={handleSaveAttendance}
          hasUnsavedChanges={hasUnsavedAttendanceChanges}
        />
      );
    }

    if (employeesSubTab === 'detailed' && selectedDetailedEmp) {
      return (
        <EmployeeDetailedAttendanceModal 
          onClose={() => setEmployeesSubTab('report')}
          employee={selectedDetailedEmp}
          month={reportMonth}
          attendance={attendance.filter(a => a.employeeId === selectedDetailedEmp.id && a.date.startsWith(reportMonth))}
          isAr={isAr}
        />
      );
    }

    if (employeesSubTab === 'detailedReport' && selectedDetailedEmp) {
      return (
        <EmployeeReportView 
          employee={selectedDetailedEmp}
          onBack={() => setEmployeesSubTab('list')}
          isAr={isAr}
        />
      );
    }

    if (employeesSubTab === 'settings') {
      return <EmployeeSettingsView />;
    }

    return (
      <EmployeeListManager 
        employees={filteredEmployees}
        attendance={attendance}
        isAr={isAr}
        settings={settings}
        viewMode={viewMode}
        onEdit={(emp) => { setEditingEmp(emp); setEmployeesSubTab('add'); soundService.playActive(); }}
        onDelete={handleDeleteEmployee}
        onReport={(emp) => {
          setSelectedDetailedEmp(emp);
          setEmployeesSubTab('detailedReport');
          soundService.playActive();
        }}
        onAdjustSalary={(emp) => {
          setAdjustingSalaryEmp(emp);
          setShowAdjustSalaryModal(true);
          soundService.playActive();
        }}
      />
    );
  };

  return (
    <div className="space-y-0 pb-0 w-full max-w-full m-0 p-0 employees-fullwidth" id="employees-content">
      {employeesSubTab === 'settings' && <OperatingCostCard />}
      {renderContent()}

      <SalaryAdjustmentModal 
        isOpen={showAdjustSalaryModal}
        onClose={() => setShowAdjustSalaryModal(false)}
        employee={adjustingSalaryEmp}
        onSave={handleAdjustSalary}
        isAr={isAr}
      />

      <ConfirmDialog 
        isOpen={confirmDelete.isOpen}
        title={t('delete')}
        message={t('deleteEmployeeConfirm')}
        onConfirm={executeDeleteEmployee}
        onCancel={() => setConfirmDelete({ isOpen: false, employeeId: null })}
        isAr={isAr}
        type="danger"
      />
    </div>
  );
};

export default React.memo(Employees);
