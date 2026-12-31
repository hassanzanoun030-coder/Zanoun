/**
 * مكون لوحة تحكم إدارة السيرفر
 * يعرض معلومات النظام والحالة
 */

import React, { useEffect, useState } from 'react';
import { setLocalStorageItem } from '../utils/localStorage';
import {
  Activity,
  Database,
  Network,
  AlertCircle,
  CheckCircle,
  Server,
  Globe,
  Cpu,
  ShieldCheck,
  HardDrive,
  RefreshCw,
  Sparkles,
  Clock3,
  Settings2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import ServerCentralSettings from './ServerCentralSettings';
import { fetchApi } from '../services/api';

interface ServerStatus {
  name?: string;
  ip: string;
  port: number;
  version: string;
  uptime: number;
  hostname?: string;
  platform?: string;
  backupPath?: string;
  memory: {
    total: number;
    free: number;
    used: number;
  };
  cpu?: {
    cores?: number;
    model?: string;
    usage?: number;
  };
  database: {
    connected: boolean;
    status: string;
    backupStatus?: {
      lastBackup?: string;
      nextBackup?: string;
      backupCount?: number;
    };
  };
  features?: {
    backups?: boolean;
    autoUpdate?: boolean;
    licenseManagement?: boolean;
    backup?: boolean;
  };
  license?: {
    licensed?: boolean;
    licensee?: string;
    expirationDate?: string;
    activationDate?: string;
    features?: string[];
  };
}

type Language = 'ar' | 'en';

const translations = {
  ar: {
    title: 'لوحة تحكم السيرفر',
    subtitle: 'إدارة وتشغيل Zanoun Server',
    loading: 'جاري تحميل حالة السيرفر...',
    connectionError: 'خطأ في الاتصال',
    noData: 'لا توجد بيانات متاحة',
    ipAddress: 'عنوان IP',
    port: 'المنفذ',
    version: 'الإصدار',
    uptime: 'وقت التشغيل',
    database: 'قاعدة البيانات',
    connected: 'متصلة',
    disconnected: 'غير متصلة',
    status: 'الحالة',
    systemHealth: 'حالة النظام',
    healthy: 'نشط وبصحة جيدة',
    memory: 'الذاكرة',
    totalMemory: 'إجمالي الذاكرة',
    clientInfo: 'معلومات الاتصال للعملاء',
    canConnect: 'يمكن للعملاء الاتصال بهذا السيرفر من خلال:',
    autoDiscovery: 'العملاء سيكتشفون هذا السيرفر تلقائياً على الشبكة المحلية',
    backupPath: 'مسار النسخ الاحتياطي',
    systemInfo: 'معلومات النظام',
    platform: 'المنصة',
    hostname: 'اسم الجهاز',
    cpu: 'المعالج',
    license: 'الترخيص',
    inactive: 'غير نشط',
    expired: 'منتهي',
    expiresOn: 'تاريخ الانتهاء',
    remainingDays: 'الأيام المتبقية',
    days: 'يوم',
    licenseHolder: 'مالك الترخيص',
    licenseFeatures: 'ميزات الترخيص',
    notAvailable: 'غير متوفر',
    backup: 'النسخ الاحتياطي',
    active: 'نشط',
    refresh: 'تحديث',
    lastBackup: 'آخر نسخة احتياطية',
    nextBackup: 'النسخة القادمة',
    backupCount: 'عدد النسخ',
    availableFeatures: 'الميزات المتاحة',
    autoDiscoveryEnabled: 'اكتشاف تلقائي مفعل',
    ready: 'جاهز للخدمة',
    settings: 'الإعدادات',
    settingsPanelTitle: 'إعدادات التطبيق',
    centralClientSettingsTitle: 'إعدادات العميل المركزية',
    centralClientSettingsHint: 'أي تعديل هنا يتم تطبيقه مباشرة على تطبيقات العميل المتصلة',
    developerAccountTitle: 'تهيئة حساب المطور',
    developerAccountHint: 'استخدم كلمة المرور الحالية لحساب المطور المحلي لتهيئة الحساب نفسه في بيانات السيرفر. ستُحفظ كلمة المرور مجزأة.',
    developerPassword: 'كلمة مرور المطور الحالية',
    provisionDeveloper: 'حفظ حساب المطور في بيانات السيرفر',
    provisioningDeveloper: 'جارٍ تهيئة الحساب...',
    confirmDeveloperProvision: 'سيتم إنشاء حساب المطور أو تحديث كلمة مروره في بيانات السيرفر. هل تريد المتابعة؟',
    developerProvisionSuccess: 'تمت تهيئة حساب المطور في بيانات السيرفر.',
    developerProvisionFailed: 'تعذرت تهيئة حساب المطور. تحقق من صلاحية مدير السيرفر ومن كلمة المرور.',
    developerProvisionConflict: 'لا يمكن تهيئة الحساب بسبب تعارض في بيانات المستخدمين أو بلوغ الحد الأقصى.',
    developerProvisionBusy: 'قاعدة بيانات السيرفر مشغولة حالياً. أعد المحاولة لاحقاً.',
    developerAdminSessionExpired: 'انتهت جلسة مدير السيرفر. سجّل الدخول مجدداً.',
    close: 'إغلاق',
  },
  en: {
    title: 'Server Dashboard',
    subtitle: 'Monitor and manage Zanoun Server',
    loading: 'Loading server status...',
    connectionError: 'Connection Error',
    noData: 'No data available',
    ipAddress: 'IP Address',
    port: 'Port',
    version: 'Version',
    uptime: 'Uptime',
    database: 'Database',
    connected: 'Connected',
    disconnected: 'Disconnected',
    status: 'Status',
    systemHealth: 'System Health',
    healthy: 'Active and Healthy',
    memory: 'Memory',
    totalMemory: 'Total Memory',
    clientInfo: 'Client Connection Info',
    canConnect: 'Clients can connect to this server via:',
    autoDiscovery: 'Clients will automatically discover this server on the local network',
    backupFolder: 'Backup Folder',
    backupPath: 'Backup Path',
    systemInfo: 'System Info',
    platform: 'Platform',
    hostname: 'Hostname',
    cpu: 'CPU',
    license: 'License',
    inactive: 'Inactive',
    expired: 'Expired',
    expiresOn: 'Expires on',
    remainingDays: 'Remaining days',
    days: 'days',
    licenseHolder: 'License holder',
    licenseFeatures: 'License features',
    notAvailable: 'N/A',
    backup: 'Backup',
    active: 'Active',
    refresh: 'Refresh',
    lastBackup: 'Last backup',
    nextBackup: 'Next backup',
    backupCount: 'Backup count',
    availableFeatures: 'Available features',
    autoDiscoveryEnabled: 'Auto-discovery enabled',
    ready: 'Ready for service',
    settings: 'Settings',
    settingsPanelTitle: 'Application Settings',
    centralClientSettingsTitle: 'Central Client Settings',
    centralClientSettingsHint: 'Changes made here are applied directly to connected client applications',
    developerAccountTitle: 'Provision developer account',
    developerAccountHint: 'Use the current password for the local developer account to provision the same account in server data. The password is stored as a hash.',
    developerPassword: 'Current developer password',
    provisionDeveloper: 'Save developer account to server data',
    provisioningDeveloper: 'Provisioning account...',
    confirmDeveloperProvision: 'This will create the developer account or update its password in server data. Continue?',
    developerProvisionSuccess: 'The developer account was provisioned in server data.',
    developerProvisionFailed: 'Could not provision the developer account. Check server administrator access and the password.',
    developerProvisionConflict: 'The account cannot be provisioned because of a username conflict or the user limit.',
    developerProvisionBusy: 'The server database is busy. Please try again later.',
    developerAdminSessionExpired: 'The server administrator session expired. Sign in again.',
    close: 'Close',
  },
};

export function ServerDashboard() {
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language>('ar');
  const [showSettings, setShowSettings] = useState(false);
  const [developerPassword, setDeveloperPassword] = useState('');
  const [isProvisioningDeveloper, setIsProvisioningDeveloper] = useState(false);
  const [developerProvisionMessage, setDeveloperProvisionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const t = translations[language];

  const fetchServerStatus = async () => {
    try {
      const [serverInfoRes, systemStatsRes, licenseInfoRes, databaseRes] = await Promise.all([
        fetchApi('/api/server-info'),
        fetchApi('/api/system/stats'),
        fetchApi('/api/license/info'),
        fetchApi('/api/database/status'),
      ]);

      if (!serverInfoRes.ok) throw new Error('Failed to fetch server info');

      const serverData = await serverInfoRes.json();
      const systemStats = systemStatsRes.ok ? await systemStatsRes.json() : null;
      const licenseData = licenseInfoRes.ok ? await licenseInfoRes.json() : null;
      const databaseData = databaseRes.ok ? await databaseRes.json() : null;

      setServerStatus({
        ...serverData,
        cpu: {
          ...serverData.cpu,
          usage: systemStats?.cpu?.usage ?? serverData.cpu?.usage,
        },
        memory: {
          ...serverData.memory,
          ...systemStats?.memory,
        },
        database: {
          ...serverData.database,
          ...databaseData,
        },
        license: licenseData || serverData.license,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const savedLanguage = (localStorage.getItem('language') || 'ar') as Language;
    setLanguage(savedLanguage);

    fetchServerStatus();
    const interval = setInterval(fetchServerStatus, 5000);

    return () => clearInterval(interval);
  }, []);

  const toggleLanguage = () => {
    const newLanguage = language === 'ar' ? 'en' : 'ar';
    setLanguage(newLanguage);
    setLocalStorageItem('language', newLanguage);
    document.documentElement.dir = newLanguage === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = newLanguage;
  };

  const formatUptime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  const formatBytes = (bytes: number) => {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  const formatDate = (value?: string) => {
    if (!value) return '—';
    try {
      return new Date(value).toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US');
    } catch {
      return value;
    }
  };

  const getLicenseDaysRemaining = (expirationDate?: string) => {
    if (!expirationDate) return null;
    const expiryTime = new Date(expirationDate).getTime();
    if (Number.isNaN(expiryTime)) return null;

    const diff = expiryTime - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const handleDeveloperProvision = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDeveloperProvisionMessage(null);
    if (!window.confirm(t.confirmDeveloperProvision)) return;

    setIsProvisioningDeveloper(true);
    try {
      const response = await fetchApi('/api/server-admin/developer-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'hassan zanoun', password: developerPassword }),
      });
      if (!response.ok) {
        setDeveloperProvisionMessage({
          type: 'error',
          text: response.status === 401
            ? t.developerAdminSessionExpired
            : response.status === 409
              ? t.developerProvisionConflict
              : response.status === 503
                ? t.developerProvisionBusy
                : t.developerProvisionFailed,
        });
        return;
      }

      setDeveloperPassword('');
      setDeveloperProvisionMessage({ type: 'success', text: t.developerProvisionSuccess });
    } catch (provisionError) {
      console.error('Could not provision the developer account on the server.', provisionError);
      setDeveloperProvisionMessage({ type: 'error', text: t.developerProvisionFailed });
    } finally {
      setIsProvisioningDeveloper(false);
    }
  };

  const memoryPercent = serverStatus ? Math.min(100, Math.round((serverStatus.memory.used / serverStatus.memory.total) * 100)) : 0;
  const cpuPercent = serverStatus?.cpu?.usage ? Math.min(100, Math.round(serverStatus.cpu.usage * 100)) : 0;
  const licenseDaysRemaining = getLicenseDaysRemaining(serverStatus?.license?.expirationDate);
  const isLicenseActive = !!serverStatus?.license?.licensed && (licenseDaysRemaining === null || licenseDaysRemaining >= 0);
  const licenseStatusLabel = !serverStatus?.license?.licensed
    ? t.inactive
    : (licenseDaysRemaining !== null && licenseDaysRemaining < 0 ? t.expired : t.active);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_#f4e9ec,_#faf8f5)] p-6">
        <div className="text-center rounded-3xl border border-slate-200 bg-white/80 px-8 py-10 shadow-xl backdrop-blur">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-blue-600"></div>
          <p className="text-lg font-semibold text-slate-700">{t.loading}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="m-4 rounded-2xl border border-red-200 bg-red-50 p-6 shadow-sm">
        <div className="mb-2 flex items-center gap-2 text-red-700">
          <AlertCircle size={20} />
          <h3 className="font-bold">{t.connectionError}</h3>
        </div>
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  if (!serverStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <p className="text-slate-600">{t.noData}</p>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[radial-gradient(circle_at_top_left,_#f4e9ec,_#faf8f5_60%,_#eef2ff)] p-4 md:p-8"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="fixed right-4 top-4 z-50 flex items-center gap-2">
        <button
          onClick={() => setShowSettings(true)}
          className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-4 py-2 font-semibold text-slate-700 shadow-lg backdrop-blur transition hover:bg-white"
          title={t.settings}
        >
          <Settings2 size={18} />
          {t.settings}
        </button>
        <button
          onClick={toggleLanguage}
          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 font-semibold text-white shadow-lg transition hover:shadow-xl"
          title={language === 'ar' ? 'English' : 'العربية'}
        >
          <Globe size={18} />
          {language === 'ar' ? 'EN' : 'AR'}
        </button>
      </div>

      <div className="mx-auto max-w-7xl">
        <div className="mb-6 rounded-[32px] border border-slate-200/70 bg-white/80 p-6 shadow-xl shadow-blue-100/50 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-blue-600/10 p-3 text-blue-600">
                <Server size={28} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-800">{t.title}</h1>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                    {t.ready}
                  </span>
                </div>
                <p className="text-sm text-slate-600">{t.subtitle}</p>
              </div>
            </div>
            <button
              onClick={() => fetchServerStatus()}
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <RefreshCw size={16} />
              {t.refresh}
            </button>
          </div>
        </div>

        <form
          onSubmit={handleDeveloperProvision}
          className="mb-6 rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-800">{t.developerAccountTitle}</h2>
          <p className="mt-2 text-sm text-slate-500">{t.developerAccountHint}</p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-[220px] flex-1 text-xs font-semibold text-slate-600">
              <span className="mb-1 block">{t.developerPassword}</span>
              <input
                type="password"
                value={developerPassword}
                onChange={event => setDeveloperPassword(event.target.value)}
                autoComplete="current-password"
                maxLength={256}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
              />
            </label>
            <button
              type="submit"
              disabled={isProvisioningDeveloper}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isProvisioningDeveloper ? t.provisioningDeveloper : t.provisionDeveloper}
            </button>
          </div>
          {developerProvisionMessage && (
            <p
              role="status"
              className={`mt-3 text-sm font-semibold ${developerProvisionMessage.type === 'success' ? 'text-emerald-700' : 'text-red-700'}`}
            >
              {developerProvisionMessage.text}
            </p>
          )}
        </form>

        <div className="mb-6 grid gap-4 md:grid-cols-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.ipAddress}</p>
            <p className="mt-2 text-2xl font-bold text-blue-600">{serverStatus.ip}</p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.port}</p>
            <p className="mt-2 text-2xl font-bold text-emerald-600">{serverStatus.port}</p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.version}</p>
            <p className="mt-2 text-2xl font-bold text-violet-600">v{serverStatus.version}</p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.uptime}</p>
            <p className="mt-2 text-2xl font-bold text-amber-600">{formatUptime(serverStatus.uptime)}</p>
          </div>
        </div>

        <div className="mb-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-2xl bg-blue-100 p-2 text-blue-600">
                <Activity size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">{t.systemHealth}</h2>
                <p className="text-sm text-slate-500">{t.healthy}</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-2 flex items-center gap-2 text-slate-700">
                  <Database size={18} />
                  <span className="font-semibold">{t.database}</span>
                </div>
                <div className="flex items-center gap-2">
                  {serverStatus.database.connected ? (
                    <CheckCircle size={18} className="text-emerald-600" />
                  ) : (
                    <AlertCircle size={18} className="text-red-600" />
                  )}
                  <span className={serverStatus.database.connected ? 'text-emerald-600' : 'text-red-600'}>
                    {serverStatus.database.connected ? t.connected : t.disconnected}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-500">{serverStatus.database.status}</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-2 flex items-center gap-2 text-slate-700">
                  <ShieldCheck size={18} />
                  <span className="font-semibold">{t.license}</span>
                </div>
                <div className="mb-2 flex items-center gap-2">
                  {isLicenseActive ? (
                    <CheckCircle size={18} className="text-emerald-600" />
                  ) : (
                    <AlertCircle size={18} className="text-red-600" />
                  )}
                  <span className={isLicenseActive ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                    {licenseStatusLabel}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <p>
                    <span className="font-semibold text-slate-700">{t.licenseHolder}: </span>
                    {serverStatus.license?.licensee || 'Zanoun Systems'}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-700">{t.expiresOn}: </span>
                    {formatDate(serverStatus.license?.expirationDate)}
                  </p>
                  <p className="flex items-center gap-1">
                    <Clock3 size={12} className={isLicenseActive ? 'text-emerald-600' : 'text-red-600'} />
                    <span className="font-semibold text-slate-700">{t.remainingDays}: </span>
                    {licenseDaysRemaining === null ? t.notAvailable : `${Math.max(0, licenseDaysRemaining)} ${t.days}`}
                  </p>
                </div>

                {serverStatus.license?.features && serverStatus.license.features.length > 0 && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-2">
                    <p className="mb-1 text-[11px] font-semibold text-slate-700">{t.licenseFeatures}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {serverStatus.license.features.slice(0, 3).map((feature) => (
                        <span key={feature} className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-2xl bg-violet-100 p-2 text-violet-600">
                <Cpu size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">{t.systemInfo}</h2>
                <p className="text-sm text-slate-500">{serverStatus.hostname || 'Server'}</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between">
                <span>{t.platform}</span>
                <span className="font-semibold text-slate-700">{serverStatus.platform || 'Windows'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t.hostname}</span>
                <span className="font-semibold text-slate-700">{serverStatus.hostname || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t.cpu}</span>
                <span className="font-semibold text-slate-700">{serverStatus.cpu?.model || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-2xl bg-amber-100 p-2 text-amber-600">
                <HardDrive size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">{t.memory}</h2>
                <p className="text-sm text-slate-500">{t.totalMemory}</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm text-slate-600">
                  <span>{t.memory}</span>
                  <span>{formatBytes(serverStatus.memory.used)} / {formatBytes(serverStatus.memory.total)}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-200">
                  <div className="h-2.5 rounded-full bg-blue-600 transition-all" style={{ width: `${memoryPercent}%` }}></div>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-sm text-slate-600">
                  <span>{t.cpu}</span>
                  <span>{cpuPercent}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-200">
                  <div className="h-2.5 rounded-full bg-violet-600 transition-all" style={{ width: `${cpuPercent}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-2xl bg-emerald-100 p-2 text-emerald-600">
                <Clock3 size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">{t.backup}</h2>
                <p className="text-sm text-slate-500">{t.backupPath}</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between">
                <span>{t.lastBackup}</span>
                <span className="font-semibold text-slate-700">{formatDate(serverStatus.database.backupStatus?.lastBackup)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t.nextBackup}</span>
                <span className="font-semibold text-slate-700">{formatDate(serverStatus.database.backupStatus?.nextBackup)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t.backupCount}</span>
                <span className="font-semibold text-slate-700">{serverStatus.database.backupStatus?.backupCount ?? '—'}</span>
              </div>
              <div className="mt-3 rounded-2xl bg-slate-50 p-3 break-all text-xs text-slate-600">
                {serverStatus.backupPath || '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-[28px] border border-slate-200 bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Sparkles size={18} />
                <h3 className="text-lg font-bold">{t.availableFeatures}</h3>
              </div>
              <p className="text-sm text-blue-100">{t.autoDiscoveryEnabled}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {serverStatus.features?.backups && <span className="rounded-full bg-white/15 px-3 py-1 text-sm">Backups</span>}
              {serverStatus.features?.autoUpdate && <span className="rounded-full bg-white/15 px-3 py-1 text-sm">Auto Update</span>}
              {serverStatus.features?.licenseManagement && <span className="rounded-full bg-white/15 px-3 py-1 text-sm">License</span>}
              <span className="rounded-full bg-white/15 px-3 py-1 text-sm">{t.ready}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-3 flex items-center gap-3">
            <Network size={20} className="text-blue-600" />
            <h3 className="text-lg font-bold text-slate-800">{t.clientInfo}</h3>
          </div>
          <p className="mb-3 text-sm text-slate-600">{t.canConnect}</p>
          <div className="rounded-2xl bg-slate-50 p-4 font-mono text-sm text-slate-700">
            <div>Server IP: {serverStatus.ip}:{serverStatus.port}</div>
            <div className="mt-2">{t.autoDiscovery}</div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowSettings(false)}
            className="fixed inset-0 z-[70] bg-slate-950/50 p-2 backdrop-blur-sm md:p-6"
          >
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="mx-auto flex h-full max-w-7xl flex-col overflow-hidden rounded-[36px] border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">{t.settingsPanelTitle}</h2>
                  <p className="text-sm text-slate-500">{t.settings}</p>
                  <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
                    <p className="text-sm font-bold text-blue-800">{t.centralClientSettingsTitle}</p>
                    <p className="text-xs text-blue-700">{t.centralClientSettingsHint}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSettings(false)}
                  className="rounded-full border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100"
                  title={t.close}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto bg-slate-50/70 p-2 md:p-4">
                <ServerCentralSettings />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default ServerDashboard;
