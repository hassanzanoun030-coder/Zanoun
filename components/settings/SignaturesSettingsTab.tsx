import React, { useRef } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { PenTool, Upload, Trash2, Camera } from 'lucide-react';
import { toast } from 'sonner';

const SignaturesSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';

  const managers = [
    { key: 'generalManagerSignature', title: t('generalManager'), name: settings.generalManagerName },
    { key: 'executiveManagerSignature', title: t('executiveManager'), name: settings.executiveManagerName },
    { key: 'planningManagerSignature', title: t('planningManager'), name: settings.planningManagerName },
    { key: 'financialManagerSignature', title: t('financialManager'), name: settings.financialManagerName },
    { key: 'accountsManagerSignature', title: t('accountsManager'), name: settings.accountsManagerName },
    { key: 'costAccountantSignature', title: t('costAccountant'), name: settings.costAccountantName },
    { key: 'purchasingManagerSignature', title: t('purchasingManager'), name: settings.purchasingManagerName },
    { key: 'productionManagerSignature', title: isAr ? 'مدير الإنتاج' : 'Production Manager', name: settings.productionManagerName || '' },
    { key: 'warehouseManagerSignature', title: t('warehouseManager'), name: settings.warehouseManagerName },
    { key: 'salesManagerSignature', title: t('salesManager'), name: settings.salesManagerName },
    { key: 'maintenanceManagerSignature', title: isAr ? 'مدير الصيانة' : 'Maintenance Manager', name: settings.maintenanceManagerName },
    { key: 'hrManagerSignature', title: t('hrManager'), name: settings.hrManagerName },
  ];

  const handleSignatureUpload = (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      updateSettings({ [key]: base64 });
      toast.success(t('signatureUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const handleCustomSignatureUpload = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      const updatedCustomManagers = settings.customManagers?.map(m => 
        m.id === id ? { ...m, signature: base64 } : m
      );
      updateSettings({ customManagers: updatedCustomManagers });
      toast.success(t('signatureUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const SignatureBox = ({ title, name, value, onUpload, onRemove }: any) => (
    <div className="neu-flat p-5 rounded-[28px] space-y-4">
      <div className="flex flex-col gap-1 border-b border-gray-100 pb-2">
        <div className="flex items-center gap-2 text-indigo-500">
          <PenTool size={16} />
          <h3 className="text-[11px] font-black text-gray-700 uppercase tracking-wider">{title}</h3>
        </div>
        {name && <p className="text-[10px] font-bold text-indigo-600 px-6">{name}</p>}
      </div>
      <div className="flex flex-col items-center gap-4">
        <div className="w-full h-32 neu-inset rounded-2xl overflow-hidden p-2 relative group">
          {value ? (
            <>
              <img src={value} alt={title} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={onRemove} className="p-2 neu-button rounded-xl text-rose-500"><Trash2 size={16} /></button>
              </div>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-gray-300 gap-2">
              <PenTool size={32} />
              <span className="text-[9px] font-black uppercase tracking-widest">{t('noSignature')}</span>
            </div>
          )}
        </div>
        <button 
          onClick={onUpload}
          className="w-full p-2.5 neu-button rounded-xl text-indigo-600 font-black text-[10px] flex items-center justify-center gap-2 transition-all"
        >
          <Upload size={14} /> {t('uploadSignature')}
        </button>
      </div>
    </div>
  );

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {managers.map((mgr) => (
          <React.Fragment key={mgr.key}>
            <SignatureBox 
              title={mgr.title}
              name={mgr.name}
              value={(settings as any)[mgr.key]}
              onUpload={() => document.getElementById(`sig-${mgr.key}`)?.click()}
              onRemove={() => updateSettings({ [mgr.key]: '' })}
            />
            <input id={`sig-${mgr.key}`} type="file" className="hidden" accept="image/*" onChange={(e) => handleSignatureUpload(mgr.key, e)} />
          </React.Fragment>
        ))}

        {settings.customManagers?.map((manager) => (
          <React.Fragment key={manager.id}>
            <SignatureBox 
              title={manager.role || t('customManager')}
              name={manager.name}
              value={manager.signature}
              onUpload={() => document.getElementById(`sig-custom-${manager.id}`)?.click()}
              onRemove={() => {
                const updatedCustomManagers = settings.customManagers?.map(m => 
                  m.id === manager.id ? { ...m, signature: '' } : m
                );
                updateSettings({ customManagers: updatedCustomManagers });
              }}
            />
            <input id={`sig-custom-${manager.id}`} type="file" className="hidden" accept="image/*" onChange={(e) => handleCustomSignatureUpload(manager.id, e)} />
          </React.Fragment>
        ))}
      </div>
    </motion.div>
  );
};

export default SignaturesSettingsTab;
