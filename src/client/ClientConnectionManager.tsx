/**
 * مكون إدارة الاتصال بالسيرفر للعميل
 */

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Wifi, Download, RefreshCw } from 'lucide-react';

interface ServerConnection {
  ip: string;
  port: number;
  status: 'connected' | 'disconnected' | 'searching';
  lastUpdate: string;
}

interface UpdateStatus {
  checking: boolean;
  updateAvailable: boolean;
  currentVersion: string;
  newVersion?: string;
  downloadProgress?: number;
}

export function ClientConnectionManager() {
  const [connection, setConnection] = useState<ServerConnection>({
    ip: '',
    port: 0,
    status: 'searching',
    lastUpdate: '',
  });

  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({
    checking: false,
    updateAvailable: false,
    currentVersion: '1.1.1',
  });

  const [error, setError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    const initializeConnection = async () => {
      try {
        // استدعي IPC للحصول على معلومات السيرفر
        if (window.electronAPI?.getServerInfo) {
          const info = await window.electronAPI.getServerInfo();
          setConnection({
            ip: info.ip,
            port: info.port,
            status: info.status === 'connected' ? 'connected' : 'disconnected',
            lastUpdate: new Date().toLocaleString('ar-SA'),
          });
          setError(null);

          // تحقق من التحديثات
          checkForUpdates();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        setConnection((prev) => ({ ...prev, status: 'disconnected' }));
      }
    };

    initializeConnection();
    const interval = setInterval(initializeConnection, 30000); // تحقق كل 30 ثانية

    return () => clearInterval(interval);
  }, []);

  const checkForUpdates = async () => {
    setUpdateStatus((prev) => ({ ...prev, checking: true }));

    try {
      if (!connection.ip || !connection.port) {
        setUpdateStatus((prev) => ({ ...prev, checking: false }));
        return;
      }

      const response = await fetch(`http://${connection.ip}:${connection.port}/api/updates/check`);

      if (!response.ok) throw new Error('Failed to check for updates');

      const data = await response.json();

      setUpdateStatus((prev) => ({
        ...prev,
        updateAvailable: data.isUpdateAvailable || false,
        newVersion: data.latestVersion,
        checking: false,
      }));
    } catch (err) {
      console.error('Update check failed:', err);
      setUpdateStatus((prev) => ({ ...prev, checking: false }));
    }
  };

  const handleUpdateClick = async () => {
    if (!updateStatus.updateAvailable) return;

    setUpdateStatus((prev) => ({ ...prev, downloadProgress: 0 }));

    try {
      // هنا سيتم تحميل التحديث وتثبيته
      // يمكن إضافة منطق إعادة التشغيل التلقائي
      console.log('Starting update process...');
    } catch (err) {
      console.error('Update failed:', err);
    }
  };

  const getStatusColor = () => {
    switch (connection.status) {
      case 'connected':
        return 'text-green-600';
      case 'disconnected':
        return 'text-red-600';
      case 'searching':
        return 'text-yellow-600';
      default:
        return 'text-gray-600';
    }
  };

  const getStatusIcon = () => {
    switch (connection.status) {
      case 'connected':
        return <CheckCircle size={20} />;
      case 'disconnected':
        return <AlertCircle size={20} />;
      case 'searching':
        return <RefreshCw size={20} className="animate-spin" />;
      default:
        return <Wifi size={20} />;
    }
  };

  const getStatusText = () => {
    switch (connection.status) {
      case 'connected':
        return 'متصل بالسيرفر';
      case 'disconnected':
        return 'غير متصل';
      case 'searching':
        return 'جاري البحث عن السيرفر...';
      default:
        return 'حالة غير معروفة';
    }
  };

  return (
    <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg p-4 max-w-sm border border-gray-200">
      {/* رأس المكون */}
      <div
        className="flex items-center justify-between cursor-pointer"
        onClick={() => setShowDetails(!showDetails)}
      >
        <div className="flex items-center gap-2">
          <div className={getStatusColor()}>{getStatusIcon()}</div>
          <div>
            <p className={`text-sm font-semibold ${getStatusColor()}`}>{getStatusText()}</p>
          </div>
        </div>
        <button className="text-gray-500 hover:text-gray-700">
          <RefreshCw size={18} onClick={checkForUpdates} />
        </button>
      </div>

      {/* التفاصيل */}
      {showDetails && (
        <div className="mt-4 pt-4 border-t border-gray-200 space-y-3">
          {connection.status === 'connected' && (
            <>
              <div className="text-xs">
                <p className="text-gray-600">عنوان السيرفر:</p>
                <p className="font-mono text-gray-800">{connection.ip}:{connection.port}</p>
              </div>

              <div className="text-xs">
                <p className="text-gray-600">آخر تحديث:</p>
                <p className="text-gray-800">{connection.lastUpdate}</p>
              </div>

              {/* حالة التحديثات */}
              <div className="bg-blue-50 p-3 rounded">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-blue-900">التحديثات</span>
                  <span className="text-xs text-blue-700">v{updateStatus.currentVersion}</span>
                </div>

                {updateStatus.checking ? (
                  <div className="flex items-center gap-2">
                    <RefreshCw size={14} className="animate-spin text-blue-600" />
                    <span className="text-xs text-blue-600">جاري البحث عن تحديثات...</span>
                  </div>
                ) : updateStatus.updateAvailable ? (
                  <div className="space-y-2">
                    <p className="text-xs text-blue-700">
                      تحديث جديد متاح: <span className="font-semibold">v{updateStatus.newVersion}</span>
                    </p>
                    <button
                      onClick={handleUpdateClick}
                      className="w-full bg-blue-600 text-white text-xs py-2 rounded flex items-center justify-center gap-2 hover:bg-blue-700"
                    >
                      <Download size={14} />
                      تحميل التحديث
                    </button>
                    {updateStatus.downloadProgress !== undefined && (
                      <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div
                          className="bg-blue-600 h-1.5 rounded-full transition-all"
                          style={{ width: `${updateStatus.downloadProgress}%` }}
                        ></div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-green-600">✓ أنت تستخدم أحدث إصدار</p>
                )}
              </div>
            </>
          )}

          {connection.status === 'disconnected' && error && (
            <div className="bg-red-50 p-3 rounded">
              <p className="text-xs text-red-700">{error}</p>
              <button
                onClick={() => window.location.reload()}
                className="mt-2 w-full bg-red-600 text-white text-xs py-2 rounded hover:bg-red-700"
              >
                إعادة محاولة
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ClientConnectionManager;
