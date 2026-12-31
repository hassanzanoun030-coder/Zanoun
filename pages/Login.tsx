
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useApp } from '../AppContext';
import { dbService } from '../dbService';
import { setLocalStorageItem } from '../src/utils/localStorage';
import { Lock, User as UserIcon, ShieldCheck, Cpu, AlertCircle, Zap, ClipboardList, RefreshCw } from 'lucide-react';
import ZLogo from '../components/ZLogo';
import WindowControls from '../components/WindowControls';
import { ServerDiscovery, ServerInfo } from '../src/shared/serverDiscovery';
import { motion, AnimatePresence } from 'framer-motion';
import { soundService } from '../soundService';
import { useTranslation } from 'react-i18next';
import { clearClientSession, clearServerSession, fetchApi, saveClientSession } from '../src/services/api';
import {
  clearRememberedCredentials,
  loadRememberedCredentials,
  saveRememberedCredentials,
} from '../src/utils/rememberedCredentials';
import { toast } from 'sonner';

export default function Login() {
  const { t, i18n } = useTranslation();
  const [username, setUsername] = useState('hassan zanoun');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [rememberedCredentialError, setRememberedCredentialError] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showQuickStart, setShowQuickStart] = useState(false);
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [discoveryAttempted, setDiscoveryAttempted] = useState(false);
  const [customServerIP, setCustomServerIP] = useState('');
  const restoreAttempted = useRef(false);
  const restoreMounted = useRef(true);
  const {
    setUser,
    updateSettings,
    setSectionFilter,
    setActiveTab,
    setShowModuleHub,
    setModuleLaunchedFromHub,
    setHubFocusMode,
    settings,
    isAr,
  } = useApp();

  const persistRememberedPassword = useCallback(async (userName: string, value: string, shouldRemember: boolean) => {
    if (!shouldRemember) {
      localStorage.removeItem('last_user');
      localStorage.removeItem('last_pass');
      setLocalStorageItem('remember_me', 'false');
      await clearRememberedCredentials();
      return true;
    }

    try {
      const storageMode = await saveRememberedCredentials({ username: userName, password: value });
      if (!setLocalStorageItem('last_user', userName) ||
          !setLocalStorageItem('remember_me', 'true')) {
        throw new Error('Could not persist remembered-login preferences.');
      }
      localStorage.removeItem('last_pass');
      setRememberedCredentialError('');
      if (storageMode === 'browser') {
        toast.info(
          i18n.language === 'ar'
            ? 'سيحفظ المتصفح بيانات الدخول عند ظهور مطالبة الحفظ؛ تأكد من السماح بحفظ كلمات المرور.'
            : 'Your browser will offer to save this login; allow password saving when prompted.'
        );
      }
      return true;
    } catch (error) {
      console.error('Could not securely remember the password.', error);
      setRememberedCredentialError(
        i18n.language === 'ar'
          ? 'تعذر حفظ كلمة المرور بشكل آمن. أدخلها عند الدخول وتأكد من تفعيل «تذكرني».'
          : 'The password could not be stored securely. Sign in again with Remember Me enabled.'
      );
      return false;
    }
  }, [i18n.language]);



  useEffect(() => {
    // Debug: confirm that Login component mounts in packaged app
    try {
      // eslint-disable-next-line no-console
      console.log('DEBUG: Login component mounted');
    } catch {}
  }, []);

  const handleLoginLogic = useCallback(async (u: string, p: string, isAuto: boolean = false, shouldRemember: boolean = true) => {
    const localSettings = {
      ...settings,
      serverUrl: window.location.origin,
      isServerLinked: false
    };
    if (
      !setLocalStorageItem('zanoun_shared_mode', 'false') ||
      !setLocalStorageItem('zanoun_local_server_data', 'true') ||
      !setLocalStorageItem('zanoun_app_settings', JSON.stringify(localSettings))
    ) {
      setError(i18n.language === 'ar'
        ? 'تعذر حفظ وضع قاعدة البيانات المحلية. تحقق من مساحة التخزين ثم أعد المحاولة.'
        : 'Could not save local database mode. Check available storage and try again.');
      setIsLoading(false);
      return;
    }
    clearClientSession();
    clearServerSession();
    updateSettings({ serverUrl: localSettings.serverUrl, isServerLinked: false });
    dbService.clearCache('all');
    setIsLoading(true);
    setError('');

    setTimeout(async () => {
      try {
        const user = await dbService.login(u, p);
        if (user) {
          const credentialsSaved = await persistRememberedPassword(u, p, shouldRemember);
          if (shouldRemember && !credentialsSaved) {
            toast.error(
              i18n.language === 'ar'
                ? 'تم تسجيل الدخول، لكن تعذر حفظ كلمة المرور بأمان. تحقق من صلاحيات التخزين ثم أعد المحاولة.'
                : 'Login succeeded, but the password could not be saved securely. Check storage permissions and try again.'
            );
          }

          if (!isAuto) soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
          
          setUser(user);
          dbService.setCurrentUser(user.username);
          setModuleLaunchedFromHub(false);
          setHubFocusMode(null);
          setShowModuleHub(true);
          if (user.role === 'department' && user.jobTitle) {
            setSectionFilter(user.jobTitle);
            setActiveTab('orders');
          }
        } else {
          if (!isAuto) {
            soundService.playInactive();
            setError(t('login_error'));
          }
          setIsLoading(false);
          localStorage.removeItem('auto_login_pending');
        }
      } catch {
        if (!isAuto) {
          soundService.playInactive();
          setError(t('login_error'));
        }
        setIsLoading(false);
        localStorage.removeItem('auto_login_pending');
      }
    }, isAuto ? 100 : 200);
  }, [persistRememberedPassword, setUser, setSectionFilter, setActiveTab, setShowModuleHub, setModuleLaunchedFromHub, setHubFocusMode, updateSettings, settings, t, i18n.language]);



  // Attempt server discovery on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        // Try saved custom IP first
        const saved = localStorage.getItem('server_ip');
        if (saved) {
          const info = await ServerDiscovery.findServer(saved);
          if (!mounted) return;
          if (info) {
            setServerInfo(info);
            setCustomServerIP(saved);
            setDiscoveryAttempted(true);
            return;
          }
        }

        const info = await ServerDiscovery.findServer();
        if (!mounted) return;
        setServerInfo(info);
      } catch (e) {
        // ignore
      } finally {
        if (mounted) setDiscoveryAttempted(true);
      }
    })();

    return () => { mounted = false; };
  }, []);

  const toggleLanguage = () => {
    const nextLang = i18n.language === 'ar' ? 'en' : 'ar';
    i18n.changeLanguage(nextLang);
  };

  const onManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleServerLogin(username, password, false, rememberMe);
  };

  const handleRememberMeChange = (checked: boolean) => {
    setRememberMe(checked);
    setLocalStorageItem('remember_me', checked ? 'true' : 'false');
    setRememberedCredentialError('');
    if (!checked) {
      localStorage.removeItem('last_user');
      localStorage.removeItem('last_pass');
      localStorage.removeItem('auto_login_pending');
      void clearRememberedCredentials()
        .catch(error => console.error('Could not clear the securely remembered password.', error));
    }
  };

  const handleServerLogin = useCallback(async (
    loginUsername = username,
    loginPassword = password,
    isAuto = false,
    shouldRemember = rememberMe,
  ) => {
    setIsLoading(true);
    setError('');
    try {
      const configuredServer = settings.serverUrl?.trim().replace(/\/$/, '');
      const target = configuredServer || customServerIP || (serverInfo ? `${serverInfo.ip}:${serverInfo.port}` : '');
      if (!target) {
        setError(t('server_not_found'));
        setIsLoading(false);
        return;
      }

      // Try server-side login endpoint, fallback to ping
      const base = /^https?:\/\//i.test(target) ? target.replace(/\/$/, '') : `http://${target}`;
      let resp = null;
      try {
        resp = await fetch(`${base}/api/client/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: loginUsername.trim(), password: loginPassword }),
        });
      } catch (e) {
        resp = null;
      }

      if (resp && resp.ok) {
        const data = await resp.json();
        if (data?.user && typeof data.token === 'string' && Number.isFinite(data.expiresAt)) {
          const serverOrigin = new URL(base).origin;
          saveClientSession(data.token, serverOrigin, data.expiresAt);
          const linkedSettings = { ...settings, serverUrl: serverOrigin, isServerLinked: true };
          const sharedModeSaved = setLocalStorageItem('zanoun_shared_mode', 'true');
          const serverSettingsSaved = setLocalStorageItem('zanoun_app_settings', JSON.stringify(linkedSettings));
          if (!sharedModeSaved || !serverSettingsSaved) {
            clearClientSession();
            if (sharedModeSaved) setLocalStorageItem('zanoun_shared_mode', 'false');
            setError(i18n.language === 'ar'
              ? 'تعذر حفظ اتصال قاعدة بيانات السيرفر على هذا الجهاز. تحقق من مساحة التخزين ثم أعد المحاولة.'
              : 'Could not save the server database connection on this device. Check available storage and try again.');
            return;
          }
          clearServerSession();
          updateSettings({ serverUrl: serverOrigin, isServerLinked: true });
          dbService.clearCache('all');
          const credentialsSaved = await persistRememberedPassword(loginUsername, loginPassword, shouldRemember);
          if (shouldRemember && !credentialsSaved) {
            toast.error(
              i18n.language === 'ar'
                ? 'تم تسجيل الدخول، لكن تعذر حفظ كلمة المرور بأمان. تحقق من صلاحيات التخزين ثم أعد المحاولة.'
                : 'Login succeeded, but the password could not be saved securely. Check storage permissions and try again.'
            );
          }
          // server returned user object
          setUser(data.user);
          dbService.setCurrentUser(data.user.username);
          setModuleLaunchedFromHub(false);
          setHubFocusMode(null);
          setShowModuleHub(true);
          setIsLoading(false);
          return;
        }
      }

      clearClientSession();
      if (!resp) {
        if (!isAuto) {
          setError(isAr
            ? 'تعذر الاتصال بالسيرفر. تحقق من اتصال الشبكة وحالة السيرفر ثم أعد المحاولة.'
            : 'Could not reach the server. Check your connection and server status, then try again.');
        }
        return;
      }

      if (resp.status === 401) {
        if (!isAuto) {
          try {
            const localUser = await dbService.login(loginUsername.trim(), loginPassword);
            setError(localUser
              ? isAr
                ? 'بيانات الدخول صحيحة محليًا، لكن الحساب غير مهيأ على السيرفر أو كلمة مروره غير متزامنة. اطلب من مدير السيرفر تهيئة الحساب في قاعدة بيانات السيرفر.'
                : 'These credentials work locally, but the account is not provisioned on the server or its password differs. Ask the server administrator to provision the account.'
              : t('login_error'));
          } catch (localLoginError) {
            console.warn('Could not verify the credentials against local data after server login was rejected.', localLoginError);
            setError(t('login_error'));
          }
        }
        return;
      }

      if (!isAuto) {
        setError(isAr
          ? 'تعذر تسجيل الدخول إلى بيانات السيرفر. حاول مرة أخرى أو تحقق من حالة قاعدة بيانات السيرفر.'
          : 'Could not sign in to server data. Try again or check the server database status.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    customServerIP,
    isAr,
    i18n.language,
    persistRememberedPassword,
    rememberMe,
    serverInfo,
    setHubFocusMode,
    setModuleLaunchedFromHub,
    setShowModuleHub,
    setUser,
    settings,
    t,
    updateSettings,
    username,
    password,
  ]);

  useEffect(() => {
    restoreMounted.current = true;
    if (restoreAttempted.current) return () => { restoreMounted.current = false; };
    restoreAttempted.current = true;

    const initializeLogin = async () => {
      const savedUser = localStorage.getItem('last_user');
      const shouldRemember = localStorage.getItem('remember_me') === 'true';
      const isSharedMode = localStorage.getItem('zanoun_shared_mode') === 'true';
      localStorage.removeItem('last_pass');
      localStorage.removeItem('auto_login_pending');

      const normalizedUser = savedUser === 'hassan' ? 'hassan zanoun' : savedUser;
      if (normalizedUser && savedUser === 'hassan') setLocalStorageItem('last_user', normalizedUser);
      setRememberMe(shouldRemember);
      setUsername(normalizedUser || 'hassan zanoun');

      if (isSharedMode) {
        try {
          const response = await fetchApi('/api/client/session');
          if (response.ok) {
            const session = await response.json();
            if (session?.authenticated && session.user) {
              if (!restoreMounted.current) return;
              setUser(session.user);
              dbService.setCurrentUser(session.user.username);
              setModuleLaunchedFromHub(false);
              setHubFocusMode(null);
              setShowModuleHub(true);
              return;
            }
          } else if (response.status === 401) {
            clearClientSession();
          }
        } catch (sessionError) {
          console.warn('Could not restore the shared client session.', sessionError);
        }
      }

      if (!shouldRemember) {
        setPassword('');
        return;
      }

      try {
        const result = await loadRememberedCredentials();
        if (!restoreMounted.current) return;
        if (result.success && typeof result.password === 'string') {
          const rememberedUser = result.username || normalizedUser || 'hassan zanoun';
          setUsername(rememberedUser);
          setPassword(result.password);
          if (!result.password && result.storageMode !== 'browser') {
            setRememberedCredentialError(i18n.language === 'ar'
              ? 'لا توجد كلمة مرور محفوظة لهذا الحساب بعد. سجّل الدخول مع تفعيل «تذكرني» لحفظها.'
              : 'No password is saved yet. Sign in with Remember Me enabled to save it.');
          } else {
            setRememberedCredentialError('');
          }

          if (result.password) {
            if (isSharedMode) await handleServerLogin(rememberedUser, result.password, true, true);
            else await handleLoginLogic(rememberedUser, result.password, true, true);
          }
          return;
        }

        console.error('Could not load the securely remembered password.', result.error);
        setRememberedCredentialError(i18n.language === 'ar'
          ? 'تعذر الوصول إلى كلمة المرور المحفوظة بأمان. أدخلها يدويًا وسجّل الدخول مع تفعيل «تذكرني» لإعادة حفظها.'
          : 'The saved password could not be accessed securely. Enter it and sign in with Remember Me enabled to save it again.');
      } catch (credentialError) {
        console.error('Could not load the securely remembered password.', credentialError);
        if (restoreMounted.current) {
          setRememberedCredentialError(i18n.language === 'ar'
            ? 'تعذر الاتصال بالتخزين الآمن لكلمة المرور. أدخلها وسجّل الدخول مع تفعيل «تذكرني» لإعادة حفظها.'
            : 'Could not access secure password storage. Enter it and sign in with Remember Me enabled to save it again.');
        }
      }
    };

    void initializeLogin();
    return () => { restoreMounted.current = false; };
  }, [
    handleLoginLogic,
    handleServerLogin,
    i18n.language,
    setHubFocusMode,
    setModuleLaunchedFromHub,
    setShowModuleHub,
    setUser,
  ]);

  const copyToClipboard = async () => {
    if (!serverInfo) return;
    const text = `${serverInfo.ip}:${serverInfo.port}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
  };

  const retryDiscovery = async () => {
    setDiscoveryAttempted(false);
    setServerInfo(null);
    setTimeout(async () => {
      const info = await ServerDiscovery.findServer();
      setServerInfo(info);
      setDiscoveryAttempted(true);
    }, 200);
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="login-screen window-drag-surface flex h-full min-h-[100dvh] items-start justify-center overflow-y-auto overflow-x-hidden bg-[#eaf2ff] p-3 relative sm:items-center sm:p-4"
      style={{ WebkitAppRegion: 'drag' as any }}
    >
      <WindowControls />
      <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-blue-100 opacity-30 blur-3xl" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-indigo-100 opacity-30 blur-3xl" />

      <div className="login-card w-full max-w-md p-5 neu-flat rounded-[28px] border border-white/40 relative z-10 sm:rounded-[40px] sm:p-10">
        <div className="login-brand flex flex-col items-center mb-5 text-center sm:mb-10">
          <ZLogo size={160} />
        </div>

        <form onSubmit={onManualSubmit} autoComplete="on" className="login-form space-y-6 sm:space-y-8">
          <div className="space-y-4 sm:space-y-5">
            <div className="relative group">
              <span className="absolute inset-y-0 start-4 flex items-center text-gray-400 group-focus-within:text-blue-500 transition-colors">
                <UserIcon size={20} />
              </span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                placeholder={t('login_username_placeholder')}
                className="w-full p-4 ps-12 pe-4 neu-inset rounded-2xl outline-none text-gray-700 font-black text-base focus:ring-4 focus:ring-blue-400/5 transition-all border-none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="relative group">
              <span className="absolute inset-y-0 start-4 flex items-center text-gray-400 group-focus-within:text-blue-500 transition-colors">
                <Lock size={20} />
              </span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder={t('login_password_placeholder')}
                className="w-full p-4 ps-12 pe-4 neu-inset rounded-2xl outline-none text-gray-700 font-black text-base focus:ring-4 focus:ring-blue-400/5 transition-all border-none"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="space-y-3 px-2">
              <label htmlFor="remember-me" className="flex items-center gap-2 cursor-pointer group" style={{ WebkitAppRegion: 'no-drag' } as any}>
                <input
                  id="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => handleRememberMeChange(e.target.checked)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center rounded-lg border transition-all ${rememberMe ? 'border-blue-600 bg-blue-500 text-white shadow-md shadow-blue-500/30' : 'border-gray-200 bg-white text-gray-300 neu-button'}`}
                >
                  {rememberMe && <ShieldCheck size={14} strokeWidth={3} />}
                </span>
                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest select-none">{t('login_remember_me')}</span>
              </label>
              {rememberedCredentialError && (
                <p role="alert" className="text-xs font-bold text-red-600">
                  {rememberedCredentialError}
                </p>
              )}
              <button
                type="button"
                onClick={toggleLanguage}
                className="neu-button p-2 rounded-lg flex items-center text-gray-400 hover:text-blue-600 transition-all"
                title={t('changeLanguage')}
                aria-label={t('changeLanguage')}
              >
                <ClipboardList size={16} />
                <span className="text-[10px] font-black uppercase tracking-widest">{t('login_change_language') || 'تغيير اللغة'}</span>
              </button>
            </div>
          </div>

          <AnimatePresence>
            {error && (
              <div className="overflow-hidden">
                <p className="text-red-500 text-center text-[10px] font-black uppercase tracking-tight bg-red-50 p-3 rounded-xl border border-red-100 flex items-center justify-center gap-2">
                  <AlertCircle size={12} /> {error}
                </p>
              </div>
            )}
          </AnimatePresence>

          {/* Server-based login - default and primary */}
          <button
            type="submit"
            disabled={isLoading}
            className={`w-full p-4 rounded-2xl bg-blue-600 text-white font-black text-lg shadow-lg shadow-blue-600/20 transition-all relative overflow-hidden flex items-center justify-center gap-3 hover:bg-blue-700 ${isLoading ? 'opacity-80' : ''}`}
          >
            {isLoading ? <Cpu size={22} /> : <>{t('login_with_server')} <ShieldCheck size={22} /></>}
          </button>

          {/* Local login - available with an explicit warning */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              const message = isAr
                ? 'تنبيه: الدخول بالبيانات المحلية يستخدم قاعدة بيانات خاصة بهذا المتصفح، ولن تتم مشاركة التغييرات مع الأجهزة أو المتصفحات الأخرى. هل تريد المتابعة؟'
                : 'Warning: Local login uses a database stored in this browser. Changes will not be shared with other devices or browsers. Do you want to continue?';
              if (window.confirm(message)) {
                handleLoginLogic(username, password, false, rememberMe);
              }
            }}
            className={`w-full p-3 rounded-2xl border border-amber-200 bg-amber-50 text-amber-800 font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-3 hover:bg-amber-100 ${isLoading ? 'opacity-80' : ''}`}
          >
            {t('login_local') || t('login_button')}
          </button>

          <div className="flex items-center gap-3 mt-6">
            <div className="flex-1 h-[1px] bg-gradient-to-r from-white/0 via-white/30 to-white/0" />
            <span className="text-[9px] text-gray-400 font-black uppercase tracking-wider px-2">
              {isAr ? 'أو' : 'OR'}
            </span>
            <div className="flex-1 h-[1px] bg-gradient-to-r from-white/0 via-white/30 to-white/0" />
          </div>

          {/* Server discovery / quick-start replacement */}
          {!discoveryAttempted && (
            <div className="w-full p-4 rounded-2xl text-center text-sm text-gray-600">{t('checking_server')}</div>
          )}

          {discoveryAttempted && serverInfo && (
            <div className="w-full p-4 neu-inset rounded-2xl text-center font-black text-lg border-none">
              <div className="text-sm text-gray-700 mb-1">{isAr ? 'عنوان السيرفر' : 'Server Address'}</div>
              <div className="flex items-center justify-center gap-3">
                <div className="font-mono text-blue-600">{serverInfo.ip}:{serverInfo.port}</div>
                <button onClick={copyToClipboard} type="button" className="px-3 py-2 neu-button rounded-lg text-sm text-gray-600">
                  {isAr ? 'نسخ' : 'Copy'}
                </button>
                <button onClick={retryDiscovery} type="button" className="px-3 py-2 neu-button rounded-lg text-sm text-gray-600">
                  {isAr ? 'إعادة المحاولة' : 'Retry'}
                </button>
              </div>
            </div>
          )}

        </form>

        <div className="mt-4 text-center">
          <a
            href="?mode=setup"
            className="text-xs font-bold text-gray-400 transition-colors hover:text-blue-600"
          >
            {isAr ? 'إعداد السيرفر يدوياً' : 'Configure server manually'}
          </a>
        </div>

        <div className="text-center mt-10 pt-6 border-t border-white/20">
          <p className="text-[9px] text-gray-400 font-black uppercase tracking-[0.2em]">
            DEVELOPER EMAIL : {settings.developerEmail?.toUpperCase() || 'ZANOUNSYSTEMS@GMAIL.COM'}
          </p>
        </div>
      </div>

      {/* Quick Start removed: feature deprecated and files deleted */}
    </div>
  );
}
