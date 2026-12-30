import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle, Loader, RefreshCw } from 'lucide-react';
import { fetchApi } from '../services/api';

interface DatabaseConfig {
  serverName: string;
  port: number;
  databaseName: string;
  username: string;
  password: string;
  authType: 'default' | 'windows';
  encrypt: boolean;
  trustServerCertificate: boolean;
}

interface ConnectionStatus {
  isConnected: boolean;
  config: {
    server: string;
    port: number;
    database: string;
    username: string;
  } | null;
  retryCount: number;
}

export const ServerDatabaseConnectionSettings: React.FC = () => {
  const { t } = useTranslation();
  const [config, setConfig] = useState<DatabaseConfig>({
    serverName: 'localhost',
    port: 1433,
    databaseName: 'ZanounDB',
    username: 'hassanzanoun',
    password: '54321',
    authType: 'default',
    encrypt: true,
    trustServerCertificate: false
  });

  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Load current status
  useEffect(() => {
    const loadStatus = async () => {
      try {
        const response = await fetchApi('/api/database/status');
        if (!response.ok) throw new Error(`Database status request failed (${response.status})`);
        const data = await response.json();
        setStatus(data);
        // Load saved config
        if (data.config) {
          setConfig(prev => ({
            ...prev,
            serverName: data.config.server || prev.serverName,
            port: data.config.port || prev.port,
            databaseName: data.config.database || prev.databaseName,
            username: data.config.username || prev.username,
          }));
        }
      } catch (error) {
        console.error('Failed to load database status:', error);
      }
    };

    loadStatus();
    const interval = setInterval(loadStatus, 10000); // Refresh every 10 seconds

    return () => clearInterval(interval);
  }, []);

  const handleConfigChange = (key: keyof DatabaseConfig, value: any) => {
    setConfig(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleConfigure = async () => {
    if (!config.serverName || !config.databaseName) {
      setMessage({ type: 'error', text: 'الخادم واسم قاعدة البيانات مطلوبان' });
      return;
    }

    setLoading(true);
    try {
      const response = await fetchApi('/api/database/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setMessage({ type: 'success', text: 'تم تكوين قاعدة البيانات بنجاح والاتصال ناجح' });
        setTimeout(() => {
          setStatus(prev => prev ? { ...prev, isConnected: true } : null);
        }, 1000);
      } else {
        setMessage({ type: 'error', text: data.error || 'فشل الاتصال' });
      }
    } catch (error) {
      setMessage({ 
        type: 'error', 
        text: error instanceof Error ? error.message : 'حدث خطأ في الاتصال'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const response = await fetchApi('/api/database/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setMessage({ 
          type: 'success', 
          text: `✓ اختبار الاتصال نجح - ${data.info.database_name}` 
        });
      } else {
        setMessage({ type: 'error', text: data.error || 'فشل اختبار الاتصال' });
      }
    } catch (error) {
      setMessage({ 
        type: 'error', 
        text: error instanceof Error ? error.message : 'فشل اختبار الاتصال'
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6 p-6 bg-white rounded-lg border border-gray-200 dark:bg-slate-900 dark:border-slate-700">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
          ⚙️ إعدادات SQL Server - خادم المركز
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          قم بتكوين الاتصال بقاعدة البيانات المركزية
        </p>
      </div>

      {/* Connection Status */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800 dark:to-slate-700 p-4 rounded-lg border border-blue-200 dark:border-slate-600">
        <div className="flex items-center gap-3">
          {status?.isConnected ? (
            <>
              <CheckCircle className="w-6 h-6 text-green-500" />
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">
                  ✓ متصل بنجاح بقاعدة البيانات
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {status.config?.server}:{status.config?.port}/{status.config?.database}
                </p>
              </div>
            </>
          ) : (
            <>
              <AlertCircle className="w-6 h-6 text-orange-500" />
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">
                  ⚠️ غير متصل بقاعدة البيانات
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {status?.retryCount > 0 
                    ? `عدد محاولات الاتصال: ${status.retryCount}`
                    : 'لم تتم محاولة أي اتصال بعد'
                  }
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Messages */}
      {message && (
        <div className={`p-4 rounded-lg flex gap-3 ${
          message.type === 'success'
            ? 'bg-green-50 border border-green-200 text-green-800 dark:bg-green-900/20 dark:border-green-800 dark:text-green-400'
            : 'bg-red-50 border border-red-200 text-red-800 dark:bg-red-900/20 dark:border-red-800 dark:text-red-400'
        }`}>
          {message.type === 'success' ? (
            <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          )}
          <p>{message.text}</p>
        </div>
      )}

      {/* Configuration Form */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Server Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              اسم الخادم / Server Name
            </label>
            <input
              type="text"
              value={config.serverName}
              onChange={(e) => handleConfigChange('serverName', e.target.value)}
              placeholder="192.168.1.10"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white dark:bg-slate-800 dark:border-slate-600 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              أو استخدم DESKTOP\SQLEXPRESS
            </p>
          </div>

          {/* Port */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              المنفذ / Port
            </label>
            <input
              type="number"
              value={config.port}
              onChange={(e) => handleConfigChange('port', parseInt(e.target.value))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white dark:bg-slate-800 dark:border-slate-600 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Database Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              اسم قاعدة البيانات / Database Name
            </label>
            <input
              type="text"
              value={config.databaseName}
              onChange={(e) => handleConfigChange('databaseName', e.target.value)}
              placeholder="ZanounDB"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white dark:bg-slate-800 dark:border-slate-600 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Authentication Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              نوع المصادقة / Auth Type
            </label>
            <select
              value={config.authType}
              onChange={(e) => handleConfigChange('authType', e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white dark:bg-slate-800 dark:border-slate-600 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="default">SQL Server Authentication</option>
              <option value="windows">Windows Authentication</option>
            </select>
          </div>

          {/* Username */}
          {config.authType === 'default' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                اسم المستخدم / Username
              </label>
              <input
                type="text"
                value={config.username}
                onChange={(e) => handleConfigChange('username', e.target.value)}
                placeholder="hassanzanoun"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white dark:bg-slate-800 dark:border-slate-600 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          )}

          {/* Password */}
          {config.authType === 'default' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                كلمة المرور / Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={config.password}
                  onChange={(e) => handleConfigChange('password', e.target.value)}
                  placeholder="54321"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white dark:bg-slate-800 dark:border-slate-600 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                >
                  {showPassword ? '👁' : '👁‍🗨'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Advanced Options */}
        <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="encrypt"
              checked={config.encrypt}
              onChange={(e) => handleConfigChange('encrypt', e.target.checked)}
              className="rounded border-gray-300"
            />
            <label htmlFor="encrypt" className="text-sm text-gray-700 dark:text-gray-300">
              تشفير الاتصال (Encrypt Connection)
            </label>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="trust"
              checked={config.trustServerCertificate}
              onChange={(e) => handleConfigChange('trustServerCertificate', e.target.checked)}
              className="rounded border-gray-300"
            />
            <label htmlFor="trust" className="text-sm text-gray-700 dark:text-gray-300">
              الثقة في شهادة الخادم (Trust Server Certificate)
            </label>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 pt-4">
        <button
          onClick={handleConfigure}
          disabled={loading}
          className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 font-medium transition flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Loader className="w-4 h-4 animate-spin" />
              جاري التكوين...
            </>
          ) : (
            '✓ حفظ الإعدادات'
          )}
        </button>

        <button
          onClick={handleTest}
          disabled={testing}
          className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 font-medium transition flex items-center justify-center gap-2"
        >
          {testing ? (
            <>
              <Loader className="w-4 h-4 animate-spin" />
              جاري الاختبار...
            </>
          ) : (
            <>
              <RefreshCw className="w-4 h-4" />
              اختبار الاتصال
            </>
          )}
        </button>
      </div>

      {/* Help Text */}
      <div className="bg-blue-50 dark:bg-slate-800 p-4 rounded-lg text-sm text-gray-700 dark:text-gray-300 space-y-2">
        <p className="font-semibold">💡 نصائح الاتصال بقاعدة البيانات المركزية:</p>
        <ul className="list-disc list-inside space-y-1">
          <li>بيانات الاتصال الافتراضية: ZanounDB / hassanzanoun / 54321</li>
          <li>للاتصال المحلي: استخدم "localhost" أو "127.0.0.1"</li>
          <li>للاتصال البعيد: استخدم عنوان IP أو اسم الخادم</li>
          <li>التأكد من فتح المنفذ 1433 في جدار الحماية</li>
          <li>تأكد من صحة بيانات المصادقة قبل الحفظ</li>
          <li>الاتصال سيتم تلقائياً عند بدء التطبيق</li>
        </ul>
      </div>
    </div>
  );
};

export default ServerDatabaseConnectionSettings;
