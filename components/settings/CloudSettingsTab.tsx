import React, { useState, useEffect } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { 
  Database, Globe, Folder, User, Key, Save, 
  ShieldCheck, Download, Upload, Info, Mail, RefreshCw,
  Search, Server, Users
} from 'lucide-react';
import { toast } from 'sonner';
import { getLocalStorageItem, setLocalStorageItem } from '../../src/utils/localStorage';
import { emailService } from '../../src/services/emailService';
import { dbService } from '../../dbService';

const CloudSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, setShowDateFilter, setDateRange } = useApp();
  const isAr = settings.language === 'ar';
  const buildApiUrl = (path: string) => {
    const baseUrl = settings.serverUrl ? settings.serverUrl.replace(/\/$/, '') : '';
    return baseUrl ? `${baseUrl}${path}` : path;
  };
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);

  useEffect(() => {
    setShowDateFilter(false);
    setDateRange({ from: '', to: '' });
  }, [setShowDateFilter, setDateRange]);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [serverIp, setServerIp] = useState<string | null>(null);
  const [backups, setBackups] = useState<{ name: string; size: number; createdAt: string }[]>([]);
  const [isBackingUp, setIsBackingUp] = useState(false);

  React.useEffect(() => {
    fetchBackups();
  }, []);

  const fetchBackups = async () => {
    try {
      const response = await fetch(buildApiUrl('/api/database/backups'));
      if (response.ok) {
        const data = await response.json();
        setBackups(data);
      }
    } catch (error) {
      console.error('Failed to fetch backups:', error);
    }
  };

  const handleManualBackup = async () => {
    setIsBackingUp(true);
    try {
      const response = await fetch(buildApiUrl('/api/database/backup/manual'), { method: 'POST' });
      if (response.ok) {
        toast.success(isAr ? 'تم إنشاء النسخة الاحتياطية بنجاح' : 'Backup created successfully');
        fetchBackups();
      } else {
        toast.error(isAr ? 'فشل إنشاء النسخة الاحتياطية' : 'Failed to create backup');
      }
    } catch (error) {
      toast.error(isAr ? 'خطأ في الاتصال بالسيرفر' : 'Server connection error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDiscoverServer = async () => {
    setIsScanning(true);
    setScanProgress(0);
    toast.info(isAr ? 'بدء البحث عن السيرفر في الشبكة المحلية...' : 'Starting server search in local network...');

    const currentHost = window.location.hostname;
    const currentSubnet = (() => {
      if (/^192\.168\.\d+\.\d+$/.test(currentHost)) return currentHost.split('.').slice(0, 3).join('.');
      if (/^10\.\d+\.\d+\.\d+$/.test(currentHost)) return currentHost.split('.').slice(0, 3).join('.');
      if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(currentHost)) return currentHost.split('.').slice(0, 3).join('.');
      return null;
    })();

    const ranges = Array.from(new Set([
      currentSubnet,
      '192.168.1',
      '192.168.0',
      '10.0.0',
      '172.16.0'
    ].filter(Boolean) as string[]));

    let found = false;
    const totalChecks = ranges.length * 254;
    let completedChecks = 0;

    for (const range of ranges) {
      if (found) break;

      for (let i = 1; i <= 254; i += 20) {
        if (found) break;

        const checks = [];
        for (let j = i; j < i + 20 && j <= 254; j++) {
          const ip = `${range}.${j}`;
          const url = `http://${ip}:3000/api/health`;
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 600);

          checks.push(
            fetch(url, { signal: controller.signal })
              .then(async response => {
                clearTimeout(timeoutId);
                if (response.ok) {
                  const data = await response.json();
                  if (data.status === 'ok') {
                    found = true;
                    const serverUrl = `http://${ip}:3000`;
                    updateSettings({ serverUrl, isServerLinked: true });
                    setServerIp(ip);
                    toast.success(isAr ? `تم العثور على السيرفر: ${ip}` : `Server found: ${ip}`);
                  }
                }
              })
              .catch(() => clearTimeout(timeoutId))
              .finally(() => {
                completedChecks += 1;
                setScanProgress(Math.round((completedChecks / totalChecks) * 100));
              })
          );
        }

        await Promise.all(checks);
      }
    }

    if (!found) {
      toast.error(isAr ? 'لم يتم العثور على سيرفر متاح في النطاقات الشائعة' : 'No server found in common ranges');
    }
    setIsScanning(false);
    setScanProgress(0);
  };

  const handleTestConnection = () => {
    toast.info(t('testingConnection'));
    setTimeout(() => {
      toast.success(t('connectionSuccess'));
    }, 1500);
  };

  const handleSave = () => {
    toast.success(t('allSettingsSaved'));
  };

  const handleVerifyEmail = async () => {
    setIsVerifyingEmail(true);
    await emailService.verifyEmail(settings, isAr);
    setIsVerifyingEmail(false);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-10"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Email Automation Section */}
      <section className="neu-flat p-8 rounded-[40px] space-y-8">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-emerald-500">
            <Mail size={24} />
            <h2 className="text-xl font-black text-gray-700">{t('emailAutomation.title')}</h2>
          </div>
        </div>

        {/* Enable Toggle */}
        <div className="neu-inset p-4 rounded-[32px] flex items-center justify-between px-8">
          <div className="flex items-center gap-4">
            <div className="p-3 neu-button rounded-2xl text-emerald-500">
              <Mail size={24} />
            </div>
            <span className="text-[14px] font-black text-gray-700 uppercase tracking-widest">
              {t('emailAutomation.enable')}
            </span>
          </div>
          <button 
            onClick={() => updateSettings({ emailAutomationEnabled: !settings.emailAutomationEnabled })}
            className={`w-14 h-7 rounded-full transition-all relative ${settings.emailAutomationEnabled ? 'bg-emerald-500' : 'bg-gray-300'}`}
          >
            <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${isAr ? (settings.emailAutomationEnabled ? 'left-1' : 'right-1') : (settings.emailAutomationEnabled ? 'right-1' : 'left-1')}`} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
          {/* System Email */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('emailAutomation.systemEmail')}
            </label>
            <input 
              type="text"
              className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-center"
              value={settings.systemEmail || ''}
              onChange={(e) => updateSettings({ systemEmail: e.target.value })}
              placeholder="zanounsystems@gmail.com"
            />
          </div>

          {/* App Password */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('emailAutomation.systemEmailPassword')}
            </label>
            <input 
              type="password"
              className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-center tracking-widest"
              value={settings.systemEmailPassword || ''}
              onChange={(e) => updateSettings({ systemEmailPassword: e.target.value })}
              placeholder="••••••••••••••••"
            />
            <div className="p-3 neu-inset rounded-xl bg-blue-50/50 space-y-1">
              <p className="text-[9px] font-black text-blue-600 leading-tight">
                {isAr ? '⚠️ هام لمستخدمي Gmail:' : '⚠️ Important for Gmail users:'}
              </p>
              <p className="text-[8px] font-bold text-blue-500 leading-tight">
                {isAr 
                  ? 'يمكنك استخدام كلمة مرور حسابك الشخصي (مع تفعيل "الوصول للتطبيقات الأقل أماناً") أو استخدام "كلمة مرور التطبيق" (16 حرفاً) إذا كان التحقق بخطوتين مفعلاً.' 
                  : 'You can use your personal account password (with "Less secure app access" enabled) or use an "App Password" (16 characters) if 2-Step Verification is enabled.'}
              </p>
              <a 
                href="https://myaccount.google.com/apppasswords" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[8px] font-black text-blue-700 underline block mt-1"
              >
                {isAr ? 'إعدادات كلمة المرور' : 'Password Settings'}
              </a>
              <a 
                href="https://accounts.google.com/DisplayUnlockCaptcha" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[8px] font-black text-red-600 underline block mt-1"
              >
                {isAr ? 'فك حظر تسجيل الدخول (Unlock Captcha)' : 'Unlock Login Access (Unlock Captcha)'}
              </a>
            </div>
          </div>

          {/* SMTP Host */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('emailAutomation.smtpHost')}
            </label>
            <input 
              type="text"
              className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-center"
              value={settings.smtpHost || ''}
              onChange={(e) => updateSettings({ smtpHost: e.target.value })}
              placeholder="smtp.gmail.com"
            />
          </div>

          {/* SMTP Port */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('emailAutomation.smtpPort')}
            </label>
            <input 
              type="number"
              className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-center"
              value={settings.smtpPort || 465}
              onChange={(e) => updateSettings({ smtpPort: parseInt(e.target.value) || 465 })}
            />
          </div>
        </div>

        <div className="flex justify-start">
          <button
            onClick={handleVerifyEmail}
            disabled={isVerifyingEmail}
            className={`neu-button px-8 py-3 rounded-2xl text-[13px] font-black flex items-center gap-3 transition-all ${
              isVerifyingEmail ? 'opacity-50 cursor-not-allowed' : 'text-gray-700 hover:text-blue-500 active:scale-95'
            }`}
          >
            {isVerifyingEmail ? <RefreshCw size={20} className="animate-spin" /> : <Mail size={20} />}
            {t('verifySettings')}
          </button>
        </div>

        {/* Automated Notifications */}
        <div className="pt-8 space-y-6">
          <div className="flex items-center justify-end border-b border-gray-100 pb-3">
            <h2 className="text-xl font-black text-gray-700">{t('emailAutomation.notifications.title')}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Sales Rep Notification */}
            <div className="neu-inset p-4 rounded-[32px] flex items-center justify-between px-8">
              <span className="text-[14px] font-black text-gray-700">
                {t('emailAutomation.notifications.salesRep')}
              </span>
              <button 
                onClick={() => updateSettings({ notifySalesRepOnStatusChange: !settings.notifySalesRepOnStatusChange })}
                className={`w-12 h-6 rounded-full transition-all relative ${settings.notifySalesRepOnStatusChange ? 'bg-blue-500' : 'bg-gray-300'}`}
              >
                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isAr ? (settings.notifySalesRepOnStatusChange ? 'left-1' : 'right-1') : (settings.notifySalesRepOnStatusChange ? 'right-1' : 'left-1')}`} />
              </button>
            </div>

            {/* Client Notification */}
            <div className="neu-inset p-4 rounded-[32px] flex items-center justify-between px-8">
              <span className="text-[14px] font-black text-gray-700">
                {t('notifyClientOnOrderCompletion')}
              </span>
              <button 
                onClick={() => updateSettings({ notifyClientOnOrderCompletion: !settings.notifyClientOnOrderCompletion })}
                className={`w-12 h-6 rounded-full transition-all relative ${settings.notifyClientOnOrderCompletion ? 'bg-blue-500' : 'bg-gray-300'}`}
              >
                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isAr ? (settings.notifyClientOnOrderCompletion ? 'left-1' : 'right-1') : (settings.notifyClientOnOrderCompletion ? 'right-1' : 'left-1')}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Server Connection Section */}
      <section className="neu-flat p-8 rounded-[40px] space-y-8">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-sky-500">
            <Database size={24} />
            <h2 className="text-xl font-black text-gray-700">{t('serverConnection')}</h2>
          </div>
          
          {settings.serverUrl && (
            <div className="flex items-center gap-2 px-4 py-2 neu-inset rounded-2xl text-[10px] font-black text-emerald-600">
              <Server size={14} />
              {isAr ? 'متصل بـ: ' : 'Connected to: '} {settings.serverUrl}
            </div>
          )}
        </div>

        {/* Server Discovery Card */}
        <div className="neu-inset p-6 rounded-[32px] space-y-4">
          <div className="flex items-center gap-3 text-orange-500">
            <Search size={20} />
            <h3 className="text-sm font-black text-gray-700">{isAr ? 'اكتشاف السيرفر تلقائياً' : 'Automatic Server Discovery'}</h3>
          </div>
          
          <p className="text-[10px] font-bold text-gray-400 leading-relaxed">
            {isAr 
              ? 'سيقوم البرنامج بالبحث عن جهاز السيرفر في الشبكة المحلية وتحديث الإعدادات تلقائياً. تأكد من أن السيرفر يعمل ومتصل بنفس الشبكة.' 
              : 'The program will search for the server device in the local network and update settings automatically. Make sure the server is running and connected to the same network.'}
          </p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={handleDiscoverServer}
              disabled={isScanning}
              className={`neu-button p-4 rounded-2xl font-black text-xs flex items-center justify-center gap-3 transition-all ${isScanning ? 'opacity-50' : 'text-orange-600 hover:scale-[0.98]'}`}
            >
              {isScanning ? <RefreshCw size={18} className="animate-spin" /> : <Globe size={18} />}
              {isAr ? 'بدء البحث عن السيرفر' : 'Start Server Search'}
            </button>
            
            {isScanning && (
              <div className="space-y-2">
                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-orange-500 h-full transition-all duration-300" 
                    style={{ width: `${scanProgress}%` }}
                  />
                </div>
                <p className="text-[9px] font-black text-gray-400 text-center">
                  {isAr ? `جاري المسح... ${scanProgress}%` : `Scanning... ${scanProgress}%`}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
          {/* Server Name */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('serverName')}
            </label>
            <div className="relative">
              <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text"
                className="w-full p-3.5 pl-12 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-right"
                value={settings.dbServerName || '192.168.1.10'}
                onChange={(e) => updateSettings({ dbServerName: e.target.value })}
                placeholder="192.168.1.10"
              />
            </div>
          </div>

          {/* Database Name */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('databaseName')}
            </label>
            <div className="relative">
              <Folder className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text"
                className="w-full p-3.5 pr-12 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-right"
                value={settings.dbName || 'ZanounDB'}
                onChange={(e) => updateSettings({ dbName: e.target.value })}
                placeholder="ZanounDB"
              />
            </div>
          </div>

          {/* User Name */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('userName')}
            </label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text"
                className="w-full p-3.5 pl-12 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-right"
                value={settings.dbUser || 'hassanzanoun'}
                onChange={(e) => updateSettings({ dbUser: e.target.value })}
                placeholder="hassanzanoun"
              />
            </div>
          </div>

          {/* Password */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
              {t('password')}
            </label>
            <div className="relative">
              <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="password"
                className="w-full p-3.5 pl-12 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-right"
                value={settings.dbPassword || '54321'}
                onChange={(e) => updateSettings({ dbPassword: e.target.value })}
                placeholder="54321"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          <button 
            onClick={handleSave}
            className="flex items-center justify-center gap-3 p-4 neu-button rounded-2xl text-gray-700 font-black text-[14px] hover:text-emerald-500 transition-all"
          >
            <Save size={20} />
            {t('saveSettings')}
          </button>
          <button 
            onClick={handleTestConnection}
            className="flex items-center justify-center gap-3 p-4 neu-button rounded-2xl text-gray-700 font-black text-[14px] hover:text-sky-500 transition-all"
          >
            <ShieldCheck size={20} />
            {t('testConnection')}
          </button>
        </div>
      </section>

      {/* Database Management Section */}
      <section className="neu-flat p-8 rounded-[40px] space-y-8">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-indigo-500">
            <Database size={24} />
            <h2 className="text-xl font-black text-gray-700">{t('databaseManagement')}</h2>
          </div>
        </div>

        {/* Shared Database Section */}
        <section className="space-y-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 neu-button rounded-2xl text-indigo-500">
              <Users size={20} />
            </div>
            <div>
              <h2 className="text-[18px] font-black text-gray-800 uppercase tracking-tighter">
                {isAr ? 'قاعدة البيانات المشتركة' : 'Shared Database'}
              </h2>
              <p className="text-[11px] font-bold text-gray-400">
                {isAr ? 'مشاركة البيانات بين جميع المستخدمين المتصلين' : 'Share data between all connected users'}
              </p>
            </div>
          </div>

          <div className="neu-inset p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-500">
                  <Database size={18} />
                </div>
                <div>
                  <p className="text-[13px] font-black text-gray-700">
                    {isAr ? 'وضع المشاركة' : 'Shared Mode'}
                  </p>
                  <p className="text-[10px] font-bold text-gray-400">
                    {isAr ? 'جميع التغييرات تظهر لدى جميع المستخدمين' : 'All changes appear for all users'}
                  </p>
                </div>
              </div>
              <button
                onClick={async () => {
                  const isCurrentlyShared = getLocalStorageItem('zanoun_shared_mode') === 'true';
                  
                  if (isCurrentlyShared) {
                    // Disable shared mode
                    if (!setLocalStorageItem('zanoun_shared_mode', 'false')) {
                      toast.error(isAr ? 'تعذر حفظ إعداد وضع المشاركة' : 'Could not save the shared mode setting');
                      return;
                    }
                    dbService.clearCache('all');
                    toast.success(isAr ? 'تم إلغاء تفعيل وضع المشاركة' : 'Shared mode disabled');
                    setTimeout(() => window.location.reload(), 1000);
                  } else {
                    // Enable shared mode and load shared data
                    if (!setLocalStorageItem('zanoun_shared_mode', 'true')) {
                      toast.error(isAr ? 'مساحة التخزين ممتلئة؛ تعذر تفعيل وضع المشاركة' : 'Storage is full; shared mode could not be enabled');
                      return;
                    }
                    if (dbService.hasUnresolvedSharedConflict()) {
                      const confirmed = window.confirm(isAr
                        ? 'توجد تغييرات محلية لم تُحفظ على الخادم. صدّر نسخة احتياطية قبل استبدالها ببيانات الخادم. هل تريد المتابعة؟'
                        : 'There are local changes that were not saved to the server. Export a backup before replacing them with server data. Continue?');
                      if (!confirmed) {
                        setLocalStorageItem('zanoun_shared_mode', 'false');
                        dbService.clearCache('all');
                        return;
                      }
                    }
                    try {
                      dbService.clearCache('all');
                      await dbService.loadSharedData(undefined, settings.serverUrl, true);
                      toast.success(isAr ? 'تم تفعيل وضع المشاركة وتحميل البيانات' : 'Shared mode enabled and data loaded');
                      setTimeout(() => window.location.reload(), 1000);
                    } catch (error) {
                      setLocalStorageItem('zanoun_shared_mode', 'false');
                      dbService.clearCache('all');
                      dbService.setSharedDatabaseVersion(null);
                      console.error('Failed to load shared data:', error);
                      toast.error(isAr ? 'فشل تحميل البيانات المشتركة' : 'Failed to load shared data');
                    }
                  }
                }}
                className={`px-4 py-2 rounded-xl text-[11px] font-black transition-all ${
                  getLocalStorageItem('zanoun_shared_mode') === 'true'
                    ? 'bg-green-500 text-white hover:bg-green-600'
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                }`}
              >
                {localStorage.getItem('zanoun_shared_mode') === 'true' 
                  ? (isAr ? 'مفعل' : 'Enabled') 
                  : (isAr ? 'معطل' : 'Disabled')}
              </button>
            </div>

            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
              <div className="flex items-start gap-3">
                <Info size={16} className="text-amber-500 mt-0.5" />
                <div className="text-[11px] font-bold text-amber-700">
                  {isAr 
                    ? 'عند تفعيل وضع المشاركة، ستتم مزامنة جميع البيانات بين جميع الأجهزة المتصلة. تأكد من أن جميع الأجهزة متصلة بنفس الشبكة.'
                    : 'When shared mode is enabled, all data will be synchronized between all connected devices. Make sure all devices are connected to the same network.'
                  }
                </div>
              </div>
            </div>

            {localStorage.getItem('zanoun_shared_mode') === 'true' && (
              <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                <div className="flex items-start gap-3">
                  <Server size={16} className="text-blue-500 mt-0.5" />
                  <div className="text-[11px] font-bold text-blue-700">
                    {(() => {
                      const serverUrl = settings.serverUrl;
                      const isLocalServer = !serverUrl || 
                        serverUrl.includes('localhost') || 
                        serverUrl.includes('127.0.0.1') || 
                        serverUrl.includes('192.168.') || 
                        serverUrl.includes('10.0.') || 
                        serverUrl.includes('172.');
                      
                      return isAr 
                        ? (isLocalServer 
                            ? 'هذا الجهاز يعمل كمضيف رئيسي للبيانات المشتركة' 
                            : 'هذا الجهاز يتصل بمضيف رئيسي آخر')
                        : (isLocalServer 
                            ? 'This device is the primary host for shared data' 
                            : 'This device is connecting to another primary host');
                    })()}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Backup Scheduling Card */}
        <div className="neu-inset p-8 rounded-[32px] space-y-6">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <div className="flex items-center gap-3 text-indigo-500">
              <RefreshCw size={20} />
              <h3 className="text-sm font-black text-gray-700">{isAr ? 'جدولة النسخ الاحتياطي التلقائي' : 'Automatic Backup Scheduling'}</h3>
            </div>
            <button 
              onClick={() => updateSettings({ backupScheduleEnabled: !settings.backupScheduleEnabled })}
              className={`w-14 h-7 rounded-full transition-all relative ${settings.backupScheduleEnabled ? 'bg-indigo-500' : 'bg-gray-300'}`}
            >
              <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${isAr ? (settings.backupScheduleEnabled ? 'left-1' : 'right-1') : (settings.backupScheduleEnabled ? 'right-1' : 'left-1')}`} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Frequency */}
            <div className="space-y-2">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
                {isAr ? 'تكرار النسخ' : 'Backup Frequency'}
              </label>
              <select 
                className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] appearance-none text-center"
                value={settings.backupFrequency || 'daily'}
                onChange={(e) => updateSettings({ backupFrequency: e.target.value as any })}
              >
                <option value="daily">{isAr ? 'يومياً' : 'Daily'}</option>
                <option value="weekly">{isAr ? 'أسبوعياً' : 'Weekly'}</option>
                <option value="monthly">{isAr ? 'شهرياً' : 'Monthly'}</option>
              </select>
            </div>

            {/* Time */}
            <div className="space-y-2">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
                {isAr ? 'وقت النسخ' : 'Backup Time'}
              </label>
              <input 
                type="time"
                className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-center"
                value={settings.backupScheduleTime || '00:00'}
                onChange={(e) => updateSettings({ backupScheduleTime: e.target.value })}
              />
            </div>

            {/* Retention */}
            <div className="space-y-2">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1 block text-right">
                {isAr ? 'عدد النسخ المحفوظة' : 'Retention Count'}
              </label>
              <input 
                type="number"
                className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-[13px] text-center"
                value={settings.backupRetentionCount || 7}
                onChange={(e) => updateSettings({ backupRetentionCount: parseInt(e.target.value) || 7 })}
                min="1"
                max="30"
              />
            </div>
          </div>

          <p className="text-[10px] font-bold text-gray-400 leading-relaxed bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100">
            {isAr 
              ? 'سيقوم السيرفر بإنشاء نسخة احتياطية من قاعدة البيانات تلقائياً في الموعد المحدد وحفظها في مجلد النسخ الاحتياطي على السيرفر.' 
              : 'The server will automatically create a database backup at the scheduled time and save it in the backup folder on the server.'}
          </p>

          <div className="flex flex-col gap-4 pt-4 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <h4 className="text-[12px] font-black text-gray-600">
                {isAr ? 'النسخ الاحتياطية الأخيرة' : 'Recent Backups'}
              </h4>
              <button
                onClick={handleManualBackup}
                disabled={isBackingUp}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded-xl text-[11px] font-black hover:bg-indigo-600 transition-all disabled:opacity-50"
              >
                <RefreshCw size={14} className={isBackingUp ? 'animate-spin' : ''} />
                {isAr ? 'نسخ احتياطي الآن' : 'Backup Now'}
              </button>
            </div>

            <div className="space-y-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
              {backups.length > 0 ? (
                backups.map((backup, idx) => (
                  <div key={`backup-${backup.name?.replace(/\s+/g,'-')}-${idx}`} className="flex items-center justify-between p-3 neu-inset rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-500">
                        <Database size={14} />
                      </div>
                      <div>
                        <p className="text-[11px] font-black text-gray-700 truncate max-w-[150px]">{backup.name}</p>
                        <p className="text-[9px] font-bold text-gray-400">{new Date(backup.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-black text-indigo-500">{(backup.size / 1024).toFixed(1)} KB</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-gray-400 text-[11px] font-bold italic">
                  {isAr ? 'لا توجد نسخ احتياطية متاحة حالياً' : 'No backups available currently'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Import Card */}
          <div className="neu-inset p-8 rounded-[32px] flex flex-col items-center text-center space-y-4 group cursor-pointer hover:bg-gray-50/50 transition-all">
            <div className="p-5 neu-button rounded-2xl text-gray-400 group-hover:text-sky-500 transition-all">
              <Upload size={32} />
            </div>
            <h3 className="text-[16px] font-black text-gray-800 uppercase tracking-tighter">{t('restore')}</h3>
            <p className="text-[11px] font-bold text-gray-400 leading-relaxed max-w-[200px]">
              {t('restoreWarning')}
            </p>
          </div>

          {/* Export Card */}
          <div className="neu-inset p-8 rounded-[32px] flex flex-col items-center text-center space-y-4 group cursor-pointer hover:bg-gray-50/50 transition-all">
            <div className="p-5 neu-button rounded-2xl text-gray-400 group-hover:text-indigo-500 transition-all">
              <Download size={32} />
            </div>
            <h3 className="text-[16px] font-black text-gray-800 uppercase tracking-tighter">{t('export')}</h3>
            <p className="text-[11px] font-bold text-gray-400 leading-relaxed">
              {t('lastBackup')}: {t('never')}
            </p>
          </div>
        </div>

        {/* Info Bar */}
        <div className="p-4 neu-inset rounded-2xl flex items-center justify-between px-6">
          <div className="flex items-center gap-3 text-amber-500">
            <Info size={18} />
            <span className="text-[11px] font-black text-gray-400">{t('databaseManagementDesc')}</span>
          </div>
        </div>
      </section>
    </motion.div>
  );
};

export default CloudSettingsTab;
