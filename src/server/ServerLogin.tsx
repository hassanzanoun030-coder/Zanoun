import React, { useEffect, useState } from 'react';
import { LockKeyhole, LogIn, ShieldCheck } from 'lucide-react';
import { clearServerSession, fetchApi, getBaseUrl, saveServerSession } from '../services/api';

interface ServerLoginProps {
  onAuthenticated: () => void;
}

export const ServerLogin: React.FC<ServerLoginProps> = ({ onAuthenticated }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [error, setError] = useState('');
  const [isAr, setIsAr] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    const htmlLang = document.documentElement.lang;
    setIsAr(htmlLang !== 'en');

    let cancelled = false;
    const initialize = async () => {
      try {
        const sessionResponse = await fetchApi('/api/server-auth/session');
        if (!cancelled && sessionResponse.ok) {
          const session = await sessionResponse.json();
          if (session?.authenticated) {
            onAuthenticated();
            return;
          }
        }
        clearServerSession();

        const statusResponse = await fetchApi('/api/server-auth/status');
        if (!statusResponse.ok) throw new Error('Could not load server authentication status');
        const status = await statusResponse.json();
        if (cancelled) return;
        setSetupRequired(!!status?.setupRequired);
        if (status?.username) setUsername(String(status.username));
      } catch (error) {
        if (!cancelled) {
          setError(isAr ? 'تعذر التحقق من إعدادات دخول السيرفر' : 'Could not load server authentication settings');
          console.error('Failed to initialize server authentication:', error);
        }
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    };
    void initialize();
    return () => { cancelled = true; };
  }, [onAuthenticated]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetchApi(setupRequired ? '/api/server-auth/setup' : '/api/server-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || typeof data.token !== 'string' || !Number.isFinite(data.expiresAt)) {
        setError(data?.setupRequired
          ? (isAr ? 'يلزم إعداد حساب مدير السيرفر أولًا' : 'Set up the server administrator account first')
          : setupRequired
            ? (isAr ? 'تعذر إنشاء حساب المدير. استخدم اسمًا وكلمة مرور لا تقل عن 12 حرفًا.' : 'Could not set up the administrator. Use a username and a password of at least 12 characters.')
            : (isAr ? 'اسم المستخدم أو كلمة المرور غير صحيحة' : 'Invalid username or password'));
        return;
      }

      const origin = new URL(getBaseUrl() || 'http://127.0.0.1:3000').origin;
      saveServerSession(data.token, origin, data.expiresAt);
      onAuthenticated();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err || '');
      const detail = message ? ` ${message}` : '';
      setError(
        isAr
          ? `تعذر الاتصال بالسيرفر.${detail}`
          : `Failed to reach server.${detail}`
      );
    } finally {
      setLoading(false);
    }
  };

  if (bootLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-blue-600 border-b-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#e9e1de,_#faf8f5_65%,_#f4e9ec)] p-6">
      <div className="mx-auto mt-16 max-w-md rounded-[28px] border border-slate-200 bg-white/90 p-7 shadow-xl backdrop-blur">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">
            {setupRequired
              ? (isAr ? 'إعداد مدير السيرفر' : 'Set Up Server Administrator')
              : (isAr ? 'تسجيل دخول السيرفر' : 'Server Login')}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {setupRequired
              ? (isAr ? 'أنشئ اسم مستخدم وكلمة مرور قوية لإعداد السيرفر لأول مرة' : 'Create a username and strong password to initialize the server')
              : (isAr ? 'يرجى إدخال بيانات الدخول للوصول إلى لوحة إدارة السيرفر' : 'Enter credentials to access the server dashboard')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              {isAr ? 'اسم المستخدم' : 'Username'}
            </label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
              autoComplete="username"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              {isAr ? 'كلمة المرور' : 'Password'}
            </label>
            <div className="relative">
              <LockKeyhole size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
                autoComplete="current-password"
                minLength={setupRequired ? 12 : undefined}
                required
              />
              {setupRequired && (
                <p className="mt-1 text-[11px] text-slate-500">
                  {isAr ? 'يجب ألا تقل كلمة المرور عن 12 حرفًا.' : 'Password must be at least 12 characters.'}
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            <LogIn size={16} />
            {loading
              ? (isAr ? 'جارٍ المعالجة...' : 'Working...')
              : setupRequired
                ? (isAr ? 'إنشاء الحساب' : 'Create Account')
                : (isAr ? 'دخول' : 'Login')}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ServerLogin;
