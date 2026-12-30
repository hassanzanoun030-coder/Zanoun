import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, XCircle, Mail, Clock, CheckCircle, RotateCcw, AlertCircle, Send, Globe } from 'lucide-react';
import { useApp } from '../AppContext';
import { toast } from 'sonner';
import { soundService } from '@services/soundService';
import { emailService } from '@services/emailService';
import { FullPageModal } from './common/FullPageModal';

export const EmailSettingsModal: React.FC = () => {
  const { 
    user, 
    isAr, 
    saveUser, 
    showEmailSettingsModal, 
    setShowEmailSettingsModal,
    settings,
    sendInboxMessage,
    fetchApi,
    updateSettings
  } = useApp();

  const [emailSettings, setEmailSettings] = useState({
    email: '',
    password: '',
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    isActivated: false,
    isLocalMode: false
  });

  const containerRef = useRef<HTMLDivElement>(null);
  useArrowNavigation(containerRef);

  const [isVerifying, setIsVerifying] = useState(false);
  const [isPersisting, setIsPersisting] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [verificationError, setVerificationError] = useState<{ ar: string, en: string } | null>(null);

  // مرجع لإدارة وإلغاء الطلبات المعلقة عند إغلاق المودال أو بدء طلب جديد
  const abortControllerRef = useRef<AbortController | null>(null);

  // مرجع لحفظ القيم الحالية للإعدادات لضمان استقرار الدوال البرمجية في الذاكرة
  const settingsRef = useRef(emailSettings);
  
  // مزامنة المرجع عند كل تغيير في الحالة
  useEffect(() => {
    settingsRef.current = emailSettings;
  }, [emailSettings]);

  const getNewSignal = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    return controller.signal;
  }, []);

  // تنظيف الطلبات عند إغلاق المودال لخفض استهلاك الذاكرة ومنع تحديث الحالة لمكون غير مرئي
  useEffect(() => {
    if (!showEmailSettingsModal) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      // إعادة تعيين حالات التحميل والخطأ عند الإغلاق
      setIsVerifying(false);
      setIsPersisting(false);
      setIsTestingConnection(false);
      setVerificationError(null);
    }
  }, [showEmailSettingsModal]);

  useEffect(() => {
    if (user) {
      const defaultSettings = {
        email: user.email || '',
        password: '',
        imapHost: 'imap.gmail.com',
        imapPort: 993,
        smtpHost: 'smtp.gmail.com',
        smtpPort: 465,
        isActivated: false,
        isLocalMode: user.emailSettings?.isLocalMode ?? false
      };
      
      if (user.emailSettings) {
        setEmailSettings({
          ...defaultSettings,
          ...user.emailSettings
        });
      } else {
        setEmailSettings(defaultSettings);
      }
    }
  }, [user, user?.emailSettings]);

  // دالة موحدة ومستقرة لتحديث الحقول دون إعادة رندرة الدوال الأخرى
  const handleInputChange = useCallback((field: string, value: any) => {
    setEmailSettings(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleVerifyEmail = useCallback(async () => {
    const signal = getNewSignal();
    const current = settingsRef.current;
    setIsVerifying(true);
    setVerificationError(null);
    
    if (!current.email.includes('@')) {
      setVerificationError({
        ar: 'البريد الإلكتروني غير صالح. يرجى التأكد من كتابة البريد بشكل صحيح.',
        en: 'Invalid email address. Please make sure the email is written correctly.'
      });
      setIsVerifying(false);
      return;
    }

    if (!current.isLocalMode && !current.password) {
      setVerificationError({
        ar: 'كلمة المرور مطلوبة. يرجى إدخال كلمة مرور البريد الإلكتروني.',
        en: 'Password is required. Please enter your email password.'
      });
      setIsVerifying(false);
      return;
    }

    try {
      const mockSettings: any = {
        systemEmail: current.email,
        systemEmailPassword: current.isLocalMode ? 'local-mode' : current.password,
        smtpHost: current.smtpHost,
        smtpPort: current.smtpPort,
        companyName: settings.companyName || user?.username || 'System',
        isLocalMode: current.isLocalMode
      };

      const success = await emailService.verifyEmail(mockSettings, isAr);
      
      if (success) {
        if (signal.aborted) return;

        setEmailSettings(prev => ({ ...prev, isActivated: true }));
        
        if (user) {
          const updatedUser = {
            ...user,
            emailSettings: {
              ...current,
              isActivated: true
            }
          };
          await saveUser(updatedUser);
        }

        await sendInboxMessage({
          to: current.email,
          subject: isAr ? 'تأكيد تفعيل البريد الإلكتروني' : 'Email Activation Confirmation',
          body: isAr 
            ? `تم تفعيل إعدادات البريد الإلكتروني بنجاح للبريد: ${current.email}. يمكنك الآن استلام الإشعارات والرسائل.`
            : `Email settings have been successfully activated for: ${current.email}. You can now receive notifications and messages.`,
          category: 'general'
        });
        
        toast.success(isAr ? 'تم ربط البريد تلقائيًا وحفظ الإعدادات.' : 'Email linked automatically and settings saved.');
        setShowEmailSettingsModal(false);
        soundService.playSuccess();
      } else {
        if (!signal.aborted) setVerificationError({
          ar: 'فشل التحقق من إعدادات البريد. يرجى التأكد من صحة البيانات.',
          en: 'Email settings verification failed. Please ensure the data is correct.'
        });
      }
    } catch (error: any) {
      if (error.name === 'AbortError') return;
      console.error('Verification error:', error);
      if (!signal.aborted) setVerificationError({
        ar: `حدث خطأ أثناء التحقق: ${error.message || 'خطأ غير معروف'}`,
        en: `An error occurred during verification: ${error.message || 'Unknown error'}`
      });
    } finally {
      if (!signal.aborted) setIsVerifying(false);
    }
  }, [settings.companyName, user, isAr, saveUser, sendInboxMessage, setShowEmailSettingsModal, getNewSignal]);

  const persistDefaultsToServer = useCallback(async (externalSignal?: AbortSignal) => {
    const signal = externalSignal || getNewSignal();
    const current = settingsRef.current;
    setIsPersisting(true);
    setVerificationError(null);

    try {
      // التحقق من حالة المنفذ 3000 (استجابة السيرفر) قبل محاولة الحفظ
      const isPortActive = await fetchApi('/api/discovery', { 
        signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]) 
      }).then(res => res.ok).catch(() => false);

      if (signal.aborted) return false;

      if (!isPortActive) {
        setVerificationError({
          ar: 'المنفذ 3000 غير مستجيب. يرجى التأكد من تشغيل الخادم الرئيسي (Backend) على جهاز السيرفر والسماح بالاتصال في جدار الحماية.',
          en: 'Port 3000 is not responding. Please ensure the Backend server is running and allowed in the firewall.'
        });
        return false;
      }

      const payload: any = {
        systemEmail: current.email,
        systemEmailPassword: current.isLocalMode ? 'local-mode' : current.password,
        smtpHost: current.smtpHost,
        smtpPort: current.smtpPort,
        isLocalMode: current.isLocalMode
      };

      const res = await fetchApi('/api/settings/save-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal
      });

      if (signal.aborted) return false;
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (!signal.aborted) setVerificationError({
          ar: `خطأ من الخادم: ${data.error || 'فشل حفظ الإعدادات كافتراضية'}`,
          en: `Server error: ${data.error || 'Failed to persist default settings'}`
        });
        return false;
      }

      if (data.settings) {
        updateSettings(data.settings);
      }
      return true;
    } catch (err: any) {
      console.error('Failed to persist defaults:', err);
      setVerificationError({
        ar: `فشل الاتصال بالخادم الرئيسي (API). تأكد من تشغيل البرنامج كمسؤول على جهاز السيرفر.`,
        en: `Failed to connect to the main server (API). Ensure the app is running as Admin on the server machine.`
      });
      return false;
    } finally {
      setIsPersisting(false);
    }
  }, [isAr, fetchApi, updateSettings, setIsPersisting, setVerificationError]);

  const handleSaveAndTest = useCallback(async () => {
    const signal = getNewSignal();
    if (!user) return;
    const current = settingsRef.current;
    
    // Validate before proceeding
    if (!current.email.includes('@')) {
      setVerificationError({
        ar: 'البريد الإلكتروني غير صالح.',
        en: 'Invalid email address.'
      });
      return;
    }

    setIsVerifying(true);
    setVerificationError(null);

    const ok = await persistDefaultsToServer(signal);
    if (!ok) {
      setIsVerifying(false);
      return;
    }

    try {
      const mockSettings: any = {
        systemEmail: current.email,
        systemEmailPassword: current.isLocalMode ? 'local-mode' : current.password,
        smtpHost: current.smtpHost,
        smtpPort: current.smtpPort,
        companyName: settings.companyName || user?.username || 'System',
        isLocalMode: current.isLocalMode
      };

      const success = await emailService.verifyEmail(mockSettings, isAr);
      if (signal.aborted) return;

      if (success) {
        const finalSettings = { ...current, isActivated: true };
        setEmailSettings(finalSettings);
        
        const updatedUser = { ...user, emailSettings: finalSettings };
        await saveUser(updatedUser);
        
        toast.success(isAr ? 'تم حفظ الإعدادات واختبار البريد بنجاح' : 'Settings saved and test email sent successfully');
        soundService.playSuccess();
        setShowEmailSettingsModal(false);
      } else {
        if (!signal.aborted) setVerificationError({
          ar: 'فشل التحقق من إعدادات البريد. يرجى التأكد من صحة البيانات.',
          en: 'Email settings verification failed. Please ensure the data is correct.'
        });
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      console.error('Save and test failed:', err);
      if (!signal.aborted) setVerificationError({
        ar: `حدث خطأ غير متوقع: ${err.message || 'فشل الاتصال'}`,
        en: `Unexpected error: ${err.message || 'Connection failed'}`
      });
    } finally {
      if (!signal.aborted) setIsVerifying(false);
    }
  }, [user, persistDefaultsToServer, settings.companyName, isAr, saveUser, setShowEmailSettingsModal, getNewSignal]);

  const handleManualTestEmail = useCallback(async () => {
    const signal = getNewSignal();
    const current = settingsRef.current;
    setIsVerifying(true);
    setVerificationError(null);

    if (!current.email.includes('@')) {
      setVerificationError({
        ar: 'البريد الإلكتروني غير صالح للإختبار.',
        en: 'Invalid email address for testing.'
      });
      setIsVerifying(false);
      return;
    }

    try {
      const mockSettings: any = {
        systemEmail: current.email,
        systemEmailPassword: current.isLocalMode ? 'local-mode' : current.password,
        smtpHost: current.smtpHost,
        smtpPort: current.smtpPort,
        companyName: settings.companyName || user?.username || 'System',
        isLocalMode: current.isLocalMode
      };

      const success = await emailService.verifyEmail(mockSettings, isAr);
      if (signal.aborted) return;

      if (success) {
        toast.success(isAr ? 'تم إرسال بريد الاختبار بنجاح. الإعدادات صحيحة.' : 'Test email sent successfully. Settings are correct.');
        soundService.playSuccess();
      } else {
        if (!signal.aborted) setVerificationError({
          ar: 'فشل إرسال بريد الاختبار. يرجى التأكد من صحة البيانات وكلمة المرور.',
          en: 'Test email failed. Please ensure the data and password are correct.'
        });
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      console.error('Manual test failed:', err);
      if (!signal.aborted) setVerificationError({
        ar: `خطأ في الإرسال: ${err.message || 'فشل الاتصال'}`,
        en: `Send error: ${err.message || 'Connection failed'}`
      });
    } finally {
      if (!signal.aborted) setIsVerifying(false);
    }
  }, [settings.companyName, user, isAr, getNewSignal]);

  const handleTestServerConnection = useCallback(async () => {
    const signal = getNewSignal();
    setIsTestingConnection(true);
    setVerificationError(null);
    try {
      const response = await fetchApi('/api/discovery', {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)])
      });
      
      if (signal.aborted) return;

      if (response.ok) {
        const data = await response.json();
        if (data.isAdFactoryServer) {
          toast.success(isAr ? 'الاتصال بالسيرفر ناجح ومستقر.' : 'Server connection successful and stable.');
          soundService.playSuccess();
        } else {
          throw new Error('Invalid server type');
        }
      } else {
        throw new Error('Connection failed');
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      if (!signal.aborted) setVerificationError({
        ar: 'تعذر الاتصال بالسيرفر. تأكد من أن السيرفر يعمل ومن إعدادات الشبكة والجدار الناري.',
        en: 'Could not connect to server. Ensure the server is running and check network/firewall settings.'
      });
      soundService.playError();
    } finally {
      if (!signal.aborted) setIsTestingConnection(false);
    }
  }, [isAr, fetchApi, getNewSignal]);

  return (
    <AnimatePresence>
      {showEmailSettingsModal && (
        <FullPageModal isOpen={showEmailSettingsModal} onClose={() => setShowEmailSettingsModal(false)} contentClassName="max-w-md overflow-hidden">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col"
          >
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-accent/10 text-accent rounded-xl">
                  <Settings size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-black text-gray-800">
                      {isAr ? 'إعدادات البريد الإلكتروني' : 'Email Settings'}
                    </h3>
                    
                    {/* مؤشر حالة الاتصال الجديد */}
                    <div className="flex items-center">
                      {isPersisting ? (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-orange-50 text-orange-600 border border-orange-100 animate-pulse">
                          <RotateCcw size={10} className="animate-spin" />
                          <span className="text-[8px] font-black uppercase tracking-tighter">
                            {isAr ? 'جاري الحفظ...' : 'Saving...'}
                          </span>
                        </div>
                      ) : isVerifying ? (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 animate-pulse">
                          <RotateCcw size={10} className="animate-spin" />
                          <span className="text-[8px] font-black uppercase tracking-tighter">
                            {isAr ? 'جاري الفحص...' : 'Verifying...'}
                          </span>
                        </div>
                      ) : emailSettings.isActivated ? (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
                          <CheckCircle size={10} />
                          <span className="text-[8px] font-black uppercase tracking-tighter">
                            {isAr ? 'متصل' : 'Connected'}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-gray-50 text-gray-400 border border-gray-100">
                          <AlertCircle size={10} />
                          <span className="text-[8px] font-black uppercase tracking-tighter">
                            {isAr ? 'غير نشط' : 'Inactive'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    {isAr 
                      ? `الوضع الحالي: ${emailSettings.isLocalMode ? 'خادم محلي' : 'خادم Gmail'}` 
                      : `Current Mode: ${emailSettings.isLocalMode ? 'Local Server' : 'Gmail Server'}`
                    }
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowEmailSettingsModal(false)}
                className="p-2 hover:bg-gray-100 rounded-xl transition-all text-gray-400 hover:text-gray-600"
              >
                <XCircle size={20} />
              </button>
            </div>

            <div className="p-6 flex flex-col gap-4 overflow-y-auto max-h-[70vh]">
              {/* Mode Toggle */}
              <div className="bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-100 rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">
                      {isAr ? 'وضع الإعداد' : 'Configuration Mode'}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all ${
                        !emailSettings.isLocalMode ? 'bg-accent text-white' : 'bg-white text-gray-600'
                      }`}>
                        Gmail
                      </span>
                      <button
                        onClick={() => setEmailSettings(prev => ({
                          ...prev,
                          isLocalMode: !prev.isLocalMode,
                          smtpPort: !prev.isLocalMode ? 1025 : 465,
                          smtpHost: !prev.isLocalMode ? 'localhost' : 'smtp.gmail.com'
                        }))}
                        className="relative w-12 h-7 bg-gray-200 rounded-full transition-all hover:bg-gray-300"
                      >
                        <div className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full transition-transform ${emailSettings.isLocalMode ? 'translate-x-5' : ''}`} />
                      </button>
                      <span className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all ${
                        emailSettings.isLocalMode ? 'bg-emerald-500 text-white' : 'bg-white text-gray-600'
                      }`}>
                        {isAr ? 'محلي' : 'Local'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] text-gray-500 font-bold leading-relaxed">
                      {emailSettings.isLocalMode 
                        ? (isAr ? 'استخدام خادم محلي (Mailhog)' : 'Using Local Server (Mailhog)') 
                        : (isAr ? 'استخدام حساب Gmail' : 'Using Gmail Account')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={emailSettings.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-accent transition-all outline-none"
                    placeholder={emailSettings.isLocalMode ? "admin@zanoun.local" : "example@gmail.com"}
                  />
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                </div>
              </div>

              {!emailSettings.isLocalMode && (
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      value={emailSettings.password}
                      onChange={(e) => handleInputChange('password', e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-accent transition-all outline-none"
                      placeholder="••••••••••••"
                    />
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                </div>
                <p className="text-[9px] text-gray-400 font-bold px-1">
                  {isAr 
                    ? '* استخدم كلمة المرور الخاصة بحساب البريد الإلكتروني.' 
                    : '* Use your email account password.'}
                </p>
              </div>
              )}

              {emailSettings.isLocalMode && (
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
                  <p className="text-[9px] font-bold text-emerald-700 leading-relaxed">
                    {isAr 
                      ? '💡 يعمل وضع البريد المحلي داخليًا داخل التطبيق بدون الحاجة لأي أوامر خارجية أو تشغيل خوادم.' 
                      : '💡 Local email mode operates inside the app without any external commands or server setup.'}
                  </p>
                </div>
              )}

              {!emailSettings.isLocalMode ? (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                    {isAr ? 'خادم IMAP' : 'IMAP Host'}
                  </label>
                  <input
                    type="text"
                    value={emailSettings.imapHost}
                    onChange={(e) => handleInputChange('imapHost', e.target.value)}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-accent transition-all outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                    {isAr ? 'منفذ IMAP' : 'IMAP Port'}
                  </label>
                  <input
                    type="number"
                    value={emailSettings.imapPort}
                    onChange={(e) => handleInputChange('imapPort', parseInt(e.target.value) || 0)}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-accent transition-all outline-none"
                  />
                </div>
              </div>
              ) : null}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                    {isAr ? 'خادم SMTP' : 'SMTP Host'}
                  </label>
                  <input
                    type="text"
                    value={emailSettings.smtpHost}
                    onChange={(e) => handleInputChange('smtpHost', e.target.value)}
                    disabled={emailSettings.isLocalMode}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-accent transition-all outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
                    {isAr ? 'منفذ SMTP' : 'SMTP Port'}
                  </label>
                  <input
                    type="number"
                    value={emailSettings.smtpPort}
                    onChange={(e) => handleInputChange('smtpPort', parseInt(e.target.value) || 0)}
                    disabled={emailSettings.isLocalMode}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold focus:bg-white focus:border-accent transition-all outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {verificationError && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3"
                >
                  <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={16} />
                  <div>
                    <p className="text-[11px] font-bold text-red-700 leading-relaxed">
                      {isAr ? verificationError.ar : verificationError.en}
                    </p>
                    <div className="mt-2 space-y-2">
                      <p className="text-[9px] font-black text-red-600 uppercase tracking-wider">
                        {isAr ? 'خطوات الحل المقترحة:' : 'Suggested Troubleshooting Steps:'}
                      </p>
                      <ul className="text-[8px] font-bold text-red-500 list-disc list-inside space-y-1">
                        <li>
                          {isAr 
                            ? 'تأكد من استخدام "كلمة مرور التطبيق" (16 حرفاً) وليس كلمة المرور العادية إذا كان التحقق بخطوتين مفعلاً.' 
                            : 'Ensure you are using an "App Password" (16 characters) instead of your regular password if 2-Step Verification is enabled.'}
                        </li>
                        <li>
                          <a 
                            href="https://myaccount.google.com/apppasswords" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="underline font-black text-red-700"
                          >
                            {isAr ? 'إنشاء كلمة مرور تطبيق جديدة' : 'Create a new App Password'}
                          </a>
                        </li>
                        <li>
                          {isAr 
                            ? 'إذا كنت متأكداً من كلمة المرور، فقد تحتاج إلى السماح بالدخول من هذا الخادم:' 
                            : 'If you are sure about the password, you may need to authorize access from this server:'}
                        </li>
                        <li>
                          <a 
                            href="https://accounts.google.com/DisplayUnlockCaptcha" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="underline font-black text-red-700"
                          >
                            {isAr ? 'فك حظر تسجيل الدخول (Unlock Captcha)' : 'Unlock Login Access (Unlock Captcha)'}
                          </a>
                        </li>
                      </ul>
                    </div>
                  </div>
                </motion.div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50/50">
              <button
                onClick={() => setShowEmailSettingsModal(false)}
                className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-all"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                onClick={handleTestServerConnection}
                disabled={isTestingConnection}
                className="px-4 py-2 text-xs font-bold bg-white border border-gray-200 text-blue-600 rounded-xl hover:bg-blue-50 transition-all disabled:opacity-50 flex items-center gap-2"
                title={isAr ? 'اختبار الربط مع السيرفر الرئيسي' : 'Test link with main server'}
              >
                {isTestingConnection ? <RotateCcw size={14} className="animate-spin" /> : <Globe size={14} />}
                {isAr ? 'فحص السيرفر' : 'Test Server'}
              </button>
              <button
                onClick={handleManualTestEmail}
                disabled={isVerifying}
                className="px-4 py-2 text-xs font-bold bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center gap-2"
                title={isAr ? 'اختبار الإعدادات دون حفظها' : 'Test settings without saving'}
              >
                <Mail size={14} />
                {isAr ? 'تجربة فقط' : 'Test Only'}
              </button>
              <button
                onClick={handleSaveAndTest}
                disabled={isVerifying || isPersisting}
                className="px-4 py-2 text-xs font-bold bg-accent text-white rounded-xl hover:bg-accent/90 transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {isPersisting || isVerifying ? <RotateCcw size={14} className="animate-spin" /> : <Send size={14} />}
                {isPersisting ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isVerifying ? (isAr ? 'جاري الفحص...' : 'Verifying...') : (isAr ? 'حفظ واختبار' : 'Save & Test')}
              </button>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default EmailSettingsModal;
