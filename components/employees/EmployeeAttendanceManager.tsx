import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Employee, AttendanceRecord, AppSettings } from '../../types';
import { dbService } from '../../dbService';
import { soundService } from '../../soundService';
import { generateId } from '../../utils';
import AttendanceTable from '../AttendanceTable';

import { CalendarClock } from 'lucide-react';
import { motion } from 'framer-motion';

interface EmployeeAttendanceManagerProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  attendanceDate: string;
  isAr: boolean;
  dailyAttendance: Record<string, { 
    status: AttendanceRecord['status'], 
    overtime: number, 
    hours?: number,
    overtimeStartTime?: string,
    overtimeEndTime?: string,
    isHoliday?: boolean
  }>;
  setDailyAttendance: React.Dispatch<React.SetStateAction<Record<string, { 
    status: AttendanceRecord['status'], 
    overtime: number, 
    hours?: number,
    overtimeStartTime?: string,
    overtimeEndTime?: string,
    isHoliday?: boolean
  }>>>;
  isHoliday?: boolean;
  onSaveAttendance: () => void;
  hasUnsavedChanges: boolean;
}

const EmployeeAttendanceManager: React.FC<EmployeeAttendanceManagerProps> = ({
  employees,
  isAr,
  dailyAttendance,
  setDailyAttendance,
  attendance,
  attendanceDate,
  isHoliday,
  onSaveAttendance,
  hasUnsavedChanges
}) => {
  return (
    <div className="space-y-4 employees-fullwidth">
      {isHoliday && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="neu-flat p-4 rounded-2xl bg-blue-50/50 border border-blue-100 flex items-center gap-3 text-blue-600"
        >
          <div className="p-2 bg-blue-100 rounded-xl">
            <CalendarClock size={20} />
          </div>
          <div>
            <p className="text-sm font-black">
              {isAr ? 'هذا اليوم هو يوم عطلة رسمية أو أسبوعية' : 'This day is an official or weekly holiday'}
            </p>
            <p className="text-[10px] font-bold opacity-70">
              {isAr ? 'يتم احتساب الحضور تلقائياً لجميع الموظفين' : 'Attendance is automatically calculated for all employees'}
            </p>
          </div>
        </motion.div>
      )}
      <AttendanceTable 
        employees={employees}
        dailyAttendance={dailyAttendance}
        setDailyAttendance={setDailyAttendance}
        isAr={isAr}
        isHoliday={isHoliday}
        onSaveAttendance={onSaveAttendance}
        hasUnsavedChanges={hasUnsavedChanges}
      />
    </div>
  );
};

export default React.memo(EmployeeAttendanceManager);
