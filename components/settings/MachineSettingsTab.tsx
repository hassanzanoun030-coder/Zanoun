import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Settings2, Plus, Edit3, Trash2, Info, Activity } from 'lucide-react';
import { toast } from 'sonner';

const MachineSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { machines, deleteMachine, confirm } = useApp();

  const handleDeleteMachine = async (id: string) => {
    const confirmed = await confirm({
      title: t('deleteMachine'),
      message: t('deleteMachineConfirm'),
      type: 'danger'
    });
    if (confirmed) {
      await deleteMachine(id);
      toast.success(t('machineDeleted'));
    }
  };

  const openMachineModal = (machine?: any) => {
    window.dispatchEvent(new CustomEvent('openMachineModal', { detail: machine }));
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-3 text-blue-600">
            <Settings2 size={24} />
            <h2 className="text-lg font-black text-gray-700">{t('machines')}</h2>
          </div>
          <button 
            onClick={() => openMachineModal()}
            className="p-2 neu-button rounded-xl text-blue-600 font-black text-[10px] flex items-center gap-2"
          >
            <Plus size={14} /> {t('addMachine')}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {machines.map(machine => (
            <div key={machine.id} className="neu-inset p-4 rounded-2xl space-y-3 group relative">
              <div className="flex justify-between items-start">
                <div className="w-10 h-10 neu-button rounded-xl flex items-center justify-center text-blue-500">
                  <Activity size={20} />
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => openMachineModal(machine)} className="p-1.5 neu-button rounded-lg text-blue-500"><Edit3 size={12} /></button>
                  <button onClick={() => handleDeleteMachine(machine.id)} className="p-1.5 neu-button rounded-lg text-red-500"><Trash2 size={12} /></button>
                </div>
              </div>
              <div>
                <h3 className="text-xs font-black text-gray-700">{machine.name}</h3>
                <p className="text-[10px] font-bold text-gray-400">{machine.type}</p>
              </div>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${
                  machine.status === 'working' ? 'bg-emerald-500' : 
                  machine.status === 'maintenance' ? 'bg-amber-500' : 'bg-red-500'
                }`} />
                <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">
                  {t(machine.status)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </motion.div>
  );
};

export default MachineSettingsTab;
