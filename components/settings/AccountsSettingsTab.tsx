import React, { useState, useMemo } from 'react';
import { useApp, useAppData } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Users, LayoutGrid, Plus, Info, Edit3, Trash2, ShieldCheck, UserPlus, Search, Filter } from 'lucide-react';
import ProfileSettings from './ProfileSettings';
import { icons } from '../../src/constants/icons';
import { toast } from 'sonner';

const AccountsSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, user, deleteSection, deleteUser, confirm, setActiveTab } = useApp();
  const { sections, users } = useAppData();
  const isAr = settings.language === 'ar';

  // State for modals (these will need to be handled by the parent or moved here)
  // For now, I'll assume the parent handles the actual modal rendering but this tab triggers them
  // Or I can move the logic here if I have access to the necessary functions
  
  const hasFullAccess = user?.permissions?.settings === 'full' || user?.role === 'hassan';

  const handleDeleteSection = async (id: string) => {
    const confirmed = await confirm({
      title: t('deleteSection'),
      message: t('deleteSectionConfirm'),
      type: 'danger'
    });
    if (confirmed) {
      await deleteSection(id);
      toast.success(t('sectionDeleted'));
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (id === user?.id) {
      toast.error(t('cannotDeleteSelf'));
      return;
    }
    const confirmed = await confirm({
      title: t('deleteUser'),
      message: t('deleteUserConfirm'),
      type: 'danger'
    });
    if (confirmed) {
      await deleteUser(id);
      toast.success(t('userDeleted'));
    }
  };

  // Helper to trigger modals in parent Settings component
  const openSectionModal = (section?: any) => {
    window.dispatchEvent(new CustomEvent('openSectionModal', { detail: section }));
  };

  const openSectionInfoModal = (section: any) => {
    window.dispatchEvent(new CustomEvent('openSectionInfoModal', { detail: section }));
  };

  const openUserModal = () => {
    setActiveTab('users-manager');
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <ProfileSettings />
      
      {hasFullAccess && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="neu-flat p-6 rounded-[32px] space-y-4">
            <div className="flex justify-between items-center border-b border-gray-100 pb-2">
              <div className="flex items-center gap-3 text-blue-500">
                <LayoutGrid size={20} />
                <h2 className="text-base font-black text-gray-700">{t('sections')}</h2>
              </div>
              <button 
                onClick={() => openSectionModal({ icon: 'LayoutGrid' })}
                className="neu-button p-2 rounded-lg text-blue-600 flex items-center gap-1 font-black text-[9px]"
              >
                <Plus size={12} /> {t('add')}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar scrollbar-right">
              {sections.map(section => (
                <div key={section.id} className="neu-inset p-2 rounded-xl space-y-1 group relative">
                  <div className="flex justify-between items-start">
                    <div className="w-6 h-6 neu-button rounded-md flex items-center justify-center text-blue-500">
                      {icons.find(i => i.name === section.icon)?.icon || <LayoutGrid size={12} />}
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => openSectionInfoModal(section)} 
                        className="p-1 neu-button rounded-md text-emerald-500"
                        title={t('sectionInfo')}
                      >
                        <Info size={10} />
                      </button>
                      <button onClick={() => openSectionModal(section)} className="p-1 neu-button rounded-md text-blue-500"><Edit3 size={10} /></button>
                      <button onClick={() => handleDeleteSection(section.id)} className="p-1 neu-button rounded-md text-red-500"><Trash2 size={10} /></button>
                    </div>
                  </div>
                  <h3 className="text-[9px] font-black text-gray-700 truncate">{section.name}</h3>
                </div>
              ))}
            </div>
          </section>

          <section className="neu-flat p-6 rounded-[32px] space-y-4 flex flex-col justify-center text-center">
            <div className="flex items-center gap-3 text-blue-600 border-b border-gray-100 pb-2 mb-2">
              <ShieldCheck size={20} />
              <h2 className="text-base font-black text-gray-700">{t('users')}</h2>
            </div>
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full neu-inset flex items-center justify-center text-blue-500 shadow-md">
                <Users size={24} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-black text-gray-700">{users.length} {t('users')}</p>
                <p className="text-[10px] font-bold text-gray-400">{t('manageUsersDesc')}</p>
              </div>
              <button 
                onClick={() => openUserModal()}
                className="neu-button px-6 py-2.5 rounded-xl text-blue-600 font-black text-[10px] flex items-center gap-2"
              >
                <UserPlus size={14} /> {t('manageUsers')}
              </button>
            </div>
          </section>
        </div>
      )}
    </motion.div>
  );
};

export default AccountsSettingsTab;
