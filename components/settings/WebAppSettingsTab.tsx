import React, { useState, useEffect } from 'react';
import { Monitor, Download, Smartphone, CheckCircle2, Info } from 'lucide-react';
import { useApp } from '../../AppContext';
import { motion } from 'framer-motion';

const WebAppSettingsTab: React.FC = () => {
  const { settings } = useApp();
  const isAr = settings.language === 'ar';
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="neu-flat p-6 rounded-[32px] space-y-4">
        <div className="flex items-center gap-3 text-blue-600">
          <Monitor size={24} />
          <h3 className="text-lg font-black">{isAr ? 'تطبيق الويب (Web App)' : 'Web Application (PWA)'}</h3>
        </div>
        <p className="text-sm text-gray-500 font-bold leading-relaxed">
          {isAr 
            ? 'يمكنك تثبيت Zanoun كتطبيق مستقل على جهاز الكمبيوتر أو الهاتف الخاص بك للوصول السريع والعمل في نافذة منفصلة.' 
            : 'You can install Zanoun as a standalone app on your computer or phone for quick access and working in a separate window.'}
        </p>

        {isInstalled ? (
          <div className="flex items-center gap-3 p-4 bg-emerald-50 text-emerald-600 rounded-2xl border border-emerald-100">
            <CheckCircle2 size={20} />
            <span className="font-black text-xs">{isAr ? 'التطبيق مثبت بالفعل على جهازك' : 'App is already installed on your device'}</span>
          </div>
        ) : deferredPrompt ? (
          <button
            onClick={handleInstallClick}
            className="w-full neu-button p-4 rounded-2xl flex items-center justify-center gap-3 text-blue-600 font-black transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Download size={20} />
            {isAr ? 'تثبيت التطبيق الآن' : 'Install App Now'}
          </button>
        ) : (
          <div className="flex items-center gap-3 p-4 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100">
            <Info size={20} />
            <span className="font-black text-xs">
              {isAr 
                ? 'لتثبيت التطبيق، ابحث عن أيقونة التثبيت في شريط عنوان المتصفح أو اختر "إضافة إلى الشاشة الرئيسية" من القائمة.' 
                : 'To install the app, look for the install icon in your browser address bar or choose "Add to Home Screen" from the menu.'}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="neu-flat p-6 rounded-[32px] space-y-4">
          <div className="flex items-center gap-3 text-purple-600">
            <Monitor size={20} />
            <h4 className="font-black">{isAr ? 'على الكمبيوتر' : 'On Desktop'}</h4>
          </div>
          <ul className={`text-[10px] space-y-2 text-gray-500 font-bold ${isAr ? 'pr-4' : 'pl-4'} list-disc`}>
            <li>{isAr ? 'افتح البرنامج في متصفح Chrome أو Edge' : 'Open the app in Chrome or Edge'}</li>
            <li>{isAr ? 'انقر على أيقونة التثبيت في شريط العنوان' : 'Click the install icon in the address bar'}</li>
            <li>{isAr ? 'سيظهر التطبيق في قائمة ابدأ وعلى سطح المكتب' : 'The app will appear in the Start menu and desktop'}</li>
          </ul>
        </div>

        <div className="neu-flat p-6 rounded-[32px] space-y-4">
          <div className="flex items-center gap-3 text-orange-600">
            <Smartphone size={20} />
            <h4 className="font-black">{isAr ? 'على الهاتف' : 'On Mobile'}</h4>
          </div>
          <ul className={`text-[10px] space-y-2 text-gray-500 font-bold ${isAr ? 'pr-4' : 'pl-4'} list-disc`}>
            <li>{isAr ? 'افتح الرابط في متصفح الهاتف' : 'Open the link in your mobile browser'}</li>
            <li>{isAr ? 'اختر "إضافة إلى الشاشة الرئيسية" من قائمة المتصفح' : 'Choose "Add to Home Screen" from the browser menu'}</li>
            <li>{isAr ? 'سيعمل البرنامج كتطبيق كامل بدون شريط المتصفح' : 'The app will work as a full app without the browser bar'}</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default WebAppSettingsTab;
