import React, { useState, useEffect, useContext } from 'react';
import { AppContext } from './AppContext';
import { licenseService, LicenseStatus } from './services/LicenseService'; // تأكد من مطابقة اسم الملف تماماً (Small/Capital)
import { getTrustedTime } from './src/services/trustedClock';
import { isSystemClockSynchronized } from './src/shared/licenseTrial';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Key, AlertTriangle, CheckCircle, Clock, Play, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';

import ZLogo from './components/ZLogo';

export const LicenseGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const appContext = useContext(AppContext);
  if (!appContext) {
    console.warn('LicenseGuard mounted without AppProvider. Rendering children without license enforcement.');
  }

  const setLicenseStatus = appContext?.setLicenseStatus ?? (() => {});
  const isAr = appContext?.isAr ?? false;
  const fallbackLogo = '/logo.png';
  const settings = appContext?.settings ?? {
    language: 'ar',
    currency: 'SAR',
    logo: fallbackLogo,
    logoSize: 120,
    printType: 'A4',
    printOrientation: 'portrait',
    customPrintWidth: 210,
    customPrintHeight: 297,
    notificationSound: 'modern',
    settingsPassword: '54321',
    pageFont: 'sans-serif',
    pageFontSize: 14,
    pageFontColor: '#000000',
    menuFont: 'sans-serif',
    menuSize: 14,
    iconFontSize: 16,
    mainMenuSize: 150,
    companyName: 'Zanoun',
    companyWebsite: '',
    developerName: 'Zanoun',
    developerEmail: 'zanounsystems@gmail.com',
    developerPhone: '+201009228334',
  } as any;
  const soundService = appContext?.soundService ?? { playSuccess: () => {}, playError: () => {}, playInfo: () => {} };
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [licenseKey, setLicenseKey] = useState('');
  const [activating, setActivating] = useState(false);
  const [fingerprint, setFingerprint] = useState('');
  const [isError, setIsError] = useState(false);
  // NOTE: Force-hide trial overlay in development for debugging.
  const [showTrialOverlay, setShowTrialOverlay] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(() => getTrustedTime() ?? Date.now());

  const checkLicense = async () => {
    try {
      const fp = await licenseService.getFingerprint();
      setFingerprint(fp);

      const result = await licenseService.checkLicense();
      setStatus(result);
      setCurrentTime(getTrustedTime() ?? Date.now());
    } catch (error) {
      console.error('Fatal license check error:', error);
      setStatus({
        status: 'expired',
        message: 'License verification failed. Enter a valid license key to continue.',
        errorCode: 'LICENSE_CHECK_FAILED',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkLicense();

    const expiryInterval = setInterval(() => {
      setCurrentTime(getTrustedTime() ?? Date.now());
    }, 1000);
    
    // Monotonic clock check to detect sudden manual time changes
    let lastSystemTime = Date.now();
    let lastMonotonicTime = performance.now();

    const tamperInterval = setInterval(() => {
      const currentSystemTime = Date.now();
      const currentMonotonicTime = performance.now();
      
      const systemDiff = currentSystemTime - lastSystemTime;
      const monotonicDiff = currentMonotonicTime - lastMonotonicTime;
      const trustedTime = getTrustedTime();
      
      // If the difference between system time and monotonic time is more than 10 seconds
      // (accounting for event loop lag), it means the system clock was adjusted manually.
      if (
        trustedTime &&
        (
          Math.abs(systemDiff - monotonicDiff) > 10000 ||
          !isSystemClockSynchronized(currentSystemTime, trustedTime)
        )
      ) {
        console.warn('System clock tampering detected via monotonic comparison');
        setStatus({
          status: 'expired',
          message: 'Security Alert: System time no longer matches trusted time.',
          errorCode: 'TIME_SYNC_REQUIRED'
        });
      }
      
      lastSystemTime = currentSystemTime;
      lastMonotonicTime = currentMonotonicTime;
    }, 5000);

    return () => {
      clearInterval(expiryInterval);
      clearInterval(tamperInterval);
    };
  }, []);


  useEffect(() => {
    setLicenseStatus(status);
  }, [status, setLicenseStatus]);

  useEffect(() => {
    if (countdown === null) return;
    
    if (countdown === 0) {
      setCountdown(null);
      toast.success(isAr ? 'تم تفعيل البرنامج بنجاح!' : 'Software activated successfully!');
      checkLicense();
      return;
    }

    const timer = setTimeout(() => {
      setCountdown(prev => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown, isAr]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedLicenseKey = licenseKey.trim();
    if (!normalizedLicenseKey) return;

    setActivating(true);
    const result = await licenseService.activate(normalizedLicenseKey);
    setActivating(false);

    if (result.status === 'success' && result.expiryDate) {
      const activationDate = result.activationDate || result.trustedTime || getTrustedTime() || Date.now();
      setStatus({
        status: 'active',
        licenseKey: normalizedLicenseKey,
        activationDate,
        expiryDate: result.expiryDate,
        trialDaysLeft: Math.ceil((result.expiryDate - activationDate) / (24 * 60 * 60 * 1000)),
        trustedTime: result.trustedTime,
        message: isAr ? 'تم تفعيل البرنامج بنجاح' : 'Software activated successfully'
      });
      soundService.playSuccess('modern');
      setLicenseKey('');
      toast.success(isAr ? 'تم تجديد التفعيل بنجاح' : 'Activation renewed successfully');
    } else {
      if (result.errorCode === 'TIME_SYNC_REQUIRED' || result.errorCode === 'TIME_SOURCE_UNAVAILABLE' || result.errorCode === 'LICENSE_SERVER_UNAVAILABLE') {
        setStatus({
          status: 'expired',
          message: result.error || 'Secure time verification is required.',
          errorCode: result.errorCode,
          trustedTime: result.trustedTime,
        });
        return;
      }
      soundService.playError();
      setIsError(true);
      setTimeout(() => setIsError(false), 500);
      const errorMessage = result.error || 'INVALID_LICENSE';
      toast.error(isAr
        ? `فشل التفعيل: ${errorMessage === 'INVALID_LICENSE' ? 'مفتاح التفعيل غير مطابق لبصمة هذا الجهاز' : errorMessage}`
        : `Activation failed: ${errorMessage}`);
    }
  };

  const copyFingerprint = () => {
    navigator.clipboard.writeText(fingerprint);
    toast.success(isAr ? 'تم النسخ' : 'Copied');
  };

  if (loading) {
    return (
      <motion.div 
        animate={{ backgroundColor: ["#faf8f5", "#f4f1ec", "#faf8f5"] }}
        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
        className="fixed inset-0 flex items-center justify-center z-[9999]"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-500 font-bold">{isAr ? 'جاري التحقق من الترخيص...' : 'Checking License...'}</p>
        </div>
      </motion.div>
    );
  }

  // If date tampering detected, show fatal screen
  if (
    status?.message?.includes('Security Alert') ||
    status?.errorCode === 'TIME_SYNC_REQUIRED' ||
    status?.errorCode === 'TIME_SOURCE_UNAVAILABLE' ||
    status?.errorCode === 'LICENSE_SERVER_UNAVAILABLE' ||
    status?.errorCode === 'DATE_ROLLBACK_DETECTED' ||
    status?.errorCode === 'MANUAL_TIME_ADJUSTMENT'
  ) {
    const isTimeSync = status?.errorCode === 'TIME_SYNC_REQUIRED';
    const isTimeSourceUnavailable = status?.errorCode === 'TIME_SOURCE_UNAVAILABLE';
    const isLicenseServerUnavailable = status?.errorCode === 'LICENSE_SERVER_UNAVAILABLE';
    const isRollback = status?.errorCode === 'DATE_ROLLBACK_DETECTED';
    const isManual = status?.errorCode === 'MANUAL_TIME_ADJUSTMENT';
    
    return (
      <div className="fixed inset-0 bg-red-600 flex items-center justify-center z-[9999] p-4 text-white text-center" dir={isAr ? 'rtl' : 'ltr'}>
        <div className="max-w-md">
          <motion.div
            animate={{ y: [0, -15, 0] }}
            whileHover={{ scale: 1.1, rotate: [0, -5, 5, 0], color: "#fbbf24" }}
            className="cursor-pointer text-white"
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <AlertTriangle size={80} className="mx-auto mb-6" />
          </motion.div>
          
          <h1 className="text-4xl font-black mb-4 uppercase">{isAr ? 'تنبيه أمني' : 'Security Alert'}</h1>
          <p className="text-xl font-bold mb-8 opacity-90">
            {isTimeSourceUnavailable
              ? (isAr
                  ? 'يجب اتصال هذا الكمبيوتر بالإنترنت للتحقق من الوقت الموثوق. اتصل بالإنترنت ثم أعد المحاولة.'
                  : 'This computer must be connected to the internet to verify trusted time. Connect, then retry.')
              : isLicenseServerUnavailable
                ? (isAr
                    ? 'تعذر الوصول إلى خادم البرنامج. تحقق من تشغيل الخادم واتصال الكمبيوتر به عبر الشبكة.'
                    : 'The application server could not be reached. Check that it is running and reachable on the network.')
              : isTimeSync 
              ? (isAr 
                  ? 'تم اكتشاف تلاعب في تاريخ أو وقت النظام. يرجى ضبط ساعة الكمبيوتر على "تلقائي" والمزامنة مع الإنترنت للمتابعة.'
                  : 'System date/time tampering detected. Please set your computer clock to "Automatic" and sync with the internet to continue.')
              : isRollback
                ? (isAr
                    ? 'تم اكتشاف محاولة لإرجاع تاريخ النظام للخلف. تم إيقاف الوصول للبرنامج لحماية الترخيص.'
                    : 'System date rollback detected. Access to the software has been disabled to protect the license.')
                : isManual
                  ? (isAr
                      ? 'تم اكتشاف تغيير يدوي في ساعة النظام أثناء تشغيل البرنامج. يرجى إعادة تشغيل البرنامج بعد ضبط الوقت تلقائياً.'
                      : 'Manual system clock adjustment detected while running. Please restart the program after setting time automatically.')
                  : (isAr 
                      ? 'تم اكتشاف تلاعب في تاريخ النظام. تم إيقاف الوصول إلى البرنامج بشكل دائم لهذه الجلسة.'
                      : 'System date tampering detected. Access to the software has been disabled for this session.')}
          </p>
          <div className="p-6 bg-white/10 rounded-3xl border border-white/20">
            <p className="font-mono text-sm opacity-70">
              {isAr ? 'كود الخطأ' : 'Error Code'}: {status?.errorCode || 'DATE_TAMPER_DETECTED'}
            </p>
            <div className="mt-6 flex flex-col gap-4">
              {window.electronAPI?.openDateTimeSettings && (
                <button
                  onClick={async () => {
                    const result = await window.electronAPI?.openDateTimeSettings?.();
                    if (!result?.success && result?.error) toast.error(result.error);
                  }}
                  className="w-full py-4 bg-white/15 text-white rounded-2xl font-black border border-white/30 hover:bg-white/25 transition-all"
                >
                  {isAr ? 'فتح إعدادات التاريخ والوقت' : 'Open Date & Time settings'}
                </button>
              )}
              <button 
                onClick={() => window.location.reload()}
                className="w-full py-4 bg-white text-red-600 rounded-2xl font-black shadow-lg hover:bg-gray-100 transition-all"
              >
                {isAr ? 'إعادة المحاولة بعد الضبط' : 'Retry after adjustment'}
              </button>
            </div>
          </div>
          <p className="mt-8 text-sm opacity-60">{isAr ? 'يرجى التواصل مع الدعم الفني لحل هذه المشكلة.' : 'Please contact support to resolve this issue.'}</p>
        </div>
      </div>
    );
  }

  const hasValidExpiry = !!status?.expiryDate && status.expiryDate > currentTime;
  const isExpired = status?.status === 'expired' || status?.status === 'trial_expired' || ((status?.status === 'active' || status?.status === 'trial') && !hasValidExpiry);
  const isTimeTampered = status?.errorCode === 'TIME_TAMPERING' || status?.errorCode === 'MANUAL_TIME_ADJUSTMENT';
  const showApp = !isExpired && !isTimeTampered;
  const shouldShowLockOverlay = isExpired || isTimeTampered;

  return (
    <>
      {showApp && children}
      
      <AnimatePresence>
        {shouldShowLockOverlay && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`fixed inset-0 ${isExpired || isTimeTampered ? 'bg-gray-900/95' : 'bg-black/60'} backdrop-blur-md flex items-center justify-center z-[9999] p-4`}
            dir={isAr ? 'rtl' : 'ltr'}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className={`bg-white rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.3)] max-w-sm w-full overflow-hidden pointer-events-auto border border-white/20 relative`}
            >
              {(isExpired || isTimeTampered) && (
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-red-500" />
              )}
              
              <div className="p-5">
                <div className="flex justify-center mb-6">
                  <ZLogo size={160} />
                </div>

                <h2 className={`text-xl font-black text-center mb-1 ${isExpired || isTimeTampered ? 'text-red-600' : 'text-gray-800'}`}>
                  {isTimeTampered
                    ? (isAr ? 'تنبيه أمني: تلاعب بالوقت' : 'Security Alert: Time Tampering')
                    : status?.status === 'trial' 
                      ? (isAr ? 'فترة تجريبية' : 'Trial Period') 
                      : isExpired
                        ? (isAr ? 'انتهت صلاحية التفعيل' : 'License Expired')
                        : (isAr ? 'تفعيل البرنامج مطلوب' : 'Activation Required')}
                </h2>
                
                <p className="text-center text-gray-500 mb-4 font-bold text-sm leading-relaxed">
                  {isTimeTampered
                    ? (status?.message || (isAr 
                        ? 'تم اكتشاف تلاعب في وقت النظام. يرجى ضبط الوقت والتاريخ تلقائياً للمتابعة.' 
                        : 'System time tampering detected. Please set time automatically to continue.'))
                    : status?.status === 'trial' 
                      ? (isAr 
                          ? `أنت تستخدم النسخة التجريبية حالياً. متبقي لديك ${status.trialDaysLeft} أيام.`
                          : `You are currently using the trial version. You have ${status.trialDaysLeft} days remaining.`)
                      : isExpired
                        ? (isAr 
                            ? 'انتهت صلاحية التفعيل الخاص بك. تم غلق البرنامج، يرجى التواصل مع المطور لتجديد التفعيل.'
                            : 'Your license has expired. The program is now locked, please contact the developer to renew your activation.')
                        : (status?.message || (isAr 
                            ? 'انتهت الفترة التجريبية. تم غلق البرنامج، يرجى إدخال مفتاح ترخيص صالح للمتابعة.'
                            : 'Your trial has expired. The program is now locked, please enter a valid license key to continue.'))}
                </p>

                {countdown !== null ? (
                  <div className="text-center py-6 space-y-4">
                    <motion.div
                      initial={{ scale: 0, rotate: -45 }}
                      animate={{ 
                        scale: [0, 1.2, 1], 
                        rotate: [0, 0],
                        boxShadow: ["0 0 0px rgba(34,197,94,0)", "0 0 30px rgba(34,197,94,0.4)", "0 0 0px rgba(34,197,94,0)"]
                      }}
                      transition={{ 
                        duration: 0.6,
                        boxShadow: { repeat: Infinity, duration: 1.5 }
                      }}
                      className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto border-4 border-green-100 shadow-inner"
                    >
                      <ShieldCheck size={48} />
                    </motion.div>
                    <div className="space-y-1">
                      <p className="text-green-600 font-black text-xl">
                        {isAr ? 'تم التفعيل بنجاح!' : 'Successfully Activated!'}
                      </p>
                      <p className="text-gray-400 font-bold text-xs uppercase tracking-widest">
                        {isAr ? 'سيتم فتح النظام خلال' : 'Opening system in'}
                      </p>
                    </div>
                    <div className="text-5xl font-black text-blue-600 tabular-nums">{countdown}</div>
                  </div>
                ) : !isTimeTampered ? (
                  <form onSubmit={handleActivate} className="space-y-4">
                    <motion.div 
                      animate={isError ? { x: [-10, 10, -10, 10, 0] } : { x: 0 }}
                      transition={{ duration: 0.4 }}
                      className="relative group"
                    >
                      <motion.div
                        whileHover={{ scale: 1.2, rotate: 15, color: "#702638" }}
                        className={`absolute ${isAr ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors cursor-pointer z-[11]`}
                      >
                        <Key size={20} />
                      </motion.div>
                      
                      <input 
                        type="text"
                        placeholder={isAr ? 'أدخل كود التفعيل الجديد' : 'Enter New License Key'}
                        className={`w-full ${isAr ? 'pr-12 pl-4' : 'pl-12 pr-4'} py-3 bg-gray-50 border-2 ${isError ? 'border-red-500 ring-4 ring-red-500/10' : 'border-transparent'} focus:border-blue-500 focus:bg-white rounded-2xl outline-none transition-all font-black text-gray-700 text-center text-lg shadow-inner`}
                        value={licenseKey}
                        onChange={(e) => setLicenseKey(e.target.value)}
                        required
                      />
                    </motion.div>

                  <motion.button 
                      type="submit"
                      disabled={activating}
                    animate={isExpired ? {
                      scale: [1, 1.03, 1],
                      boxShadow: [
                        "0 10px 15px -3px rgba(220, 38, 38, 0.2)",
                        "0 10px 25px -3px rgba(220, 38, 38, 0.5)",
                        "0 10px 15px -3px rgba(220, 38, 38, 0.2)"
                      ]
                    } : {}}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                    className={`w-full py-3.5 ${isExpired ? 'bg-red-600 hover:bg-red-700 shadow-red-200' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'} disabled:bg-gray-300 text-white rounded-2xl font-black shadow-xl transition-all flex items-center justify-center gap-2 text-lg active:scale-[0.97]`}
                    >
                      {activating ? (
                        <div className="w-5 h-5 border-3 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <motion.div
                            whileHover={{ scale: 1.2, rotate: 360, color: "#d0a7b2" }}
                            transition={{ duration: 0.5 }}
                          >
                            <CheckCircle size={20} />
                          </motion.div>
                          {isAr ? 'تجديد التفعيل الآن' : 'Renew Activation Now'}
                        </>
                      )}
                  </motion.button>
                  </form>
                ) : (
                  <button 
                    onClick={() => window.location.reload()}
                    className="w-full py-3.5 bg-red-600 hover:bg-red-700 shadow-red-200 text-white rounded-2xl font-black shadow-lg transition-all flex items-center justify-center gap-2 text-lg active:scale-95"
                  >
                    <motion.div
                      whileHover={{ rotate: 180, color: "#fecaca" }}
                      transition={{ duration: 0.3 }}
                    >
                      <Clock size={20} />
                    </motion.div>
                    {isAr ? 'إعادة المحاولة بعد ضبط الوقت' : 'Retry after setting time'}
                  </button>
                )}

                <div className="mt-6 pt-4 border-t border-gray-100 flex flex-col items-center gap-3">
                  <div className="flex flex-col items-center gap-2">
                    <motion.div 
                      whileHover={{ scale: 1.1 }}
                      className="bg-white p-2 rounded-[16px] border border-gray-100 shadow-inner cursor-help"
                    >
                      <QRCodeSVG 
                        value={fingerprint} 
                        size={80}
                        level="H"
                        includeMargin={false}
                      />
                    </motion.div>
                    <button 
                      onClick={copyFingerprint}
                      className="mt-0.5 text-[10px] font-bold text-blue-500 hover:text-blue-600 transition-colors"
                    >
                      OK
                    </button>
                  </div>
                  
                  <div className="text-center space-y-2">
                    <p className="text-[10px] text-gray-400 font-black uppercase tracking-[0.2em]">
                      {settings.developerName?.toUpperCase() || 'ZANOUN SYSTEMS'}
                    </p>
                    <div className="flex flex-col gap-1">
                      <p className="text-[9px] text-gray-500 font-bold text-center bg-gray-50 px-3 py-1 rounded-full uppercase tracking-wider">
                        DEVELOPER EMAIL : <span className="text-blue-600">{settings.developerEmail?.toUpperCase() || 'ZANOUNSYSTEMS@GMAIL.COM'}</span>
                      </p>
                      <p className="text-[9px] text-gray-500 font-bold text-center bg-gray-50 px-3 py-1 rounded-full uppercase tracking-wider">
                        WHATSAPP : <span className="text-blue-600">{settings.developerPhone || '+201009228334'}</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              
              {status?.status === 'trial' && (
                <div className="bg-blue-50/50 p-4 text-center border-t border-blue-100/50">
                  <button 
                    onClick={() => setShowTrialOverlay(false)}
                    className="text-blue-600 font-black text-sm hover:underline flex items-center justify-center gap-2 mx-auto"
                  >
                    <motion.div
                      whileHover={{ x: isAr ? -5 : 5 }}
                    >
                      <Play size={16} fill="currentColor" />
                    </motion.div>
                    {isAr ? 'المتابعة كنسخة تجريبية' : 'Continue with Trial'}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
