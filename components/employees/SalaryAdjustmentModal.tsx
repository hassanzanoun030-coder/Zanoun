import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TrendingUp, Save, X, Calendar, FileText, DollarSign } from 'lucide-react';
import { Employee, SalaryAdjustment } from '../../types';
import { useTranslation } from 'react-i18next';
import { FullPageModal } from '../common/FullPageModal';
import { getEmployeeSalaryForDate } from '../../src/utils/salaryUtils';

interface SalaryAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  onSave: (empId: string, adjustment: SalaryAdjustment) => void;
  isAr: boolean;
}

const SalaryAdjustmentModal: React.FC<SalaryAdjustmentModalProps> = ({
  isOpen,
  onClose,
  employee,
  onSave,
  isAr
}) => {
  const { t } = useTranslation();
  const [newSalary, setNewSalary] = useState<number>(employee?.salary || 0);
  const [reason, setReason] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);

  React.useEffect(() => {
    if (employee) {
      setNewSalary(employee.salary);
      setReason('');
      setDate(new Date().toISOString().split('T')[0]);
    }
  }, [employee]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;

    const adjustment: SalaryAdjustment = {
      date,
      oldSalary: getEmployeeSalaryForDate(employee, date),
      newSalary,
      reason
    };

    onSave(employee.id, adjustment);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-md overflow-hidden min-h-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="w-full bg-white rounded-[40px] shadow-2xl overflow-hidden"
            dir={isAr ? 'rtl' : 'ltr'}
          >
            <div className="p-8 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-gray-700 flex items-center gap-3">
                  <TrendingUp className="text-emerald-500" />
                  {t('salaryAdjustment')}
                </h2>
                <button 
                  onClick={onClose}
                  className="p-2 neu-button rounded-xl text-gray-400 hover:text-red-500 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {employee && (
                <div className="p-4 neu-inset rounded-2xl bg-gray-50/50">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{t('employee')}</p>
                  <p className="font-black text-gray-700">{employee.name}</p>
                  <p className="text-xs font-bold text-gray-400">{employee.position}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                    <Calendar size={12} />
                    {t('adjustmentDate')}
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full p-3 neu-inset rounded-xl outline-none font-bold text-sm border-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2 opacity-60">
                    <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                      <DollarSign size={12} />
                      {t('oldSalary')}
                    </label>
                    <div className="w-full p-3 neu-inset rounded-xl font-bold text-sm text-gray-500 bg-gray-100/50">
                      {employee ? getEmployeeSalaryForDate(employee, date) : 0}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                      <DollarSign size={12} />
                      {t('newSalary')}
                    </label>
                    <input
                      type="number"
                      required
                      value={newSalary}
                      onChange={(e) => setNewSalary(Number(e.target.value))}
                      className="w-full p-3 neu-inset rounded-xl outline-none font-bold text-sm text-emerald-600 border-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                    <FileText size={12} />
                    {t('adjustmentReason')}
                  </label>
                  <textarea
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('adjustmentReason')}
                    className="w-full p-3 neu-inset rounded-xl outline-none font-bold text-sm border-none min-h-[100px] resize-none"
                  />
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    type="submit"
                    className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-lg active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Save size={20} />
                    {t('save')}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 p-4 neu-button rounded-2xl text-gray-400 font-black text-lg active:scale-95 transition-all"
                  >
                    {t('cancel')}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default SalaryAdjustmentModal;
