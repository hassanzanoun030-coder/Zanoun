
import React, { useState, useEffect, useContext, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Server, Database, User, Lock, CheckCircle, Play, Terminal, Globe, Monitor } from 'lucide-react';
import { toast } from 'sonner';
import { AppContext } from './AppContext';
import { clearClientSession, fetchApi } from './src/services/api';
import { setLocalStorageItem } from './src/utils/localStorage';
import LoadingPanel from './components/common/LoadingPanel';

export const ServerConfigGuard: React.FC<{ children: React.ReactNode; showSetup?: boolean }> = ({ children, showSetup = false }) => {
  const appContext = useContext(AppContext);
  if (!appContext) {
    console.warn('ServerConfigGuard mounted without AppProvider. Rendering fallback UI.');
  }

  const updateSettings = appContext?.updateSettings ?? (() => Promise.resolve());
  const isAr = appContext?.isAr ?? false;
  const isSettingsLoaded = appContext?.isSettingsLoaded ?? false;
  const isAuthenticated = Boolean(appContext?.user);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [stepLabel, setStepLabel] = useState('');
  const [errorInfo, setErrorInfo] = useState<{ message: string; details?: string; solution?: string } | null>(null);
  
  const [config, setConfig] = useState({
    serverName: '192.168.1.10',
    databaseName: 'ZanounDB',
    userName: 'hassanzanoun',
    password: '54321'
  });

  const [showLocalSetup, setShowLocalSetup] = useState(false);
  const [emailConfig, setEmailConfig] = useState({
    systemEmail: '',
    systemEmailPassword: '',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465
  });

  const [setupMode, setSetupMode] = useState<'ask' | 'server' | 'client' | 'initializing'>('ask');
  const [serverDetection, setServerDetection] = useState<{ ip: string; hostname: string; detectedServices: any } | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [currentScanningSubnet, setCurrentScanningSubnet] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const scanControllerRef = useRef<AbortController | null>(null);

  const scanNetwork = async () => {
    scanControllerRef.current?.abort();
    const scanController = new AbortController();
    scanControllerRef.current = scanController;
    setIsScanning(true);
    setScanProgress(0);
    setErrorInfo(null);

    const signal = scanController.signal;
    let foundIp = null;
    const finishCurrentScan = () => {
      if (scanControllerRef.current === scanController) {
        setIsScanning(false);
        scanControllerRef.current = null;
      }
    };

    // Try window.location.hostname first
    const currentHost = window.location.hostname;
    if (currentHost !== 'localhost' && currentHost !== '127.0.0.1' && !currentHost.includes('europe-west2.run.app')) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const abortCurrentRequest = () => controller.abort();
        signal.addEventListener('abort', abortCurrentRequest, { once: true });
        try {
          const res = await fetch(`http://${currentHost}:3000/api/discovery`, { signal: controller.signal });
          if (res.ok) {
            const data = await res.json();
            if (data.isAdFactoryServer) {
              setConfig(prev => ({ ...prev, serverName: currentHost }));
              toast.success(isAr ? 'تم العثور على السيرفر تلقائياً' : 'Server found automatically');
              finishCurrentScan();
              return true;
            }
          }
        } finally {
          clearTimeout(timeoutId);
          signal.removeEventListener('abort', abortCurrentRequest);
        }
      } catch (e) {}
    }

    // Try common local subnets and the current network if available
    const localSubnet = (() => {
      if (/^192\.168\.\d+\.\d+$/.test(currentHost)) {
        return currentHost.split('.').slice(0, 3).join('.');
      }
      if (/^10\.\d+\.\d+\.\d+$/.test(currentHost)) {
        return currentHost.split('.').slice(0, 3).join('.');
      }
      if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(currentHost)) {
        return currentHost.split('.').slice(0, 3).join('.');
      }
      return null;
    })();

    const subnets = Array.from(new Set([
      localSubnet,
      '192.168.1',
      '192.168.0',
      '10.0.0',
      '172.16.0'
    ].filter(Boolean))) as string[];

    for (const subnet of subnets) {
      if (foundIp || signal.aborted) break;
      setCurrentScanningSubnet(subnet);
      
      for (let i = 1; i <= 254; i += 50) {
        if (foundIp || signal.aborted) break;
        setScanProgress(Math.round((i / 254) * 100));
        
        const promises = [];
        for (let j = i; j < i + 50 && j <= 254 && !signal.aborted; j++) {
          if (foundIp) break;
          const ip = `${subnet}.${j}`;

          const checkIp = async (targetIp: string) => {
            const innerController = new AbortController();
            const timeoutId = setTimeout(() => innerController.abort(), 500);
            
            const onAbort = () => innerController.abort();
            signal.addEventListener('abort', onAbort, { once: true });

            try {
              const res = await fetch(`http://${targetIp}:3000/api/discovery`, { signal: innerController.signal });
              if (res.ok && !foundIp) {
                const data = await res.json();
                if (data.isAdFactoryServer) {
                  foundIp = targetIp;
                  scanController.abort(); // إيقاف كافة الطلبات الأخرى فوراً
                  setConfig(prev => ({ ...prev, serverName: targetIp }));
                  toast.success(`${isAr ? 'تم العثور على السيرفر:' : 'Server found at:'} ${targetIp}`);
                }
              }
            } catch (e) {
              // تجاهل أخطاء الشبكة والإلغاء
            } finally {
              clearTimeout(timeoutId);
              signal.removeEventListener('abort', onAbort);
            }
          };

          promises.push(checkIp(ip));
        }
        await Promise.all(promises);
      }
    }

    if (!foundIp && !signal.aborted) {
      toast.error(isAr ? 'تعذر العثور على السيرفر تلقائياً. يرجى إدخال IP يدوياً.' : 'Could not find server automatically. Please enter IP manually.');
    }
    
    finishCurrentScan();
    return !!foundIp;
  };

  const cancelNetworkScan = () => {
    scanControllerRef.current?.abort();
    scanControllerRef.current = null;
    setIsScanning(false);
  };

  const startBackgroundDiscovery = () => {
    if (isAuthenticatedRef.current) return;
    void scanNetwork().catch((error) => {
      console.error('Automatic server discovery failed:', error);
      setIsScanning(false);
    });
  };

  const checkConfigStatus = async (retries = 3) => {
    if (isAuthenticatedRef.current) return;

    const isLocalDataMode =
      localStorage.getItem('zanoun_local_server_data') === 'true' &&
      localStorage.getItem('zanoun_shared_mode') !== 'true';
    const isSavedServerDataMode = (() => {
      if (localStorage.getItem('zanoun_shared_mode') !== 'true') return false;
      try {
        const savedSettings = JSON.parse(localStorage.getItem('zanoun_app_settings') || '{}');
        return typeof savedSettings.serverUrl === 'string' && savedSettings.serverUrl.trim().length > 0;
      } catch {
        return false;
      }
    })();

    if (isLocalDataMode || isSavedServerDataMode) {
      setIsConfigured(true);
      setLoading(false);
      return;
    }

    try {
      let response: Response | null = null;
      
      // Get local IP if different from localhost
      const localHostname = window.location.hostname;
      const localIpUrl = (localHostname && localHostname !== 'localhost' && localHostname !== '127.0.0.1' && /^(\d+\.\d+\.\d+\.\d+)$/.test(localHostname))
        ? `http://${localHostname}:3000/api/config/status`
        : null;
      
      // First try: local IP if available
      if (localIpUrl) {
        try {
          response = await fetch(localIpUrl);
          if (response.ok) {
            console.log('Connected via local IP:', localHostname);
          }
        } catch (e) {
          console.warn('Failed to reach local IP directly, trying localhost', e);
        }
      }
      
      // Second try: direct localhost connection
      if (!response || !response.ok) {
        try {
          response = await fetch('http://localhost:3000/api/config/status');
        } catch (e) {
          console.warn('Failed to reach localhost:3000 directly, trying fetchApi', e);
          // Fallback: try via fetchApi
          response = await fetchApi('/api/config/status');
        }
      }
      
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();
      if (isAuthenticatedRef.current) return;
      
      if (!data.configured) {
        setIsConfigured(false);
        setServerDetection({
          ip: data.serverIp,
          hostname: data.hostname,
          detectedServices: data.detectedServices
        });
        setLoading(false);
        startBackgroundDiscovery();
        return;
      }

      setIsConfigured(data.configured);
      setServerDetection({ 
        ip: data.serverIp, 
        hostname: data.hostname,
        detectedServices: data.detectedServices
      });
      setLoading(false);
    } catch (error) {
      if (isAuthenticatedRef.current) return;
      console.error('Failed to check config status:', error);
      
      // If we can't even reach the local status endpoint, we might be a client
      // that needs to find its server. Let's try auto-discovery.
      if (retries === 0) {
        setIsConfigured(false);
        setLoading(false);
        startBackgroundDiscovery();
        return;
      }

      if (retries > 0) {
        console.log(`Retrying... (${retries} attempts left)`);
        setTimeout(() => checkConfigStatus(retries - 1), 2000);
      } else {
        setIsConfigured(false);
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!showSetup) return;
    checkConfigStatus();
  }, [showSetup]);

  useEffect(() => {
    if (!isAuthenticated) return;

    scanControllerRef.current?.abort();
    scanControllerRef.current = null;
    setIsScanning(false);
    setLoading(false);
    setIsConfigured(true);
  }, [isAuthenticated]);

  const handleAutoSetup = async () => {
    setSetupMode('initializing');
    setInitializing(true);
    setErrorInfo(null);
    
    const autoConfig = {
      serverName: serverDetection?.ip || 'localhost',
      databaseName: 'AdFactoryDB2',
      userName: 'sa',
      password: '', // Default or generated
      isAutoSetup: true
    };

    try {
      const response = await fetchApi('/api/config/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(autoConfig)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(JSON.stringify({
          message: errorData.error || (isAr ? 'خطأ أثناء تهيئة النظام' : 'Error during system initialization'),
          details: errorData.details,
          solution: errorData.solution
        }));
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
              toast.success(isAr ? 'تم تهيئة السيرفر بنجاح' : 'Server initialized successfully');
              updateSettings({
                isServerLinked: true,
                serverUrl: window.location.origin,
                dbServerName: autoConfig.serverName,
                dbName: autoConfig.databaseName
              });
              setTimeout(() => setIsConfigured(true), 1500);
            }
          } catch (e) {
            console.error('Error parsing chunk:', e);
          }
        }
      }
    } catch (error) {
      let message = isAr ? 'خطأ أثناء تهيئة السيرفر' : 'Error during server initialization';
      let details = error instanceof Error ? error.message : String(error);
      let solution = isAr 
        ? 'خطوات الحل المقترحة لإتمام عملية الربط بنجاح:\n\n' +
          '1. تشغيل البرنامج كمسؤول: انقر بيمين الفأرة على أيقونة البرنامج واختر "Run as Administrator".\n' +
          '2. التحقق من خدمة SQL Server: افتح "Services" من قائمة ابدأ، ابحث عن "SQL Server (MSSQLSERVER)" وتأكد أنها في حالة "Running".\n' +
          '3. إعدادات جدار الحماية: تأكد من السماح لبرنامج SQL Server بالاتصال عبر المنفذ 1433.\n' +
          '4. مسار قاعدة البيانات: تأكد من وجود ملف AdFactoryDB2.mdf في مجلد البرنامج أو المسار الافتراضي لـ SQL Server.\n' +
          '5. إعادة التشغيل: في حال استمرار المشكلة، قم بإعادة تشغيل جهاز السيرفر والمحاولة مرة أخرى.'
        : 'Suggested Troubleshooting Steps to complete the link successfully:\n\n' +
          '1. Run as Administrator: Right-click the app icon and select "Run as Administrator".\n' +
          '2. Check SQL Server Service: Open "Services", find "SQL Server (MSSQLSERVER)" and ensure it is "Running".\n' +
          '3. Firewall Settings: Ensure SQL Server is allowed to communicate through port 1433.\n' +
          '4. Database Path: Verify AdFactoryDB2.mdf exists in the application folder or SQL Server default path.\n' +
          '5. Restart: If the issue persists, restart the server machine and try again.';

      try {
        const parsedError = JSON.parse(details);
        message = parsedError.message;
        details = parsedError.details;
        solution = parsedError.solution || solution;
      } catch (e) {}

      setErrorInfo({ message, details, solution });
      toast.error(message);
      setInitializing(false);
      setSetupMode('server');
    }
  };

  const handleClientSetup = async (targetIp?: string) => {
    const serverIp = targetIp || config.serverName;
    if (!serverIp) {
      toast.error(isAr ? 'يرجى إدخال عنوان السيرفر' : 'Please enter server address');
      return;
    }

    setTesting(true);
    setErrorInfo(null);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      
      const response = await fetch(`http://${serverIp}:3000/api/config/details`, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (response.ok) {
        const serverConfig = await response.json();
        toast.success(isAr ? 'تم العثور على السيرفر والربط بنجاح' : 'Server found and linked successfully');
        updateSettings({
          isServerLinked: true,
          serverUrl: `http://${serverIp}:3000`,
          dbServerName: serverConfig.serverName,
          dbName: serverConfig.databaseName
        });
        setTimeout(() => setIsConfigured(true), 1000);
      } else {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || (isAr ? 'فشل الحصول على بيانات تهيئة السيرفر' : 'Failed to retrieve server configuration details'));
      }
    } catch (error: any) {
      const errorMessage = error.name === 'AbortError' 
        ? (isAr ? 'انتهت مهلة الربط التلقائي' : 'Auto-linking timed out')
        : (error.message || (isAr ? 'فشل الاتصال بالسيرفر' : 'Failed to connect to server'));

      setErrorInfo({
        message: isAr ? 'فشل الربط بالسيرفر' : 'Server Linking Failed',
        details: `${isAr ? 'العنوان:' : 'Address:'} ${serverIp} - ${errorMessage}`,
        solution: isAr 
          ? 'تأكد من تشغيل البرنامج كمسؤول على السيرفر، وتأكد من أن جدار الحماية (Firewall) يسمح بالاتصال على المنفذ 3000.'
          : 'Ensure the app is running as Admin on the server, and verify that the Firewall allows connection on port 3000.'
      });
      toast.error(errorMessage);
    } finally {
      setTesting(false);
    }
  };

  const handleTestConnection = async () => {
    if (!config.serverName || !config.userName) {
      toast.error(isAr ? 'يرجى ملء بيانات السيرفر والمستخدم' : 'Please fill server and user details');
      return;
    }

    setTesting(true);
    setErrorInfo(null);
    try {
      const response = await fetchApi('/api/config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      const data = await response.json();
      if (data.status === 'success') {
        toast.success(isAr ? 'تم الاتصال بالسيرفر بنجاح' : 'Connected to server successfully');
      } else {
        setErrorInfo({
          message: data.message || (isAr ? 'فشل الاتصال بالسيرفر' : 'Failed to connect to server'),
          details: data.details,
          solution: data.solution
        });
        toast.error(data.message || (isAr ? 'فشل الاتصال بالسيرفر' : 'Failed to connect to server'));
      }
    } catch (error) {
      setErrorInfo({
        message: isAr ? 'خطأ في الاتصال بالسيرفر' : 'Error connecting to server',
        details: error instanceof Error ? error.message : String(error),
        solution: isAr ? 'تأكد من تشغيل السيرفر وصحة عنوان IP' : 'Make sure the server is running and the IP address is correct'
      });
      toast.error(isAr ? 'خطأ في الاتصال بالسيرفر' : 'Error connecting to server');
    } finally {
      setTesting(false);
    }
  };

  const handleInitialize = async () => {
    if (!config.serverName || !config.databaseName || !config.userName) {
      toast.error(isAr ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill all required fields');
      return;
    }

    setInitializing(true);
    setErrorInfo(null);
    try {
      const response = await fetchApi('/api/config/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(JSON.stringify({
          message: errorData.error || (isAr ? 'خطأ أثناء تهيئة النظام' : 'Error during system initialization'),
          details: errorData.details,
          solution: errorData.solution
        }));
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
              toast.success(isAr ? 'تم تهيئة النظام بنجاح' : 'System initialized successfully');
              updateSettings({
                isServerLinked: true,
                serverUrl: window.location.origin,
                dbServerName: config.serverName,
                dbName: config.databaseName
              });
              setTimeout(() => setIsConfigured(true), 1000);
            }
          } catch (e) {
            console.error('Error parsing chunk:', e);
          }
        }
      }
    } catch (error) {
      let message = isAr ? 'خطأ أثناء تهيئة النظام' : 'Error during system initialization';
      let details = error instanceof Error ? error.message : String(error);
      let solution = isAr ? 'يرجى مراجعة إعدادات السيرفر وصلاحيات المستخدم' : 'Please check server settings and user permissions';

      try {
        const parsedError = JSON.parse(details);
        message = parsedError.message;
        details = parsedError.details;
        solution = parsedError.solution;
      } catch (e) {}

      setErrorInfo({ message, details, solution });
      toast.error(message);
      setInitializing(false);
    }
  };

  const handleDevMode = async () => {
    try {
      const electronAPI = (window as any).electronAPI;
      // نستخدم المسار الحالي من المتصفح أو نتركه للمسار الافتراضي في Main
      const currentPath = window.location.pathname.split('/').slice(0, -1).join('/') || '/';
      
      if (electronAPI?.runElectronDev) {
        await electronAPI.runElectronDev(currentPath);
        toast.success(isAr ? 'تم تشغيل وضع التطوير بنجاح' : 'Development mode started successfully');
        return;
      }

      // إذا لم يكن Electron متاحاً (بيئة متصفح عادية)
      toast.error(isAr ? 'هذه الخاصية متاحة فقط داخل نسخة البرنامج' : 'This feature is only available in the Desktop app');
    } catch (error) {
      console.error('Error in dev mode:', error);
      toast.error(isAr ? 'خطأ في تشغيل وضع التطوير' : 'Error starting development mode');
    }
  };

  const handleLocalMode = async () => {
    if (showLocalSetup) {
      if (!emailConfig.systemEmail || !emailConfig.systemEmailPassword) {
        toast.error(isAr ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور' : 'Please enter email and password');
        return;
      }

      setLoading(true);
      setErrorInfo(null);
      try {
        const origin = window.location.origin && window.location.origin.startsWith('http')
          ? window.location.origin.replace(/\/$/, '')
          : null;

        const localHostname = window.location.hostname;
        const localIpEndpoint = (localHostname && localHostname !== 'localhost' && localHostname !== '127.0.0.1' && /^(\d+\.\d+\.\d+\.\d+)$/.test(localHostname))
          ? `http://${localHostname}:3000/api/config/local`
          : null;

        const endpoints = [
          origin ? `${origin}/api/config/local` : null,
          localIpEndpoint,
          'http://127.0.0.1:3000/api/config/local',
          'http://127.0.0.1:3000/api/config/local/',
          'http://localhost:3000/api/config/local',
          'http://localhost:3000/api/config/local/',
          '/api/config/local'
        ].filter(Boolean) as string[];

        let response: Response | null = null;
        let lastError: Error | null = null;

        for (const endpoint of endpoints) {
          try {
            const init = {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' }
            } as const;

            response = endpoint.startsWith('http')
              ? await fetch(endpoint, init)
              : await fetchApi(endpoint, init);

            if (response.ok || response.status >= 400) {
              break;
            }
          } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            console.warn(`Local mode endpoint failed: ${endpoint}`, error);
          }
        }

        if (!response) {
          throw lastError || new Error('No response from local mode endpoints');
        }

        if (response.ok) {
          toast.success(isAr ? 'تم تفعيل نمط الإنترنت المحلي بنجاح' : 'Local Internet Mode activated successfully');
          toast.info(isAr ? 'جاري تشغيل واجهة Electron...' : 'Starting Electron interface...');
          updateSettings({ 
            isServerLinked: false,
            serverUrl: window.location.origin,
            dbServerName: 'Localhost',
            dbName: 'LocalDB',
            emailAutomationEnabled: true,
            systemEmail: emailConfig.systemEmail,
            systemEmailPassword: emailConfig.systemEmailPassword,
            smtpHost: emailConfig.smtpHost,
            smtpPort: emailConfig.smtpPort
          });
          setIsConfigured(true);
        } else {
          const errorData = await response.json().catch(() => ({}));
          setErrorInfo({
            message: isAr ? 'فشل تفعيل النمط المحلي' : 'Failed to activate local mode',
            details: errorData.error || errorData.message || `HTTP ${response.status}`,
            solution: isAr
              ? 'تأكد من تشغيل الخادم المحلي في مجلد المشروع باستخدام npm run dev، ثم حاول مرة أخرى.'
              : 'Make sure the local backend is running from the project folder with npm run dev, then try again.'
          });
          toast.error(isAr ? 'فشل تفعيل النمط المحلي' : 'Failed to activate local mode');
        }
      } catch (error) {
        setErrorInfo({
          message: isAr ? 'فشل تفعيل النمط المحلي' : 'Failed to activate local mode',
          details: error instanceof Error ? error.message : String(error),
          solution: isAr
            ? 'إذا كان الخادم المحلي غير متاح، شغّل المشروع من مجلد المصدر الصحيح ثم حاول مرة أخرى.'
            : 'If the local backend is unavailable, run the project from the correct source folder and try again.'
        });
        toast.error(isAr ? 'فشل تفعيل النمط المحلي' : 'Failed to activate local mode');
      } finally {
        setLoading(false);
      }
    } else {
      setShowLocalSetup(true);
    }
  };

  const handleSkipServerSetup = () => {
    if (!appContext) {
      const message = isAr
        ? 'تعذر تفعيل قاعدة البيانات المحلية بسبب عدم تحميل إعدادات التطبيق.'
        : 'Could not enable the local database because application settings are unavailable.';
      setErrorInfo({ message });
      toast.error(message);
      return;
    }

    const localSettings = {
      ...appContext.settings,
      serverUrl: 'http://localhost:3000',
      isServerLinked: false,
      dbServerName: 'Localhost',
      dbName: 'LocalDB'
    };

    if (
      !setLocalStorageItem('zanoun_shared_mode', 'false') ||
      !setLocalStorageItem('zanoun_local_server_data', 'true') ||
      !setLocalStorageItem('zanoun_app_settings', JSON.stringify(localSettings))
    ) {
      const message = isAr
        ? 'تعذر حفظ وضع البيانات المحلية على هذا الجهاز. تحقق من مساحة التخزين ثم أعد المحاولة.'
        : 'Could not save local data mode on this device. Check available storage and try again.';
      setErrorInfo({ message });
      toast.error(message);
      return;
    }

    clearClientSession();
    updateSettings({
      serverUrl: localSettings.serverUrl,
      isServerLinked: false,
      dbServerName: localSettings.dbServerName,
      dbName: localSettings.dbName
    });
    toast.success(isAr ? 'سيتم استخدام البيانات المحلية على هذا الجهاز' : 'This device will use its local data');
    setIsConfigured(true);
  };

  if (!showSetup || isAuthenticated) {
    return <>{children}</>;
  }

  if (loading || !isSettingsLoaded) {
    return (
      <LoadingPanel
        isAr={isAr}
        title={isScanning
          ? (isAr ? 'جاري البحث عن السيرفر' : 'Searching for server')
          : (isAr ? 'جاري تهيئة النظام' : 'Initializing system')}
        message={isScanning
          ? (isAr ? 'يتم فحص الشبكة للعثور على السيرفر...' : 'Scanning the network for the server...')
          : (isAr ? 'يتم تجهيز إعدادات التطبيق...' : 'Preparing application settings...')}
        detail={isScanning
          ? `${isAr ? 'فحص النطاق' : 'Scanning subnet'}: ${currentScanningSubnet}.*`
          : undefined}
        progress={isScanning ? scanProgress : undefined}
      />
    );
  }

  if (isConfigured) {
    return <>{children}</>;
  }

  return (
    <div className="fixed inset-0 z-[2147483647] overflow-x-hidden overflow-y-auto overscroll-y-contain bg-[var(--zanoun-background)] p-4 font-mono text-slate-800 pointer-events-auto" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties & { WebkitAppRegion: 'no-drag' }}>
      <div className="flex min-h-full w-full justify-center py-8">
      <div className="my-auto w-full max-w-2xl space-y-8">
        <div className="text-center space-y-4 mb-12">
          <a
            href={window.location.pathname}
            className="inline-flex text-sm font-bold text-blue-700 hover:text-blue-900"
          >
            {isAr ? 'العودة إلى تسجيل الدخول' : 'Back to sign in'}
          </a>
          <h1 className="text-5xl font-bold tracking-wider text-blue-900">الشكل الاحترافي للنظام</h1>
          <h2 className="text-3xl text-blue-700">أول تشغيل للبرنامج</h2>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/90 border border-blue-200 rounded-2xl shadow-[0_20px_60px_rgba(37,99,235,0.14)] overflow-hidden p-8 relative backdrop-blur-sm"
        >
          {/* Top Left Icon */}
          <div className="absolute top-6 left-6 text-blue-500">
            <Terminal size={24} />
          </div>

          {/* Top Right Label */}
          <div className="absolute top-6 right-8 text-blue-600 text-lg">
            التعليمات البرمجية
          </div>

          <div className="mt-12 space-y-10">
            {setupMode === 'ask' ? (
              <div className="space-y-12">
                <div className="text-center space-y-4">
                  <Server size={64} className="mx-auto text-blue-500 mb-6" />
                  <h3 className="text-3xl font-bold text-blue-900">
                    {isAr ? 'هل هذا الجهاز هو السيرفر الرئيسي؟' : 'Is this machine the Main Server?'}
                  </h3>
                  <p className="text-slate-700 text-lg">
                    {isAr 
                      ? 'سيقوم النظام بتهيئة قاعدة البيانات والإعدادات تلقائياً إذا كان هذا هو السيرفر.' 
                      : 'The system will automatically initialize the database and settings if this is the server.'}
                  </p>

                  {serverDetection && (
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 flex items-center justify-between text-sm">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-500/20 rounded-lg">
                          <Monitor size={18} className="text-blue-400" />
                        </div>
                        <div>
                          <p className="text-gray-400">{isAr ? 'تم رصد الجهاز:' : 'Detected Machine:'}</p>
                          <p className="font-bold text-blue-400">{serverDetection.hostname} ({serverDetection.ip})</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-green-400">
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                        <span>{isAr ? 'SQL Server جاهز' : 'SQL Server Ready'}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-6">
                  <button
                    type="button"
                    onClick={handleAutoSetup}
                    className="group relative z-0 flex cursor-pointer flex-col items-center gap-4 overflow-hidden rounded-2xl bg-blue-600 p-8 text-white transition-all duration-300 hover:bg-blue-500 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
                  >
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-blue-400/20 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
                    <CheckCircle size={32} className="!text-white" />
                    <div className="text-center">
                      <span className="!text-white text-2xl font-bold block mb-1">{isAr ? 'نعم، هذا هو السيرفر' : 'Yes, this is the Server'}</span>
                      <span className="text-sm text-blue-200 opacity-70">
                        {isAr ? '(سيتم التثبيت التلقائي بنقرة واحدة)' : '(One-click automatic installation)'}
                      </span>
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setSetupMode('client')}
                      className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-6 text-slate-700 transition-all hover:bg-blue-100 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
                    >
                      <Globe size={24} className="text-blue-600" />
                      <span className="font-bold">{isAr ? 'لا، هذا جهاز فرعي' : 'No, this is a Client'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSetupMode('server')}
                      className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-6 text-slate-700 transition-all hover:bg-blue-100 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
                    >
                      <Database size={24} className="text-blue-600" />
                      <span className="font-bold">{isAr ? 'إعداد يدوي متقدم' : 'Advanced Manual Setup'}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-6 border-t border-blue-100 flex flex-col gap-4 justify-center items-center">
                  <button
                    type="button"
                    onClick={handleSkipServerSetup}
                    className="flex cursor-pointer items-center gap-2 text-slate-500 transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                  >
                    <Play size={14} className="rotate-180" />
                    <span>{isAr ? 'تشغيل بالبيانات المحلية (بدون SQL Server أو سيرفر خارجي)' : "Use local data (no SQL or external server)"}</span>
                  </button>
                  
                  <button
                    type="button"
                    onClick={handleDevMode}
                    className="flex cursor-pointer items-center gap-2 text-slate-500 transition-colors hover:text-green-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-300"
                  >
                    <Terminal size={14} />
                    <span>{isAr ? 'تشغيل بنمط الإنترنت المحلي (تطوير)' : 'Run in Local Internet Mode (Development)'}</span>
                  </button>
                </div>
              </div>
            ) : setupMode === 'client' ? (
              <div className="space-y-8">
                <div className="text-center space-y-2">
                  <h3 className="text-2xl font-bold text-blue-400">{isAr ? 'الربط بالسيرفر الرئيسي' : 'Link to Main Server'}</h3>
                  <p className="text-gray-500">{isAr ? 'سيقوم النظام بالبحث عن السيرفر في الشبكة تلقائياً أو يمكنك إدخاله يدوياً' : 'System will search for server automatically or you can enter it manually'}</p>
                </div>

                {isScanning ? (
                  <div className="py-8 space-y-6">
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                        <motion.div 
                          className="bg-blue-500 h-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${scanProgress}%` }}
                        />
                      </div>
                      <div className="flex items-center gap-3 text-blue-400 animate-pulse">
                        <Globe size={20} className="animate-spin" />
                        <span className="font-bold">{isAr ? 'جاري فحص الشبكة المحلية...' : 'Scanning local network...'} {scanProgress}%</span>
                      </div>
                      <button
                        type="button"
                        onClick={cancelNetworkScan}
                        className="rounded-lg border border-blue-300 px-4 py-2 text-sm font-bold text-blue-700 transition-colors hover:bg-blue-50"
                      >
                        {isAr ? 'إيقاف البحث وإدخال العنوان يدوياً' : 'Stop scanning and enter the address manually'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6 text-xl">
                    <div className="flex items-center gap-4">
                      <label className="w-48 text-gray-300">{isAr ? 'عنوان السيرفر:' : 'Server IP:'}</label>
                      <div className="flex-1 flex items-center gap-2">
                        <span className="text-gray-600 font-bold">[</span>
                        <input 
                          type="text"
                          value={config.serverName}
                          onChange={(e) => setConfig({ ...config, serverName: e.target.value })}
                          className="flex-1 bg-transparent border-none outline-none text-[#e0e0e0] py-1 font-bold placeholder:text-gray-800"
                          placeholder="192.168.1.10"
                        />
                        <span className="text-gray-600 font-bold">]</span>
                      </div>
                    </div>

                    <button 
                      onClick={() => scanNetwork()}
                      className="w-full flex items-center justify-center gap-3 p-4 border border-blue-500/30 bg-blue-500/5 hover:bg-blue-500/10 rounded-xl transition-all text-blue-400"
                    >
                      <Globe size={18} />
                      <span className="font-bold">{isAr ? 'بحث تلقائي عن السيرفر 🔍' : 'Auto-Search for Server 🔍'}</span>
                    </button>
                  </div>
                )}

                <div className="pt-8 flex flex-col gap-4">
                  <button 
                    onClick={() => handleClientSetup()}
                    disabled={testing || isScanning}
                    className="bg-blue-600 hover:bg-blue-500 p-4 rounded-xl font-bold transition-all disabled:opacity-50"
                  >
                    {testing ? (isAr ? 'جاري الاتصال...' : 'Connecting...') : (isAr ? 'اتصال الآن' : 'Connect Now')}
                  </button>
                  <button 
                    onClick={() => setSetupMode('ask')}
                    className="text-slate-500 hover:text-blue-600 transition-colors"
                  >
                    {isAr ? 'رجوع' : 'Back'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h3 className="text-2xl text-blue-800 border-b border-blue-200 pb-4 inline-block">
                  {isAr ? 'إعداد الاتصال اليدوي بالسيرفر' : 'Manual Server Connection Setup'}
                </h3>

            <AnimatePresence>
              {errorInfo && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-red-900/20 border border-red-500/50 rounded-lg p-6 space-y-4"
                >
                  <div className="flex items-start gap-3 text-red-600">
                    <div className="mt-1">
                      <Lock size={20} />
                    </div>
                    <div className="space-y-2">
                      <p className="font-bold text-xl text-red-700">{errorInfo.message}</p>
                      {errorInfo.details && (
                        <p className="text-red-500/80 text-sm font-mono break-all">
                          {isAr ? 'التفاصيل: ' : 'Details: '} {errorInfo.details}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  {errorInfo.solution && (
                    <div className="bg-blue-50 rounded p-4 border-l-4 border-blue-500">
                      <p className="text-blue-700 font-bold mb-2 flex items-center gap-2">
                        <Play size={14} className="rotate-180" />
                        {isAr ? 'طريقة الحل المقترحة:' : 'Suggested Solution:'}
                      </p>
                      <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                        {errorInfo.solution}
                      </p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {initializing ? (
              <LoadingPanel
                variant="compact"
                isAr={isAr}
                title={stepLabel}
                message={isAr ? 'يرجى إبقاء التطبيق مفتوحاً حتى اكتمال الإعداد.' : 'Keep the application open until setup is complete.'}
              >
                <div className="flex justify-center gap-2">
                  {['connecting', 'checking_requirements', 'configuring_firewall', 'checking_db', 'creating_db', 'creating_user', 'creating_tables', 'optimizing', 'saving_config'].map((step) => (
                    <div
                      key={step}
                      className={`h-2.5 w-2.5 rounded-full transition-colors duration-500 ${
                        currentStep === step ? 'bg-[#702638] shadow-[0_0_10px_rgba(112,38,56,0.35)]' : 'bg-[#D5B58C]/50'
                      }`}
                    />
                  ))}
                </div>
              </LoadingPanel>
            ) : showLocalSetup ? (
              <div className="space-y-8">
                <div className="text-center space-y-2">
                  <h3 className="text-2xl font-bold text-blue-400">{isAr ? 'إعداد البريد الإلكتروني للنمط المحلي' : 'Local Mode Email Setup'}</h3>
                  <p className="text-gray-500">{isAr ? 'سيتم استخدام هذا البريد لإرسال التقارير والرسائل تلقائياً' : 'This email will be used to send reports and messages automatically'}</p>
                </div>

                <div className="space-y-6 text-xl">
                  {/* System Email */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">{isAr ? 'بريد النظام:' : 'System Email:'}</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="email"
                        value={emailConfig.systemEmail}
                        onChange={(e) => setEmailConfig({ ...emailConfig, systemEmail: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="zanounsystems@gmail.com"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>

                  {/* App Password */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">{isAr ? 'كلمة المرور:' : 'Password:'}</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="password"
                        value={emailConfig.systemEmailPassword}
                        onChange={(e) => setEmailConfig({ ...emailConfig, systemEmailPassword: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="••••••••••••••••"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>

                  {/* SMTP Host */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">SMTP Host:</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="text"
                        value={emailConfig.smtpHost}
                        onChange={(e) => setEmailConfig({ ...emailConfig, smtpHost: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="smtp.gmail.com"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>
                </div>

                <div className="pt-8 flex flex-col gap-4">
                  <button 
                    onClick={handleLocalMode}
                    className="flex items-center gap-3 text-blue-600 hover:text-blue-500 transition-colors"
                  >
                    <span className="text-blue-600 font-bold">[</span>
                    <span className="font-bold">{isAr ? 'تأكيد التشغيل بالنمط المحلي' : 'Confirm Local Mode Activation'}</span>
                    <span className="text-blue-600 font-bold">]</span>
                  </button>
                  <button 
                    onClick={() => setShowLocalSetup(false)}
                    className="flex items-center gap-3 text-slate-500 hover:text-blue-600 transition-colors"
                  >
                    <span className="text-blue-600 font-bold">[</span>
                    <span className="font-bold">{isAr ? 'العودة لإعدادات السيرفر' : 'Back to Server Setup'}</span>
                    <span className="text-blue-600 font-bold">]</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-6 text-xl">
                  {/* Server Name */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">Server Name:</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="text"
                        value={config.serverName}
                        onChange={(e) => setConfig({ ...config, serverName: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="192.168.1.10"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>

                  {/* Database Name */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">Database Name:</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="text"
                        value={config.databaseName}
                        onChange={(e) => setConfig({ ...config, databaseName: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="ZanounDB"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>

                  {/* User Name */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">User Name:</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="text"
                        value={config.userName}
                        onChange={(e) => setConfig({ ...config, userName: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="hassanzanoun"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>

                  {/* Password */}
                  <div className="flex items-center gap-4">
                    <label className="w-48 text-slate-700">Password:</label>
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-blue-600 font-bold">[</span>
                      <input 
                        type="password"
                        value={config.password}
                        onChange={(e) => setConfig({ ...config, password: e.target.value })}
                        className="flex-1 bg-transparent border-none outline-none text-slate-800 py-1 font-bold placeholder:text-slate-400"
                        placeholder="*****"
                      />
                      <span className="text-blue-600 font-bold">]</span>
                    </div>
                  </div>
                </div>

                <div className="pt-8 space-y-4 text-xl">
                  <button 
                    onClick={handleTestConnection}
                    disabled={testing}
                    className="flex items-center gap-3 text-slate-600 hover:text-blue-600 transition-colors disabled:opacity-50"
                  >
                    <span className="text-blue-600 font-bold">[</span>
                    <span className="font-bold">اختبار الاتصال بالسيرفر</span>
                    <span className="text-blue-600 font-bold">]</span>
                  </button>

                  <button 
                    onClick={handleInitialize}
                    className="flex items-center gap-3 text-slate-600 hover:text-blue-600 transition-colors"
                  >
                    <span className="text-blue-600 font-bold">[</span>
                    <span className="font-bold">تهيئة النظام وقاعدة البيانات</span>
                    <span className="text-blue-600 font-bold">]</span>
                  </button>

                  <button 
                    type="button"
                    onClick={handleSkipServerSetup}
                    className="flex items-center gap-3 text-slate-600 hover:text-blue-600 transition-colors"
                  >
                    <span className="text-blue-600 font-bold">[</span>
                    <span className="font-bold">{isAr ? 'تخطي واستخدام البيانات المحلية' : 'Skip and use local data'}</span>
                    <span className="text-blue-600 font-bold">]</span>
                  </button>

                  <div className="mt-4 pt-4 border-t border-blue-100 flex justify-between items-center">
                    <button 
                      onClick={handleLocalMode}
                      className="flex items-center gap-3 text-blue-600 hover:text-blue-500 transition-colors"
                    >
                      <Globe size={18} />
                      <span className="font-bold">{isAr ? 'تشغيل بنمط الإنترنت المحلي' : 'Run in Local Internet Mode'}</span>
                    </button>
                    <button 
                      onClick={() => setSetupMode('ask')}
                      className="text-slate-500 hover:text-blue-600 transition-colors"
                    >
                      {isAr ? 'رجوع' : 'Back'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
      </motion.div>
      </div>
      </div>
    </div>
);
};
