import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Users, Plus, Trash2, UserPlus } from 'lucide-react';
import ManagerCard from './ManagerCard';
import { generateId } from '../../utils';
import { toast } from 'sonner';

const ManagersSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';

  const handleAddCustomManager = () => {
    const newManager = {
      id: generateId(),
      name: '',
      role: '',
      email: '',
      phone: ''
    };
    updateSettings({ customManagers: [...(settings.customManagers || []), newManager] });
    toast.success(t('managerAdded'));
  };

  const handleRemoveCustomManager = (id: string) => {
    updateSettings({ customManagers: settings.customManagers?.filter(m => m.id !== id) });
    toast.success(t('managerRemoved'));
  };

  const handleUpdateCustomManager = (id: string, updates: any) => {
    updateSettings({
      customManagers: settings.customManagers?.map(m => m.id === id ? { ...m, ...updates } : m)
    });
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="flex items-center gap-3 text-indigo-600">
          <Users size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('managers')}</h2>
        </div>
        <button 
          onClick={handleAddCustomManager}
          className="p-2 neu-button rounded-xl text-indigo-600 font-black text-[10px] flex items-center gap-2"
        >
          <UserPlus size={14} /> {t('addManager')}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <ManagerCard 
          title={t('generalManager')}
          name={settings.generalManagerName}
          email={settings.generalManagerEmail}
          phone={settings.generalManagerPhone}
          onNameChange={(val) => updateSettings({ generalManagerName: val })}
          onEmailChange={(val) => updateSettings({ generalManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ generalManagerPhone: val })}
        />
        <ManagerCard 
          title={t('executiveManager')}
          name={settings.executiveManagerName}
          email={settings.executiveManagerEmail}
          phone={settings.executiveManagerPhone}
          onNameChange={(val) => updateSettings({ executiveManagerName: val })}
          onEmailChange={(val) => updateSettings({ executiveManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ executiveManagerPhone: val })}
        />
        <ManagerCard 
          title={t('planningManager')}
          name={settings.planningManagerName}
          email={settings.planningManagerEmail}
          phone={settings.planningManagerPhone}
          onNameChange={(val) => updateSettings({ planningManagerName: val })}
          onEmailChange={(val) => updateSettings({ planningManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ planningManagerPhone: val })}
        />
        <ManagerCard 
          title={t('financialManager')}
          name={settings.financialManagerName}
          email={settings.financialManagerEmail}
          phone={settings.financialManagerPhone}
          onNameChange={(val) => updateSettings({ financialManagerName: val })}
          onEmailChange={(val) => updateSettings({ financialManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ financialManagerPhone: val })}
        />
        <ManagerCard 
          title={t('accountsManager')}
          name={settings.accountsManagerName}
          email={settings.accountsManagerEmail}
          phone={settings.accountsManagerPhone}
          onNameChange={(val) => updateSettings({ accountsManagerName: val })}
          onEmailChange={(val) => updateSettings({ accountsManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ accountsManagerPhone: val })}
        />
        <ManagerCard 
          title={t('costAccountant')}
          name={settings.costAccountantName}
          email={settings.costAccountantEmail}
          phone={settings.costAccountantPhone}
          onNameChange={(val) => updateSettings({ costAccountantName: val })}
          onEmailChange={(val) => updateSettings({ costAccountantEmail: val })}
          onPhoneChange={(val) => updateSettings({ costAccountantPhone: val })}
        />
        <ManagerCard 
          title={t('purchasingManager')}
          name={settings.purchasingManagerName}
          email={settings.purchasingManagerEmail}
          phone={settings.purchasingManagerPhone}
          onNameChange={(val) => updateSettings({ purchasingManagerName: val })}
          onEmailChange={(val) => updateSettings({ purchasingManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ purchasingManagerPhone: val })}
        />
        <ManagerCard 
          title={isAr ? 'مدير الإنتاج' : 'Production Manager'}
          name={settings.productionManagerName}
          email={settings.productionManagerEmail || ''}
          phone={settings.productionManagerPhone || ''}
          onNameChange={(val) => updateSettings({ productionManagerName: val })}
          onEmailChange={(val) => updateSettings({ productionManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ productionManagerPhone: val })}
        />
        <ManagerCard 
          title={t('warehouseManager')}
          name={settings.warehouseManagerName}
          email={settings.warehouseManagerEmail}
          phone={settings.warehouseManagerPhone}
          onNameChange={(val) => updateSettings({ warehouseManagerName: val })}
          onEmailChange={(val) => updateSettings({ warehouseManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ warehouseManagerPhone: val })}
        />
        <ManagerCard 
          title={t('salesManager')}
          name={settings.salesManagerName}
          email={settings.salesManagerEmail}
          phone={settings.salesManagerPhone}
          onNameChange={(val) => updateSettings({ salesManagerName: val })}
          onEmailChange={(val) => updateSettings({ salesManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ salesManagerPhone: val })}
        />
        <ManagerCard 
          title={isAr ? 'مدير الصيانة' : 'Maintenance Manager'}
          name={settings.maintenanceManagerName}
          email={settings.maintenanceManagerEmail}
          phone={settings.maintenanceManagerPhone}
          onNameChange={(val) => updateSettings({ maintenanceManagerName: val })}
          onEmailChange={(val) => updateSettings({ maintenanceManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ maintenanceManagerPhone: val })}
        />
        <ManagerCard 
          title={t('hrManager')}
          name={settings.hrManagerName}
          email={settings.hrManagerEmail}
          phone={settings.hrManagerPhone}
          onNameChange={(val) => updateSettings({ hrManagerName: val })}
          onEmailChange={(val) => updateSettings({ hrManagerEmail: val })}
          onPhoneChange={(val) => updateSettings({ hrManagerPhone: val })}
        />

        {settings.customManagers?.map((manager) => (
          <div key={manager.id} className="relative group">
            <ManagerCard 
              title={manager.role || t('customManager')}
              name={manager.name}
              email={manager.email}
              phone={manager.phone}
              onNameChange={(val) => handleUpdateCustomManager(manager.id, { name: val })}
              onEmailChange={(val) => handleUpdateCustomManager(manager.id, { email: val })}
              onPhoneChange={(val) => handleUpdateCustomManager(manager.id, { phone: val })}
              iconColor="text-emerald-500"
            />
            <div className="absolute top-4 right-4 space-y-2">
              <button 
                onClick={() => handleRemoveCustomManager(manager.id)}
                className="p-2 neu-button rounded-xl text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 size={12} />
              </button>
            </div>
            <div className="px-5 pb-4">
              <input 
                type="text"
                className="w-full p-2 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                value={manager.role}
                onChange={(e) => handleUpdateCustomManager(manager.id, { role: e.target.value })}
                placeholder={t('managerRole')}
              />
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
};

export default ManagersSettingsTab;
