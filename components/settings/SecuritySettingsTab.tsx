import React, { useState } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ShieldAlert, Save, Lock, Trash2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi, getBaseUrl, saveServerSession } from '../../src/services/api';

const SecuritySettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, user, confirm, prompt, factoryReset } = useApp();
  const isAr = settings.language === 'ar';

  const [newSettingsPassword, setNewSettingsPassword] = useState('');
  const [confirmSettingsPassword, setConfirmSettingsPassword] = useState('');
  const [serverUsername, setServerUsername] = useState('');
  const [serverCurrentPassword, setServerCurrentPassword] = useState('');
  const [serverNewPassword, setServerNewPassword] = useState('');
  const [serverConfirmPassword, setServerConfirmPassword] = useState('');
  const [serverCredsLoading, setServerCredsLoading] = useState(false);
  const isServerRuntime = typeof window !== 'undefined' && (
    window.location.pathname === '/server' ||
    new URLSearchParams(window.location.search).get('mode') === 'server'
  );

  React.useEffect(() => {
    if (!isServerRuntime) return;
    fetchApi('/api/server-auth/status')
      .then(res => res?.ok ? res.json() : null)
      .then(data => {
        if (data?.username) {
          setServerUsername(String(data.username));
        }
      })
      .catch(() => {
        // Ignore status read failures in UI boot.
      });
  }, [isServerRuntime]);

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newSettingsPassword.length < 4) {
      toast.error(t('passwordMinLength'));
      return;
    }
    if (newSettingsPassword !== confirmSettingsPassword) {
      toast.error(t('passwordsDoNotMatch'));
      return;
    }
    updateSettings({ settingsPassword: newSettingsPassword });
    toast.success(t('passwordUpdated'));
    setNewSettingsPassword('');
    setConfirmSettingsPassword('');
  };

  // Use permission check instead of hardcoded role name
  const hasFullAccess = user?.permissions?.settings === 'full' || user?.role === 'hassan';

  const handleServerCredentialsUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverUsername.trim()) {
      toast.error(isAr ? 'اسم المستخدم مطلوب' : 'Username is required');
      return;
    }
    if (!serverCurrentPassword) {
      toast.error(isAr ? 'كلمة المرور الحالية مطلوبة' : 'Current password is required');
      return;
    }
    if (serverNewPassword.length < 12) {
      toast.error(isAr ? 'كلمة المرور الجديدة يجب أن تكون 12 حرفًا على الأقل' : 'New password must be at least 12 characters');
      return;
    }
    if (serverNewPassword !== serverConfirmPassword) {
      toast.error(isAr ? 'تأكيد كلمة المرور غير مطابق' : 'Password confirmation does not match');
      return;
    }

    setServerCredsLoading(true);
    try {
      const response = await fetchApi('/api/server-auth/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: serverCurrentPassword,
          newUsername: serverUsername.trim(),
          newPassword: serverNewPassword,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        toast.error(data?.error || (isAr ? 'فشل تحديث بيانات الدخول' : 'Failed to update credentials'));
        return;
      }

      if (typeof data.token === 'string' && Number.isFinite(data.expiresAt)) {
        const origin = new URL(getBaseUrl() || 'http://127.0.0.1:3000').origin;
        saveServerSession(data.token, origin, data.expiresAt);
      }
      setServerCurrentPassword('');
      setServerNewPassword('');
      setServerConfirmPassword('');
      toast.success(isAr ? 'تم تحديث بيانات دخول السيرفر بنجاح' : 'Server credentials updated successfully');
    } catch {
      toast.error(isAr ? 'تعذر الاتصال بخدمة السيرفر' : 'Failed to reach server service');
    } finally {
      setServerCredsLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <section className="neu-flat p-6 rounded-[32px] space-y-4">
        <div className="flex items-center gap-3 text-rose-500 border-b border-gray-100 pb-2">
          <ShieldAlert size={18} />
          <h2 className="text-sm font-black text-gray-700">{t('security')}</h2>
        </div>
        <form onSubmit={handleUpdatePassword} className="space-y-3">
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('newPassword')}</label>
            <input 
              type="password"
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={newSettingsPassword}
              onChange={(e) => setNewSettingsPassword(e.target.value)}
              placeholder="••••"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('confirmPassword')}</label>
            <input 
              type="password"
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={confirmSettingsPassword}
              onChange={(e) => setConfirmSettingsPassword(e.target.value)}
              placeholder="••••"
            />
          </div>
          <button type="submit" className="w-full p-2 neu-button rounded-xl text-rose-600 font-black text-[10px] flex items-center justify-center gap-2">
            <Save size={12} /> {t('updateSettingsPassword')}
          </button>
        </form>
      </section>

      {isServerRuntime && (
        <section className="neu-flat p-6 rounded-[32px] space-y-4 border border-blue-100">
          <div className="flex items-center gap-3 text-blue-600 border-b border-gray-100 pb-2">
            <Lock size={18} />
            <h2 className="text-sm font-black text-gray-700">
              {isAr ? 'بيانات دخول تطبيق السيرفر' : 'Server App Credentials'}
            </h2>
          </div>
          <form onSubmit={handleServerCredentialsUpdate} className="space-y-3">
            <div className="space-y-1">
              <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">
                {isAr ? 'اسم المستخدم' : 'Username'}
              </label>
              <input
                type="text"
                className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                value={serverUsername}
                onChange={(e) => setServerUsername(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">
                {isAr ? 'كلمة المرور الحالية' : 'Current Password'}
              </label>
              <input
                type="password"
                className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                value={serverCurrentPassword}
                onChange={(e) => setServerCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">
                {isAr ? 'كلمة المرور الجديدة' : 'New Password'}
              </label>
              <input
                type="password"
                className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                value={serverNewPassword}
                onChange={(e) => setServerNewPassword(e.target.value)}
                minLength={12}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">
                {isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
              </label>
              <input
                type="password"
                className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
                value={serverConfirmPassword}
                onChange={(e) => setServerConfirmPassword(e.target.value)}
                minLength={12}
                required
              />
            </div>

            <button
              type="submit"
              disabled={serverCredsLoading}
              className="w-full p-2 neu-button rounded-xl text-blue-600 font-black text-[10px] flex items-center justify-center gap-2 disabled:opacity-70"
            >
              <Save size={12} />
              {serverCredsLoading
                ? (isAr ? 'جاري التحديث...' : 'Updating...')
                : (isAr ? 'تحديث بيانات الدخول' : 'Update Credentials')}
            </button>

          </form>
        </section>
      )}

      <section className="neu-flat p-6 rounded-[32px] space-y-4">
        <div className="flex items-center gap-3 text-blue-500 border-b border-gray-100 pb-2">
          <Lock size={18} />
          <h2 className="text-sm font-black text-gray-700">{t('defaultTempPassword')}</h2>
        </div>
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('defaultTempPassword')}</label>
            <input 
              type="text"
              className="w-full p-2.5 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={settings.defaultTempPassword || ''}
              onChange={(e) => updateSettings({ defaultTempPassword: e.target.value })}
              placeholder="12345"
            />
          </div>
        </div>
      </section>

      {hasFullAccess && (
        <section className="neu-flat p-6 rounded-[32px] space-y-6 border-2 border-red-100">
          <div className="flex items-center gap-3 text-red-600 border-b border-red-50 pb-3">
            <Trash2 size={24} />
            <h2 className="text-lg font-black text-gray-700">{t('factoryReset')}</h2>
          </div>
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-1">
              <p className="text-xs font-bold text-gray-500">
                {t('factoryResetWarning')}
              </p>
            </div>
            <button 
              onClick={async () => {
                const confirmed = await confirm({
                  title: t('factoryReset'),
                  message: t('factoryResetConfirm'),
                  type: 'danger'
                });

                if (confirmed) {
                  const pass = await prompt({
                    title: t('factoryReset'),
                    message: t('enterPasswordConfirm'),
                    type: 'danger',
                    required: true
                  });
                  if (pass === settings.settingsPassword) {
                    try {
                      await factoryReset();
                    } catch (error) {
                      console.error('Factory reset failed', error);
                      toast.error(error instanceof Error ? error.message : t('factoryReset'));
                    }
                  } else if (pass !== null) {
                    toast.error(t('incorrectPassword'));
                  }
                }
              }}
              className="neu-button px-8 py-3 rounded-2xl text-red-600 font-black text-sm flex items-center gap-2 hover:bg-red-50 transition-all"
            >
              <AlertTriangle size={18} /> {t('executeReset')}
            </button>
          </div>
        </section>
      )}
    </motion.div>
  );
};

export default SecuritySettingsTab;
