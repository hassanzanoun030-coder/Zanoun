import React, { useState, useEffect, useRef } from 'react';
import { useApp, useAppData } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  Cloud, 
  CloudOff, 
  Link as LinkIcon, 
  Unlink, 
  Globe, 
  CheckCircle2, 
  AlertCircle,
  RefreshCw,
  Server,
  Database,
  Download,
  Upload,
  FolderOpen,
  Save,
  ShieldCheck,
  Key,
  User
} from 'lucide-react';
import { serverService } from '../../services/serverService';
import { soundService } from '../../soundService';
import { dbService } from '../../dbService';
import { fetchApi } from '../../src/services/api';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import LoadingPanel from '../common/LoadingPanel';

const ServerSyncSettings: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, confirm, setShowDateFilter, setDateRange } = useApp();
  const { sections } = useAppData();
  const [isConnecting, setIsConnecting] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);

  useEffect(() => {
    setShowDateFilter(false);
    setDateRange({ from: '', to: '' });
  }, [setShowDateFilter, setDateRange]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [stepLabel, setStepLabel] = useState('');
  const [config, setConfig] = useState({
    serverName: '',
    databaseName: '',
    userName: '',
    password: ''
  });
  const [testResult, setTestResult] = useState<{
    status: 'success' | 'error' | 'idle';
    message: string;
    details: string;
    solution?: string;
  }>({ status: 'idle', message: '', details: '' });
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const dbPathInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const response = await fetchApi('/api/config/details');
      if (response.ok) {
        const data = await response.json();
        setConfig({
          serverName: data.serverName || '',
          databaseName: data.databaseName || '',
          userName: data.userName || '',
          password: '' // Don't fetch password
        });
      }
    } catch (error) {
      console.error('Error fetching config:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveConfig = async () => {
    setIsConnecting(true);
    try {
      const response = await fetchApi('/api/config/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      
      if (response.ok) {
        toast.success(t('allSettingsSaved'));
        soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      } else {
        toast.error(t('updateFailed'));
      }
    } catch (error) {
      toast.error(t('updateFailed'));
    } finally {
      setIsConnecting(false);
    }
  };

  const handleTestConnection = async () => {
    if (!config.serverName || !config.databaseName || !config.userName) {
      toast.error(t('fillRequiredFields'));
      return;
    }

    setIsConnecting(true);
    setCurrentStep('connecting');
    setStepLabel(t('connectingToServer'));
    setTestResult({ status: 'idle', message: '', details: '' });

    try {
      const response = await fetchApi('/api/config/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });

      if (!response.ok) {
        const errorData = await response.json();
        setTestResult({
          status: 'error',
          message: t('connectionFailed'),
          details: errorData.error || t('connectionFailedDetails'),
          solution: errorData.solution || t('connectionFailedSolution')
        });
        throw new Error('Connection failed');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Failed to read stream');

      const decoder = new TextDecoder();
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n').filter(l => l.trim());
        
        for (const line of lines) {
          try {
            const data = JSON.parse(line);
            if (data.step) {
              setCurrentStep(data.step);
              setStepLabel(data.label);
            } else if (data.status === 'success') {
              setTestResult({
                status: 'success',
                message: t('connectionSuccess'),
                details: t('connectionSuccessDetails'),
                solution: t('connectionSuccessSolution')
              });
              toast.success(t('systemInitialized'));
              soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
              // Refresh config details after success
              fetchConfig();
            }
          } catch (e) {
            console.error('Error parsing chunk:', e);
          }
        }
      }
    } catch (error) {
      if (testResult.status === 'idle') {
        setTestResult({
          status: 'error',
          message: t('connectionFailed'),
          details: t('connectionFailedDetails'),
          solution: t('connectionFailedSolution')
        });
      }
      toast.error(t('connectionFailed'));
    } finally {
      setIsConnecting(false);
      setCurrentStep(null);
      setStepLabel('');
    }
  };

  const handleBrowseDatabase = () => {
    dbPathInputRef.current?.click();
  };

  const handleDbPathChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // In a real desktop app, we'd get the full path. 
      // In a browser, we only get the file name or a relative path.
      // We'll simulate setting the database name from the file name.
      const dbName = file.name.split('.')[0];
      setConfig({ ...config, databaseName: dbName });
      toast.info(`${t('selected')} ${file.name}`);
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

    const reader = new FileReader();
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

        if (!confirmed) return;
        setIsRestoringBackup(true);
        await dbService.importDB(content);
        toast.success(t('restoreSuccess'));
        setTimeout(() => window.location.reload(), 2000);
      } catch (error) {
        console.error('Database backup restore failed.', error);
        toast.error(error instanceof Error ? error.message : t('restoreFailed'));
        setIsRestoringBackup(false);
      }
    };
    reader.onerror = () => {
      toast.error(isAr ? 'تعذرت قراءة ملف النسخة الاحتياطية.' : 'Could not read the backup file.');
      setIsRestoringBackup(false);
    };
    reader.readAsText(file);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <RefreshCw size={32} className="animate-spin text-cyan-600" />
      </div>
    );
  }

  return (
    <>
      {isRestoringBackup && (
        <LoadingPanel
          isAr={settings.language === 'ar'}
          title={settings.language === 'ar' ? 'جارٍ استعادة قاعدة البيانات' : 'Restoring database'}
          message={settings.language === 'ar' ? 'يتم تطبيق النسخة الاحتياطية...' : 'Applying the backup...'}
        />
      )}
      <div className="space-y-6">
      {/* Server Connection Section */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-cyan-600 border-b border-gray-100 pb-3">
          <Server size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('serverConnection')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('serverName')}</label>
            <div className="relative">
              <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input 
                type="text"
                className="w-full pl-9 pr-4 py-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={config.serverName}
                onChange={(e) => setConfig({ ...config, serverName: e.target.value })}
                placeholder="e.g. localhost\SQLEXPRESS"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('databaseName')}</label>
            <div className="relative">
              <Database size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input 
                type="text"
                className="w-full pl-9 pr-10 py-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={config.databaseName}
                onChange={(e) => setConfig({ ...config, databaseName: e.target.value })}
                placeholder="ZanounDB"
              />
              <button 
                type="button"
                onClick={handleBrowseDatabase}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-cyan-600 transition-colors"
                title={t('selectDatabasePath')}
              >
                <FolderOpen size={16} />
              </button>
              <input 
                type="file" 
                ref={dbPathInputRef} 
                className="hidden" 
                onChange={handleDbPathChange}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('userName')}</label>
            <div className="relative">
              <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input 
                type="text"
                className="w-full pl-9 pr-4 py-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={config.userName}
                onChange={(e) => setConfig({ ...config, userName: e.target.value })}
                placeholder="hassanzanoun"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">{t('password')}</label>
            <div className="relative">
              <Key size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input 
                type="password"
                className="w-full pl-9 pr-4 py-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={config.password}
                onChange={(e) => setConfig({ ...config, password: e.target.value })}
                placeholder="••••••••"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button 
            onClick={handleTestConnection}
            disabled={isConnecting}
            className="flex-1 neu-button py-3 rounded-xl text-cyan-600 font-black text-xs flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 relative overflow-hidden"
          >
            {isConnecting && currentStep ? (
              <div className="flex items-center gap-2">
                <RefreshCw size={16} className="animate-spin" />
                <span>{stepLabel || t('processing')}</span>
              </div>
            ) : (
              <>
                <ShieldCheck size={16} />
                {t('testConnection')}
              </>
            )}
            {isConnecting && currentStep && (
              <motion.div 
                className="absolute bottom-0 left-0 h-1 bg-cyan-500"
                initial={{ width: 0 }}
                animate={{ 
                  width: currentStep === 'saving_config' ? '100%' : 
                         currentStep === 'creating_tables' ? '80%' :
                         currentStep === 'creating_db' ? '60%' :
                         currentStep === 'checking_db' ? '40%' : '20%'
                }}
              />
            )}
          </button>
          <button 
            onClick={handleSaveConfig}
            disabled={isConnecting}
            className="flex-1 neu-button py-3 rounded-xl text-emerald-600 font-black text-xs flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <Save size={16} />
            {t('saveSettings')}
          </button>
        </div>

        {/* Connection Status Details Box */}
        {testResult.status !== 'idle' && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-5 rounded-2xl border ${
              testResult.status === 'success' 
                ? 'bg-emerald-50/50 border-emerald-100 text-emerald-800' 
                : 'bg-rose-50/50 border-rose-100 text-rose-800'
            }`}
          >
            <div className="flex items-start gap-3">
              {testResult.status === 'success' ? (
                <CheckCircle2 className="text-emerald-500 mt-0.5 shrink-0" size={20} />
              ) : (
                <AlertCircle className="text-rose-500 mt-0.5 shrink-0" size={20} />
              )}
              <div className="space-y-2">
                <h3 className="font-black text-sm">{testResult.message}</h3>
                <p className="text-[10px] font-bold opacity-80 leading-relaxed">
                  {testResult.details}
                </p>
                {testResult.solution && (
                  <div className="pt-2 mt-2 border-t border-current/10">
                    <p className="text-[9px] font-black uppercase tracking-wider mb-1 opacity-60">
                      {t('suggestedSolution')}
                    </p>
                    <p className="text-[10px] font-bold">
                      {testResult.solution}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </section>

      {/* Database Management Section */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-600 border-b border-gray-100 pb-3">
          <Database size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('databaseManagement')}</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button 
            onClick={handleExportBackup}
            className="neu-button p-6 rounded-2xl flex flex-col items-center justify-center gap-3 text-indigo-600 group transition-all hover:bg-indigo-50/50"
          >
            <div className="p-3 rounded-xl neu-inset group-hover:scale-110 transition-transform">
              <Download size={24} />
            </div>
            <div className="text-center">
              <span className="block font-black uppercase tracking-widest text-[10px]">{t('exportDatabase')}</span>
              <span className="text-[8px] text-gray-400 font-bold">{t('lastBackup')}: {settings.lastBackupDate || t('never')}</span>
            </div>
          </button>

          <button 
            onClick={() => backupFileInputRef.current?.click()}
            className="neu-button p-6 rounded-2xl flex flex-col items-center justify-center gap-3 text-amber-600 group transition-all hover:bg-amber-50/50"
          >
            <div className="p-3 rounded-xl neu-inset group-hover:scale-110 transition-transform">
              <Upload size={24} />
            </div>
            <div className="text-center">
              <span className="block font-black uppercase tracking-widest text-[10px]">{t('importDatabase')}</span>
              <span className="text-[8px] text-gray-400 font-bold">{t('restoreWarning')}</span>
            </div>
            <input type="file" ref={backupFileInputRef} className="hidden" accept=".json" onChange={handleImportBackup} />
          </button>
        </div>

        <div className="neu-inset p-4 rounded-2xl flex items-center gap-3">
          <AlertCircle className="text-amber-500 flex-shrink-0" size={20} />
          <p className="text-[9px] font-bold text-gray-500 leading-relaxed">
            {t('databaseManagementInfo')}
          </p>
        </div>
      </section>
      </div>
    </>
  );
};

export default ServerSyncSettings;
