import React from 'react';
import { Employee, AttendanceRecord } from '@root/types';
import { useApp } from '@/AppContext';
import { soundService } from '@services/soundService';
import { useArrowNavigation } from '@/hooks/useArrowNavigation';

interface AttendanceTableProps {
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
}

const AttendanceTable: React.FC<AttendanceTableProps> = ({
  employees,
  attendanceRecords,
}) => {
  const { isAr } = useApp();

  // تم تفعيل التنقل بالأسهم باستخدام الـ Hook بعد تصحيح مساره
  const tableRef = React.useRef<HTMLTableElement>(null);
  useArrowNavigation(tableRef);

  return (
    <div className="overflow-x-auto neu-inset rounded-2xl bg-white p-1">
      <table ref={tableRef} className="w-full text-right border-collapse" dir={isAr ? 'rtl' : 'ltr'}>
        <thead>
          <tr className="bg-gray-100/50">
            <th className="p-3 border-b font-black text-gray-500 uppercase text-xs">{isAr ? 'الموظف' : 'Employee'}</th>
            <th className="p-3 border-b font-black text-gray-500 uppercase text-xs">{isAr ? 'القسم' : 'Department'}</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((emp) => (
            <tr key={emp.id} className="hover:bg-blue-50/50 transition-colors">
              <td className="p-3 border-b text-sm font-bold text-gray-700">{emp.name}</td>
              <td className="p-3 border-b text-sm text-gray-500">{emp.sectionId ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default AttendanceTable;
