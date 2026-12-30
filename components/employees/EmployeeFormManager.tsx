import React from 'react';
import { Employee, Section } from '../../types';
import EmployeeModal from '../EmployeeModal';

interface EmployeeFormManagerProps {
  editingEmp: Partial<Employee> | null;
  setEditingEmp: (emp: Partial<Employee> | null) => void;
  handleSaveEmployee: (e: React.FormEvent) => Promise<void>;
  sections: Section[];
  isAr: boolean;
  onCancel: () => void;
  formViewMode: 'modern' | 'excel';
}

const EmployeeFormManager: React.FC<EmployeeFormManagerProps> = ({
  editingEmp,
  setEditingEmp,
  handleSaveEmployee,
  sections,
  isAr,
  onCancel,
  formViewMode
}) => {
  return (
    <EmployeeModal 
      showEmpModal={true}
      setShowEmpModal={onCancel}
      editingEmp={editingEmp}
      setEditingEmp={setEditingEmp}
      handleSaveEmployee={handleSaveEmployee}
      sections={sections}
      isAr={isAr}
      isInline={true}
      formViewMode={formViewMode}
    />
  );
};

export default EmployeeFormManager;
