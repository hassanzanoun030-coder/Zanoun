import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Section } from '../../types';
import { pdfService } from '../../services/pdfService';
import { useApp } from '../../AppContext';
import { 
  LayoutGrid, Box, Hammer, Truck, Database, 
  Users, ShieldCheck, Camera, Mail, Plus, RefreshCw,
  X, FileText, Download, Cpu, Activity, CheckCircle, XCircle,
  Image as ImageIcon
} from 'lucide-react';
import { FullPageModal } from '../common/FullPageModal';

interface SectionInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  section: Section | null;
}

const SectionInfoModal: React.FC<SectionInfoModalProps> = ({ 
  isOpen, 
  onClose, 
  section 
}) => {
  const { t } = useTranslation();
  const { user } = useApp();
  const reportRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !section) return null;

  const icons = [
    { name: 'Box', icon: <Box size={16} /> },
    { name: 'Hammer', icon: <Hammer size={16} /> },
    { name: 'Truck', icon: <Truck size={16} /> },
    { name: 'LayoutGrid', icon: <LayoutGrid size={16} /> },
    { name: 'Database', icon: <Database size={16} /> },
    { name: 'Users', icon: <Users size={16} /> },
    { name: 'ShieldCheck', icon: <ShieldCheck size={16} /> },
    { name: 'Camera', icon: <Camera size={16} /> },
    { name: 'Mail', icon: <Mail size={16} /> },
    { name: 'Zap', icon: <Plus size={16} /> },
    { name: 'Activity', icon: <RefreshCw size={16} /> }
  ];


  const handleExportPDF = async () => {
    if (reportRef.current) {
      await pdfService.generateFromElement(reportRef.current, `${section.name}_Report`, false, user?.username);
    }
  };

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-2xl overflow-hidden">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: -20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: -20 }}
        className="neu-flat w-full h-full rounded-[40px] p-8 overflow-y-auto max-h-[90vh] scrollbar-right bg-white"
      >
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 neu-button rounded-2xl flex items-center justify-center text-blue-600">
              {icons.find(i => i.name === section.icon)?.icon || <LayoutGrid size={24} />}
            </div>
            <div>
              <h2 className="text-2xl font-black text-gray-700">{section.name}</h2>
              <div className="flex items-center gap-4 mt-1">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">{t('sectionMachinesInfo')}</p>
                {section.managerName && (
                  <div className="flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 rounded-lg border border-blue-100">
                    <Users size={10} className="text-blue-500" />
                    <span className="text-[10px] font-black text-blue-600">{section.managerName}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleExportPDF} className="p-2.5 neu-button rounded-xl text-gray-500 hover:text-red-600">
              <FileText size={20} />
            </button>
            <button onClick={onClose} className="p-2.5 neu-button rounded-xl text-gray-400">
              <X size={20} />
            </button>
          </div>
        </div>

        <div ref={reportRef} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="neu-inset p-4 rounded-2xl text-center">
              <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{t('managerName')}</p>
              <p className="text-sm font-black text-blue-600 truncate">{section.managerName || '-'}</p>
            </div>
            <div className="neu-inset p-4 rounded-2xl text-center">
              <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{t('machinesCount')}</p>
              <p className="text-xl font-black text-blue-600">{section.machines?.length || 0}</p>
            </div>
            <div className="neu-inset p-4 rounded-2xl text-center">
              <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{t('operatingCost')}</p>
              <p className="text-xl font-black text-emerald-600">{section.operatingCostPerHour} <span className="text-[10px] text-gray-400">/ hr</span></p>
            </div>
            <div className="neu-inset p-4 rounded-2xl text-center">
              <p className="text-[10px] font-black text-gray-400 uppercase mb-1">{t('status')}</p>
              <p className="text-xl font-black text-purple-600">{section.machines?.filter(m => m.status === 'working').length || 0} / {section.machines?.length || 0}</p>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-black text-gray-700 flex items-center gap-2">
              <Cpu size={16} className="text-purple-500" />
              {t('machinesDetails')}
            </h3>
            <div className="space-y-3">
              {(section.machines || []).map(machine => (
                <div key={machine.id} className="neu-flat p-4 rounded-2xl">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden border border-gray-100 ${machine.status === 'working' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                        {machine.image ? (
                          <img src={machine.image} alt={machine.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <Cpu size={24} />
                        )}
                      </div>
                      <div>
                        <h4 className="font-black text-gray-700 text-sm">{machine.name}</h4>
                        <p className="text-[10px] font-bold text-gray-400">{machine.type}</p>
                      </div>
                    </div>
                    <div className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${machine.status === 'working' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {machine.status === 'working' ? t('working') : t('down')}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{t('operatingCost')}</p>
                      <p className="text-xs font-black text-gray-700">{machine.operatingCostPerHour} / hr</p>
                    </div>
                    <div>
                      <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{t('capacity')}</p>
                      <p className="text-xs font-black text-gray-700">{machine.productionCapacity || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{t('receiptDate')}</p>
                      <p className="text-xs font-black text-gray-700">{machine.receiptDate || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[8px] font-black text-gray-400 uppercase mb-1">{t('operationDate')}</p>
                      <p className="text-xs font-black text-gray-700">{machine.operationDate || '-'}</p>
                    </div>
                  </div>
                </div>
              ))}
              {(section.machines || []).length === 0 && (
                <div className="text-center py-10 neu-inset rounded-2xl text-gray-400 font-bold">
                  {t('noMachinesAdded')}
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </FullPageModal>
  );
};

export default SectionInfoModal;
