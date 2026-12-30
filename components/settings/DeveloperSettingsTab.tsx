import React, { useRef, useState } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { fetchApi } from '../../src/services/api';
import { motion } from 'framer-motion';
import { 
  Code, 
  Image as ImageIcon, 
  Camera, 
  Upload, 
  User, 
  Mail, 
  Lock, 
  Phone, 
  Globe,
  Send,
  Loader2,
  Settings as SettingsIcon,
  FolderOpen
} from 'lucide-react';
import { soundService } from '../../soundService';
import { toast } from 'sonner';

const DeveloperSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings, saveSettingsAsDefault } = useApp();
  const isAr = settings.language === 'ar';
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const [isTestingEmail, setIsTestingEmail] = useState(false);

  const handleTestEmail = async () => {
    setIsTestingEmail(true);
    try {
      const response = await fetchApi('/api/developer/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      
      if (response.ok) {
        toast.success(isAr ? 'تم إرسال بريد الاختبار بنجاح' : 'Test email sent successfully');
      } else {
        if (data.details?.includes('534-5.7.9')) {
          toast.error(
            isAr 
              ? 'تحدي أمان من Google (534-5.7.9). يرجى النقر على رابط "فك حظر تسجيل الدخول" أدناه.' 
              : 'Google Security Challenge (534-5.7.9). Please click the "Unlock Login Access" link below.',
            { duration: 10000 }
          );
        } else if (data.details?.includes('535') || data.error?.includes('535')) {
          toast.error(
            isAr 
              ? 'خطأ في المصادقة (535). يرجى التأكد من صحة كلمة المرور واستخدام "كلمة مرور التطبيق" إذا كان التحقق بخطوتين مفعلاً.' 
              : 'Authentication Error (535). Please ensure the password is correct and use an "App Password" if 2-Step Verification is enabled.',
            { duration: 10000 }
          );
        } else {
          toast.error(isAr ? `فشل الإرسال: ${data.details || data.error}` : `Failed to send: ${data.details || data.error}`);
        }
      }
    } catch (error) {
      toast.error(isAr ? 'خطأ في الاتصال بالخادم' : 'Server connection error');
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(isAr ? 'ملف غير صالح' : 'Invalid file');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      updateSettings({ 
        developerLogo: base64
      });
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      toast.success(isAr ? 'تم تحديث لوجو البرنامج' : 'Program logo updated');
    };
    reader.readAsDataURL(file);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Developer Branding */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-600 border-b border-gray-100 pb-3">
          <ImageIcon size={24} />
          <h2 className="text-lg font-black text-gray-700">
            {isAr ? 'هوية المطور' : 'Developer Branding'}
          </h2>
        </div>
        
        <div className="flex flex-col items-center gap-4">
          <div className="relative group">
            <motion.div 
              whileHover={{ scale: 1.05 }}
              onClick={() => logoFileInputRef.current?.click()}
              className="w-32 h-32 neu-button rounded-2xl overflow-hidden p-2 cursor-pointer relative shadow-lg border-2 border-white/50 bg-white"
            >
              <img 
                src={settings.developerLogo || settings.logo} 
                alt="Developer Logo" 
                className="w-full h-full object-contain" 
                referrerPolicy="no-referrer" 
              />
              <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="text-white" size={20} />
              </div>
            </motion.div>
          </div>

          <div className="w-full space-y-3">
             <button 
              onClick={() => logoFileInputRef.current?.click()}
              className="w-full p-2.5 neu-button rounded-xl text-indigo-600 font-black text-[10px] flex items-center justify-center gap-2 transition-all"
             >
               <Upload size={14} /> {isAr ? 'رفع لوجو المطور' : 'Upload Developer Logo'}
             </button>
             <input type="file" ref={logoFileInputRef} className="hidden" accept="image/*" onChange={handleLogoChange} />
             
             <div className="space-y-1">
                <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">
                  {isAr ? 'رابط لوجو المطور' : 'Developer Logo URL'}
                </label>
                <input 
                  type="text"
                  className="w-full p-2.5 neu-inset rounded-xl outline-none text-[10px] font-bold border-none text-gray-500"
                  value={settings.developerLogo?.startsWith('data:') ? (isAr ? 'صورة مرفوعة' : 'Uploaded Image') : settings.developerLogo}
                  onChange={(e) => updateSettings({ 
                    developerLogo: e.target.value
                  })}
                  placeholder="https://..."
                />
             </div>
          </div>
        </div>
      </section>

      {/* Data Folder */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-600 border-b border-gray-100 pb-3">
          <FolderOpen size={24} />
          <h2 className="text-lg font-black text-gray-700">
            {isAr ? 'مجلد البيانات' : 'Data Folder'}
          </h2>
        </div>

        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            {isAr 
              ? 'هذا هو المجلد الذي يحتوي على جميع البيانات المحفوظة للتطبيق، بما في ذلك النسخ الاحتياطية والإعدادات.' 
              : 'This is the folder containing all saved application data, including backups and settings.'}
          </p>
          
          <button
            onClick={async () => {
              try {
                const response = await fetchApi('/api/system/data-path');
                const data = await response.json();
                if (data.status === 'success') {
                  await (window as any).electronAPI.openItemInFolder(data.path);
                  toast.success(isAr ? 'تم فتح مجلد البيانات' : 'Data folder opened');
                } else {
                  toast.error(isAr ? 'فشل في الحصول على مسار المجلد' : 'Failed to get folder path');
                }
              } catch (error) {
                toast.error(isAr ? 'خطأ في فتح المجلد' : 'Error opening folder');
              }
            }}
            className="w-full p-3 neu-button rounded-xl text-indigo-600 font-black flex items-center justify-center gap-2 transition-all hover:bg-indigo-50"
          >
            <FolderOpen size={16} />
            {isAr ? 'فتح مجلد البيانات' : 'Open Data Folder'}
          </button>
        </div>
      </section>

      {/* Advanced Manual Settings */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-600 border-b border-gray-100 pb-3">
          <SettingsIcon size={24} />
          <h2 className="text-lg font-black text-gray-700">
            {t('advancedManualSettings')}
          </h2>
        </div>

        <div className="flex items-center justify-between p-4 neu-inset rounded-2xl">
          <div className="space-y-1">
            <h3 className="text-sm font-black text-gray-700">
              {t('internetLocalMode')}
            </h3>
            <p className="text-[10px] font-bold text-gray-400">
              {isAr 
                ? 'تفعيل نمط التشغيل المحلي للإنترنت (Electron)' 
                : 'Enable Internet Local Mode (Electron)'}
            </p>
          </div>
          <button
            onClick={() => updateSettings({ internetLocalMode: !settings.internetLocalMode })}
            className={`w-12 h-6 rounded-full transition-all relative ${
              settings.internetLocalMode ? 'bg-emerald-500' : 'bg-gray-300'
            }`}
          >
            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
              settings.internetLocalMode 
                ? (isAr ? 'left-1' : 'right-1') 
                : (isAr ? 'left-7' : 'right-7')
            }`} />
          </button>
        </div>

        {settings.internetLocalMode && (
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-1">
                <Code size={10} /> {isAr ? 'مسار مجلد المشروع' : 'Project Folder Path'}
              </label>
              <input 
                className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.projectPath || ''}
                onChange={(e) => updateSettings({ projectPath: e.target.value })}
                placeholder={isAr ? 'مثال: C:\\Users\\hassa\\Downloads\\zanoun' : 'Example: C:\\Users\\user\\Projects\\zanoun'}
              />
            </div>

            <button
              onClick={async () => {
                if (!settings.projectPath) {
                  toast.error(isAr ? 'يرجى تحديد مسار مجلد المشروع أولاً' : 'Please specify the project folder path first');
                  return;
                }
                try {
                  toast.info(isAr ? 'جاري تشغيل npm run electron:dev...' : 'Running npm run electron:dev...');
                  const result = await window.electronAPI?.runElectronDev?.(settings.projectPath);
                  if (result?.success) {
                    toast.success(isAr ? 'تم بدء التشغيل بنجاح' : 'Started successfully');
                  } else {
                    toast.error(isAr ? 'تعذر بدء وضع التطوير في هذا الإصدار' : 'Developer mode is unavailable in this build');
                  }
                } catch (error) {
                  toast.error(isAr ? `فشل في التشغيل: ${error}` : `Failed to start: ${error}`);
                }
              }}
              className="w-full p-3 neu-button rounded-xl text-indigo-600 font-black text-xs flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 transition-all"
            >
              <Code size={16} />
              {t('runElectronDev')}
            </button>
          </div>
        )}
      </section>

      {/* Developer Information */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-600 border-b border-gray-100 pb-3">
          <Code size={24} />
          <h2 className="text-lg font-black text-gray-700">
            {isAr ? 'بيانات المطور' : 'Developer Information'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-1">
              <User size={10} /> {isAr ? 'اسم المطور' : 'Developer Name'}
            </label>
            <input 
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={settings.developerName}
              onChange={(e) => updateSettings({ developerName: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-1">
              <Phone size={10} /> {isAr ? 'رقم الهاتف' : 'Phone Number'}
            </label>
            <input 
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={settings.developerPhone}
              onChange={(e) => updateSettings({ developerPhone: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-1">
              <Mail size={10} /> {isAr ? 'إيميل المطور' : 'Developer Email'}
            </label>
            <input 
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={settings.developerEmail}
              onChange={(e) => updateSettings({ developerEmail: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-1">
              <Lock size={10} /> {isAr ? 'كلمة مرور البريد' : 'Email app password'}
            </label>
            <input 
              type="password"
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={settings.developerAppPassword}
              onChange={(e) => updateSettings({ developerAppPassword: e.target.value })}
              placeholder="••••••••••••••••"
            />
            <p className="px-1 text-[8px] font-semibold text-gray-500">
              {isAr
                ? 'تُستخدم هذه الكلمة لبريد المطور فقط، ولا تُستخدم للدخول إلى لوحة المطور.'
                : 'Used only for developer email; it does not unlock the Developer Panel.'}
            </p>
            <div className="p-2 neu-inset rounded-lg bg-indigo-50/50 space-y-1 mt-1">
              <p className="text-[8px] font-black text-indigo-600 leading-tight">
                {isAr ? '⚠️ هام لمستخدمي Gmail:' : '⚠️ Important for Gmail users:'}
              </p>
              <p className="text-[7px] font-bold text-indigo-500 leading-tight">
                {isAr 
                  ? 'يمكنك استخدام كلمة مرور حسابك الشخصي (مع تفعيل "الوصول للتطبيقات الأقل أماناً") أو استخدام "كلمة مرور التطبيق" (16 حرفاً) إذا كان التحقق بخطوتين مفعلاً.' 
                  : 'You can use your personal account password (with "Less secure app access" enabled) or use an "App Password" (16 characters) if 2-Step Verification is enabled.'}
              </p>
              <a 
                href="https://myaccount.google.com/apppasswords" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[7px] font-black text-indigo-700 underline block"
              >
                {isAr ? 'إعدادات كلمة المرور' : 'Password Settings'}
              </a>
              <a 
                href="https://accounts.google.com/DisplayUnlockCaptcha" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[7px] font-black text-red-600 underline block mt-1"
              >
                {isAr ? 'فك حظر تسجيل الدخول (Unlock Captcha)' : 'Unlock Login Access (Unlock Captcha)'}
              </a>
            </div>
          </div>
          <div className="space-y-1 md:col-span-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1 flex items-center gap-1">
              <Globe size={10} /> {isAr ? 'الموقع الإلكتروني' : 'Website'}
            </label>
            <input 
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={settings.developerWebsite}
              onChange={(e) => updateSettings({ developerWebsite: e.target.value })}
              placeholder="www.example.com"
            />
          </div>
          
          <div className="md:col-span-2 pt-2">
            <button
              onClick={handleTestEmail}
              disabled={isTestingEmail}
              className="w-full p-3 neu-button rounded-xl text-blue-600 font-black text-xs flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
            >
              {isTestingEmail ? (
                <Loader2 className="animate-spin" size={16} />
              ) : (
                <Send size={16} />
              )}
              {isAr ? 'تجربة إرسال بريد إلكتروني' : 'Test Email Connection'}
            </button>
          </div>
        </div>
      </section>

      <div className="p-4 neu-inset rounded-2xl bg-indigo-50/30 space-y-4">
        <p className="text-[10px] font-bold text-indigo-600 text-center leading-relaxed">
          {isAr 
            ? 'هذه الإعدادات مخصصة للمطور فقط. اللوجو المرفوع هنا سيظهر في واجهة التفعيل، واجهة تسجيل الدخول، وأعلى القائمة الجانبية.' 
            : 'These settings are for developers only. The uploaded logo will appear in the activation screen, login screen, and at the top of the sidebar.'}
        </p>
        
        <div className="flex justify-center">
          <button
            onClick={async () => {
              if (window.confirm(isAr ? 'هل أنت متأكد من حفظ هذه الإعدادات كإعدادات افتراضية للبرنامج؟' : 'Are you sure you want to save these settings as the program defaults?')) {
                await saveSettingsAsDefault();
              }
            }}
            className="px-6 py-2.5 neu-button rounded-xl text-indigo-600 font-black text-xs flex items-center gap-2 hover:scale-105 transition-all"
          >
            <Code size={16} />
            {isAr ? 'حفظ كإعدادات افتراضية للبرنامج' : 'Save as Program Defaults'}
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default DeveloperSettingsTab;
