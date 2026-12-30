import React from 'react';
import { compressImageToDataUrl } from '../../utils/imageCompression';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useApp } from '../../AppContext';
import { dbService } from '../../dbService';
import { generateId } from '../../utils';
import { Section } from '../../types';
import { 
  LayoutGrid, Box, Hammer, Truck, Database, 
  Users, ShieldCheck, Camera, Mail, Plus, RefreshCw,
  Save, X, CheckCircle2, Image as ImageIcon, Upload
} from 'lucide-react';
import { FullPageModal } from '../common/FullPageModal';
interface SectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingSection: Partial<Section> | null;
  setEditingSection: (section: Partial<Section> | null) => void;
  refreshSections: () => Promise<void>;
}

const SectionModal: React.FC<SectionModalProps> = ({ 
  isOpen, 
  onClose, 
  editingSection, 
  setEditingSection,
  refreshSections 
}) => {
  const { t } = useTranslation();
  const { saveSection, settings, setIsTitleBarHidden, setIsFiltersBarHidden, setIsFullScreenView } = useApp();
  const isAr = settings.language === 'ar';

  React.useEffect(() => {
    if (isOpen) {
      setIsTitleBarHidden(true);
      setIsFiltersBarHidden(true);
      setIsFullScreenView(true);
    } else {
      setIsTitleBarHidden(false);
      setIsFiltersBarHidden(false);
      setIsFullScreenView(false);
    }
    return () => {
      setIsTitleBarHidden(false);
      setIsFiltersBarHidden(false);
      setIsFullScreenView(false);
    };
  }, [isOpen, setIsTitleBarHidden, setIsFiltersBarHidden, setIsFullScreenView]);

  if (!isOpen) return null;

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

  const handleAddMachine = () => {
    const newMachine = {
      id: generateId(),
      name: '',
      type: '',
      status: 'working' as const,
      operatingCostPerHour: 0,
      productionCapacity: '',
      receiptDate: new Date().toISOString().split('T')[0],
      operationDate: new Date().toISOString().split('T')[0]
    };
    setEditingSection({
      ...editingSection,
      machines: [...(editingSection?.machines || []), newMachine]
    });
  };

  const handleUpdateMachine = (machineId: string, updates: any) => {
    const updatedMachines = (editingSection?.machines || []).map(m => 
      m.id === machineId ? { ...m, ...updates } : m
    );
    setEditingSection({ ...editingSection, machines: updatedMachines });
  };

  const handleRemoveMachine = (machineId: string) => {
    const updatedMachines = (editingSection?.machines || []).filter(m => m.id !== machineId);
    setEditingSection({ ...editingSection, machines: updatedMachines });
  };

  const handleSectionImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      window.alert(isAr ? 'يرجى اختيار ملف صورة صالح.' : 'Please select a valid image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      window.alert(isAr ? 'حجم الصورة يجب ألا يتجاوز 10 ميجابايت.' : 'The image must be smaller than 10 MB.');
      return;
    }

    try {
      const imageUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error || new Error('Could not read section image'));
        reader.onload = () => {
          if (typeof reader.result !== 'string') {
            reject(new Error('Invalid section image'));
            return;
          }
          const image = new Image();
          image.onerror = () => reject(new Error('Could not decode section image'));
          image.onload = () => {
            const scale = Math.min(1, 512 / Math.max(image.width, image.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));
            const context = canvas.getContext('2d');
            if (!context) {
              reject(new Error('Could not process section image'));
              return;
            }
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          image.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
      setEditingSection({ ...editingSection, image: imageUrl });
    } catch (error) {
      console.error('Failed to process section image:', error);
      window.alert(isAr ? 'تعذر تحميل الصورة. يرجى المحاولة بصورة أخرى.' : 'Could not load the image. Please try another image.');
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSection?.nameAr && !editingSection?.nameEn) return;

    const sectionToSave: Section = {
      ...editingSection,
      id: editingSection.id || generateId(),
      name: editingSection.nameAr || editingSection.nameEn || '',
      nameAr: editingSection.nameAr || '',
      nameEn: editingSection.nameEn || '',
      icon: editingSection.icon || 'LayoutGrid',
      image: editingSection.image,
      username: editingSection.username || '',
      password: editingSection.password || '',
      operatingCostPerHour: (editingSection.machines || []).reduce((sum, m) => sum + (m.operatingCostPerHour || 0), 0),
      managerEmail: editingSection.managerEmail || '',
      managerName: editingSection.managerName || '',
      machines: editingSection.machines || []
    };

    await saveSection(sectionToSave);
    await refreshSections();
    onClose();
    setEditingSection(null);
  };

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-5xl overflow-hidden">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="w-full h-full p-10 bg-[#f0f2f5] overflow-y-auto"
      >
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-10">
            <h2 className="text-4xl font-black text-gray-700">{t('sectionSettings')}</h2>
            <button 
              type="button" 
              onClick={onClose}
              className="w-12 h-12 rounded-2xl neu-button flex items-center justify-center text-gray-400 hover:text-red-500 transition-all"
            >
              <X size={24} />
            </button>
          </div>

          <form onSubmit={handleSaveSection} className="space-y-10">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('sectionNameAr')}</label>
                <input
                  autoFocus
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                  value={editingSection?.nameAr || ''}
                  onChange={(e) => setEditingSection({...editingSection, nameAr: e.target.value})}
                  placeholder={t('sectionNameAr')}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('sectionNameEn')}</label>
                <input
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                  value={editingSection?.nameEn || ''}
                  onChange={(e) => setEditingSection({...editingSection, nameEn: e.target.value})}
                  placeholder={t('sectionNameEn')}
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-2">
                <Plus size={12} className="text-blue-500" />
                {t('operatingCostPerHour')} ({t('calculated')})
              </label>
              <input
                type="number"
                className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-400 border-none text-sm bg-gray-50/50"
                value={(editingSection?.machines || []).reduce((sum, m) => sum + (m.operatingCostPerHour || 0), 0)}
                readOnly
                placeholder="0.00"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('managerName')}</label>
                <input
                  type="text"
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                  value={editingSection?.managerName || ''}
                  onChange={(e) => setEditingSection({...editingSection, managerName: e.target.value})}
                  placeholder={t('managerName')}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('managerEmail')}</label>
                <input
                  type="email"
                  className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none text-sm"
                  value={editingSection?.managerEmail || ''}
                  onChange={(e) => setEditingSection({...editingSection, managerEmail: e.target.value})}
                  placeholder="zanounsystems@gmail.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('icon')}</label>
              <div className="grid grid-cols-6 gap-2">
                {icons.map(i => (
                  <button
                    key={i.name}
                    type="button"
                    onClick={() => setEditingSection({...editingSection, icon: i.name})}
                    className={`p-2.5 rounded-xl flex items-center justify-center transition-all ${
                      editingSection?.icon === i.name ? 'neu-inset text-blue-500 scale-95' : 'neu-button text-gray-400'
                    }`}
                  >
                    {i.icon}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">
                {isAr ? 'صورة بطاقة القسم' : 'Section card image'}
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-inner">
                  {editingSection?.image ? (
                    <img src={editingSection.image} alt={isAr ? 'معاينة صورة القسم' : 'Section image preview'} className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon size={28} className="text-blue-300" />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="neu-button inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-3 text-sm font-black text-blue-600">
                    <Upload size={16} />
                    {editingSection?.image
                      ? (isAr ? 'تغيير الصورة' : 'Change image')
                      : (isAr ? 'إضافة صورة' : 'Add image')}
                    <input type="file" accept="image/*" className="hidden" onChange={handleSectionImageChange} />
                  </label>
                  {editingSection?.image && (
                    <button
                      type="button"
                      onClick={() => setEditingSection({ ...editingSection, image: undefined })}
                      className="neu-button rounded-xl px-4 py-3 text-sm font-black text-red-500"
                    >
                      {isAr ? 'حذف الصورة' : 'Remove image'}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[10px] font-bold text-gray-400">
                {isAr ? 'ستظهر الصورة في مربع بطاقة القسم. يتم تصغيرها تلقائياً لتقليل مساحة التخزين.' : 'The image appears in the section card square and is resized to reduce storage.'}
              </p>
            </div>

            {/* Machines Management */}
            <div className="space-y-3 pt-4 border-t border-gray-100">
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-black text-gray-700 uppercase tracking-widest flex items-center gap-2">
                  <Plus size={14} className="text-purple-500" />
                  {t('machines')}
                </label>
                <button 
                  type="button"
                  onClick={handleAddMachine}
                  className="neu-button p-1.5 rounded-lg text-purple-600 flex items-center gap-1 font-black text-[8px]"
                >
                  <Plus size={10} /> {t('addMachine')}
                </button>
              </div>

              <div className="space-y-3 max-h-[250px] overflow-y-auto pr-1 custom-scrollbar">
                {(editingSection?.machines || []).map((machine) => (
                  <div key={machine.id} className="neu-inset p-4 rounded-2xl space-y-3 relative group">
                    <button 
                      type="button"
                      onClick={() => handleRemoveMachine(machine.id)}
                      className="absolute top-2 left-2 p-1.5 neu-button rounded-lg text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X size={10} />
                    </button>

                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('openMachineModal', { detail: { ...machine, sectionId: editingSection?.id } }))}
                      className="absolute top-2 right-2 p-1.5 neu-button rounded-lg text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      {t('details') || 'Details'}
                    </button>

                    <div className="grid grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <label className="text-[8px] font-black text-gray-400 uppercase">{t('image')}</label>
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-10 rounded-lg neu-inset flex items-center justify-center overflow-hidden bg-gray-50 shrink-0">
                            {machine.image ? (
                              <img src={machine.image} alt="Machine" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            ) : (
                              <ImageIcon size={16} className="text-gray-300" />
                            )}
                          </div>
                          <label className="flex-1 h-10 neu-button rounded-xl flex items-center justify-center cursor-pointer hover:bg-blue-50 transition-all">
                            <Upload size={14} className="text-blue-500" />
                            <input 
                              type="file" 
                              className="hidden" 
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  compressImageToDataUrl(file)
                                    .then(image => handleUpdateMachine(machine.id, { image }))
                                    .catch(() => undefined);
                                }
                              }}
                            />
                          </label>
                          {machine.image && (
                            <button 
                              type="button"
                              onClick={() => handleUpdateMachine(machine.id, { image: '' })}
                              className="w-10 h-10 neu-button rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 transition-all"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-black text-gray-400 uppercase">{t('machineName')}</label>
                        <input 
                          className="w-full p-2 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                          value={machine.name}
                          onChange={(e) => handleUpdateMachine(machine.id, { name: e.target.value })}
                          placeholder={t('machineName')}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-black text-gray-400 uppercase">{t('type')}</label>
                        <input 
                          className="w-full p-2 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                          value={machine.type}
                          onChange={(e) => handleUpdateMachine(machine.id, { type: e.target.value })}
                          placeholder={t('type')}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-black text-gray-400 uppercase">{t('operatingCostPerHour')}</label>
                        <input 
                          type="number"
                          className="w-full p-2 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                          value={machine.operatingCostPerHour || ''}
                          onChange={(e) => handleUpdateMachine(machine.id, { operatingCostPerHour: Number(e.target.value) })}
                          placeholder="0.00"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[8px] font-black text-gray-400 uppercase">{t('status')}</label>
                        <div className="flex gap-2">
                          <button 
                            type="button"
                            onClick={() => handleUpdateMachine(machine.id, { status: 'working' })}
                            className={`flex-1 p-2 rounded-xl font-black text-[8px] flex items-center justify-center gap-1 transition-all ${machine.status === 'working' ? 'neu-inset text-emerald-600' : 'neu-button text-gray-400'}`}
                          >
                            {t('working')}
                          </button>
                          <button 
                            type="button"
                            onClick={() => handleUpdateMachine(machine.id, { status: 'not_working' })}
                            className={`flex-1 p-2 rounded-xl font-black text-[8px] flex items-center justify-center gap-1 transition-all ${machine.status === 'not_working' ? 'neu-inset text-red-600' : 'neu-button text-gray-400'}`}
                          >
                            {t('down')}
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-black text-gray-400 uppercase">{t('capacity')}</label>
                        <input 
                          className="w-full p-2 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                          value={machine.productionCapacity}
                          onChange={(e) => handleUpdateMachine(machine.id, { productionCapacity: e.target.value })}
                          placeholder="50m/hr"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex gap-6 pt-10 border-t border-gray-200">
            <button type="submit" className="flex-1 p-6 neu-button rounded-3xl text-blue-600 font-black text-2xl flex items-center justify-center gap-3 active:scale-95 transition-all">
              <CheckCircle2 size={24} /> {t('save')}
            </button>
            <button type="button" onClick={onClose} className="flex-1 p-6 neu-button rounded-3xl text-gray-400 font-black text-2xl active:scale-95 transition-all">
              {t('cancel')}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  </FullPageModal>
);
};

export default SectionModal;
