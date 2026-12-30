import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { generateId } from '../../utils';
import { toast } from 'sonner';
import { FullPageModal } from '../common/FullPageModal';

interface AnnualHolidayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AnnualHolidayModal: React.FC<AnnualHolidayModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const [newAnnualHoliday, setNewAnnualHoliday] = React.useState({ name: '', date: '' });

  if (!isOpen) return null;

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-sm overflow-hidden">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: -20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: -20 }}
        className="neu-flat w-full rounded-[40px] p-8 bg-white h-full overflow-hidden"
      >
        <h2 className="text-xl font-black text-gray-700 mb-6">{t('addHoliday')}</h2>
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('holidayName')}</label>
            <input
              className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
              value={newAnnualHoliday.name}
              onChange={e => setNewAnnualHoliday({...newAnnualHoliday, name: e.target.value})}
              placeholder={t('holidayName')}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('holidayDate')}</label>
            <input
              type="date"
              className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
              value={newAnnualHoliday.date}
              onChange={e => setNewAnnualHoliday({...newAnnualHoliday, date: e.target.value})}
            />
          </div>
          <div className="flex gap-3 pt-4">
            <button
              onClick={onClose}
              className="flex-1 p-4 neu-button rounded-2xl text-gray-500 font-black text-sm"
            >
              {t('cancel')}
            </button>
            <button
              onClick={() => {
                if (!newAnnualHoliday.name || !newAnnualHoliday.date) return;
                const updated = [...(settings.annualHolidays || []), { ...newAnnualHoliday, id: generateId() }];
                updateSettings({ annualHolidays: updated });
                setNewAnnualHoliday({ name: '', date: '' });
                onClose();
                toast.success(t('holidayAdded'));
              }}
              className="flex-1 p-4 neu-button rounded-2xl text-orange-600 font-black text-sm"
            >
              {t('add')}
            </button>
          </div>
        </div>
      </motion.div>
    </FullPageModal>
  );
};

export default AnnualHolidayModal;
