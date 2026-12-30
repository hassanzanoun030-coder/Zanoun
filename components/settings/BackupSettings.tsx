import React, { useRef, useState, useEffect } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  Database, 
  Clock, 
  CalendarClock, 
  History, 
  Folder, 
  Download, 
  Upload 
} from 'lucide-react';
import { dbService } from '../../dbService';
import { soundService } from '../../soundService';
import { toast } from 'sonner';
import LoadingPanel from '../common/LoadingPanel';

const BackupSettings: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, confirm, setSubHeaderContent, isAr } = useApp();
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const [restoreProgress, setRestoreProgress] = useState<number | null>(null);
  const [restoreLabel, setRestoreLabel] = useState<string>('');
  const [isApplyingRestore, setIsApplyingRestore] = useState(false);

  useEffect(() => {
    if (restoreProgress === null) {
      setSubHeaderContent(null);
      return;
    }

    setSubHeaderContent(
      <div className="w-full flex flex-col gap-2 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-black text-[#702638] truncate">
            {restoreLabel || (isAr ? 'جاري استعادة النسخة الاحتياطية' : 'Restoring backup...')}
          </span>
          <span className="text-[10px] font-black text-gray-500">{restoreProgress}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#702638] to-[#D5B58C] transition-all duration-300"
            style={{ width: `${restoreProgress}%` }}
          />
        </div>
      </div>
    );

    return () => {
      if (restoreProgress === null) {
        setSubHeaderContent(null);
      }
    };
  }, [restoreProgress, restoreLabel, setSubHeaderContent, isAr]);

  const handleSelectBackupFolder = async () => {
    try {
      if (window.showDirectoryPicker) {
        const handle = await window.showDirectoryPicker();
        updateSettings({ backupPath: handle.name });
        soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      } else {
        const path = window.prompt(t('enterPreferredPath'), settings.backupPath || '');
        if (path !== null) {
          updateSettings({ backupPath: path });
          soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
        }
      }
    } catch (err) {
      console.error('Directory picker error:', err);
    }
  };

  const handleExportBackup = () => {
    const data = dbService.exportDB();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const timestamp = new Date().toISOString().split('T')[0];
    link.href = url;
    link.download = `HassanZanoun_Backup_${timestamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    updateSettings({ lastBackupDate: new Date().toLocaleString() });
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    let restoreConfirmed = false;

    reader.onloadstart = () => {
      setRestoreProgress(0);
      setRestoreLabel(isAr ? 'بدء استعادة النسخة الاحتياطية...' : 'Starting backup restore...');
    };

    reader.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        setRestoreProgress(percent);
        setRestoreLabel(isAr ? 'جاري قراءة ملف الاستعادة...' : 'Reading restore file...');
      }
    };

    reader.onload = async (event) => {
      try {
        const content = event.target?.result;
        if (typeof content !== 'string' || !content.trim()) {
          throw new Error(isAr ? 'ملف النسخة الاحتياطية فارغ أو تعذرت قراءته.' : 'The backup file is empty or could not be read.');
        }

        const confirmed = await confirm({
          title: t('restoreBackup'),
          message: t('restoreWarning'),
          type: 'warning'
        });

        if (!confirmed) {
          setRestoreProgress(null);
          return;
        }

        restoreConfirmed = true;
        setRestoreLabel(isAr ? 'جاري استعادة البيانات...' : 'Applying backup restore...');
        setRestoreProgress(null);
        setIsApplyingRestore(true);
        await dbService.importDB(content);
        toast.success(t('restoreSuccess'));
        setTimeout(() => window.location.reload(), 500);
      } catch (error) {
        console.error('Backup restore failed.', error);
        toast.error(error instanceof Error ? error.message : t('restoreFailed'));
        setIsApplyingRestore(false);
        setRestoreProgress(null);
      }
    };

    reader.onerror = () => {
      toast.error(isAr ? 'تعذرت قراءة ملف النسخة الاحتياطية.' : 'Could not read the backup file.');
      setIsApplyingRestore(false);
      setRestoreProgress(null);
    };

    reader.readAsText(file);
  };

  return (
    <>
      {isApplyingRestore && (
        <LoadingPanel
          isAr={isAr}
          title={isAr ? 'جارٍ استعادة النسخة الاحتياطية' : 'Restoring backup'}
          message={restoreLabel || (isAr ? 'يتم تطبيق البيانات المستعادة...' : 'Applying restored data...')}
        />
      )}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-600 border-b border-gray-100 pb-3">
          <Database size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('backupAndSecurity')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="neu-inset p-4 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-gray-500">
              <Clock size={16} />
              <h3 className="font-black text-[10px] uppercase tracking-widest">{t('idleTimeout')}</h3>
            </div>
            <input 
              type="number"
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={settings.idleTimeout || 0}
              onChange={(e) => updateSettings({ idleTimeout: Number(e.target.value) })}
              placeholder="0 = Disabled"
            />
          </div>

          <div className="neu-inset p-4 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-gray-500">
              <CalendarClock size={16} />
              <h3 className="font-black text-[10px] uppercase tracking-widest">{t('schedule')}</h3>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={() => updateSettings({ backupFrequency: 'daily' })}
                className={`flex-1 p-2.5 rounded-xl font-black text-[9px] transition-all ${settings.backupFrequency === 'daily' ? 'neu-inset text-indigo-600' : 'neu-button text-gray-400'}`}
              >
                {t('daily')}
              </button>
              <button 
                onClick={() => updateSettings({ backupFrequency: 'weekly' })}
                className={`flex-1 p-2.5 rounded-xl font-black text-[9px] transition-all ${settings.backupFrequency === 'weekly' ? 'neu-inset text-indigo-600' : 'neu-button text-gray-400'}`}
              >
                {t('weekly')}
              </button>
            </div>
          </div>

          <div className="neu-inset p-4 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="text-emerald-500" size={18} />
              <div>
                <p className="text-[8px] font-black text-gray-400 uppercase">{t('lastBackup')}</p>
                <p className="text-[10px] font-black text-gray-700">{settings.lastBackupDate || t('never')}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button 
            onClick={handleSelectBackupFolder}
            className="neu-button p-4 rounded-2xl flex flex-col items-center justify-center gap-2 text-blue-600 group transition-all"
          >
            <Folder size={20} />
            <span className="font-black uppercase tracking-widest text-[8px] text-center">{t('folder')}</span>
          </button>

          <button 
            onClick={handleExportBackup}
            className="neu-button p-4 rounded-2xl flex flex-col items-center justify-center gap-2 text-indigo-600 group transition-all"
          >
            <Download size={20} />
            <span className="font-black uppercase tracking-widest text-[8px] text-center">{t('export')}</span>
          </button>

          <button 
            onClick={() => backupFileInputRef.current?.click()}
            className="neu-button p-4 rounded-2xl flex flex-col items-center justify-center gap-2 text-gray-500 group transition-all"
          >
            <Upload size={20} />
            <span className="font-black uppercase tracking-widest text-[8px] text-center">{t('restore')}</span>
            <input type="file" ref={backupFileInputRef} className="hidden" accept=".json" onChange={handleImportBackup} />
          </button>
        </div>
        </div>
      </section>
    </>
  );
};

export default BackupSettings;
