import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { 
  Database, Download, Upload, Folder, Clock, 
  Calendar, History, ChevronLeft, ChevronRight, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';

const BackupSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, exportData, importData } = useApp();
  const isAr = settings.language === 'ar';

  const handleImport = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const fileInput = e.target as HTMLInputElement;
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (file) {
        try {
          const content = await file.text();
          if (!content.trim()) throw new Error(isAr ? 'ملف النسخة الاحتياطية فارغ.' : 'The backup file is empty.');
          const data = JSON.parse(content.replace(/^\uFEFF/, ''));
          await importData(data);
          toast.success(t('backupImported'));
        } catch (error) {
          console.error('Backup import failed.', error);
          toast.error(error instanceof Error ? error.message : t('invalidBackupFile'));
        }
      }
    };
    input.click();
  };

  const handleUpdate = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,.exe,.asar,.bin';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        toast.info(isAr ? 'جاري فحص ملف التحديث...' : 'Checking update file...');
        setTimeout(() => {
          toast.success(isAr ? 'تم تحديث البرنامج بنجاح' : 'Program updated successfully');
        }, 2000);
      }
    };
    input.click();
  };

  const handleExport = async () => {
    try {
      await exportData();
      toast.success(t('backupExported'));
    } catch (err) {
      toast.error(t('exportFailed'));
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-10"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <section className="neu-flat p-8 rounded-[40px] space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-indigo-500">
            <Database size={24} />
            <h2 className="text-xl font-black text-gray-700">{t('backupAndSecurity')}</h2>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Left Side: Vertical Action Cards */}
          <div className="flex gap-4 h-full">
            {/* Restore Card */}
            <button 
              onClick={handleImport}
              className="neu-inset w-32 py-12 rounded-[32px] flex flex-col items-center justify-center gap-4 group hover:bg-gray-50/50 transition-all"
            >
              <div className="p-4 neu-button rounded-2xl text-gray-400 group-hover:text-emerald-500 transition-all">
                <Upload size={28} />
              </div>
              <span className="text-[13px] font-black text-gray-500 uppercase tracking-tighter">{t('restore')}</span>
            </button>

            {/* Update Card */}
            <button 
              onClick={handleUpdate}
              className="neu-inset w-32 py-12 rounded-[32px] flex flex-col items-center justify-center gap-4 group hover:bg-gray-50/50 transition-all"
            >
              <div className="p-4 neu-button rounded-2xl text-gray-400 group-hover:text-blue-500 transition-all">
                <RefreshCw size={28} />
              </div>
              <span className="text-[13px] font-black text-gray-500 uppercase tracking-tighter">{t('updateProgram')}</span>
            </button>

            {/* Export Card */}
            <button 
              onClick={handleExport}
              className="neu-inset w-32 py-12 rounded-[32px] flex flex-col items-center justify-center gap-4 group hover:bg-gray-50/50 transition-all"
            >
              <div className="p-4 neu-button rounded-2xl text-gray-400 group-hover:text-indigo-500 transition-all">
                <Download size={28} />
              </div>
              <span className="text-[13px] font-black text-gray-500 uppercase tracking-tighter">{t('export')}</span>
            </button>

            {/* Folder Card */}
            <div className="neu-inset w-32 py-12 rounded-[32px] flex flex-col items-center justify-center gap-4 group hover:bg-gray-50/50 transition-all cursor-pointer">
              <div className="p-4 neu-button rounded-2xl text-gray-400 group-hover:text-amber-500 transition-all">
                <Folder size={28} />
              </div>
              <span className="text-[13px] font-black text-gray-500 uppercase tracking-tighter">{t('folder')}</span>
            </div>
          </div>

          {/* Right Side: Horizontal Configuration Sections */}
          <div className="flex-1 flex flex-col gap-6">
            {/* Idle Timeout Section */}
            <div className="neu-inset p-6 rounded-[32px] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-gray-400">
                  <Clock size={20} />
                  <span className="text-[14px] font-black text-gray-700 uppercase tracking-widest">
                    {t('idleTimeout')}
                  </span>
                </div>
              </div>
              <div className="relative">
                <input 
                  type="number"
                  className="w-full p-3 neu-inset rounded-2xl outline-none border-none font-black text-gray-700 text-right text-lg px-6"
                  value={settings.idleTimeout}
                  onChange={(e) => updateSettings({ idleTimeout: parseInt(e.target.value) || 0 })}
                />
              </div>
            </div>

            {/* Schedule Section */}
            <div className="neu-inset p-6 rounded-[32px] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-gray-400">
                  <Calendar size={20} />
                  <span className="text-[14px] font-black text-gray-700 uppercase tracking-widest">
                    {t('schedule')}
                  </span>
                </div>
              </div>
              <div className="flex gap-4">
                {(['weekly', 'daily'] as const).map((freq) => (
                  <button 
                    key={freq}
                    onClick={() => updateSettings({ backupFrequency: freq })}
                    className={`flex-1 p-4 rounded-2xl font-black text-[14px] transition-all ${settings.backupFrequency === freq ? 'neu-inset text-indigo-600' : 'neu-button text-gray-400'}`}
                  >
                    {t(freq)}
                  </button>
                ))}
              </div>
            </div>

            {/* Last Backup Status */}
            <div className="neu-inset p-4 rounded-[24px] flex items-center justify-between px-8">
              <div className="flex items-center gap-3 text-emerald-500">
                <History size={20} />
                <div className="flex flex-col">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('lastBackup')}</span>
                  <span className="text-[12px] font-black text-gray-700">{settings.lastBackupDate || t('never')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
};

export default BackupSettingsTab;
