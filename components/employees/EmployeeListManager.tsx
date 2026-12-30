import React from 'react';
import { useTranslation } from 'react-i18next';
import { Employee, AttendanceRecord, AppSettings } from '../../types';
import EmployeeGrid from './EmployeeGrid';
import EmployeeTable from './EmployeeTable';

interface EmployeeListManagerProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  isAr: boolean;
  settings: AppSettings;
  viewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon';
  onEdit: (emp: Employee) => void;
  onDelete: (id: string) => void;
  onReport: (emp: Employee) => void;
  onAdjustSalary: (emp: Employee) => void;
}

const EmployeeListManager: React.FC<EmployeeListManagerProps> = ({
  employees,
  attendance,
  isAr,
  settings,
  viewMode,
  onEdit,
  onDelete,
  onReport,
  onAdjustSalary
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8 employees-fullwidth">
      {viewMode !== 'table' ? (
        <EmployeeGrid 
          isAr={isAr}
          employees={employees}
          attendance={attendance}
          currency={settings.currency}
          onEdit={onEdit}
          onDelete={onDelete}
          onReport={onReport}
          onAdjustSalary={onAdjustSalary}
          viewMode={viewMode}
        />
      ) : (
        <EmployeeTable 
          isAr={isAr}
          employees={employees}
          attendance={attendance}
          currency={settings.currency}
          onEdit={onEdit}
          onDelete={onDelete}
          onReport={onReport}
          onAdjustSalary={onAdjustSalary}
        />
      )}
      
      {employees.length === 0 && (
        <div className="py-20 text-center text-gray-400 font-black uppercase italic opacity-40">
          {t('noEmployeesFound')}
        </div>
      )}
    </div>
  );
};

export default EmployeeListManager;
