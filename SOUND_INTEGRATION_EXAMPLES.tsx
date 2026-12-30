/**
 * PRACTICAL INTEGRATION EXAMPLES
 * 
 * This file shows real-world examples of how to integrate the custom sound system
 * into your existing application components.
 */

// ============================================================================
// Example 1: Adding Sound to Order Completion
// ============================================================================

// في ملف المكون الأصلي (مثل OrdersTableOptimized.tsx):
import soundService, { playClose, playAlert } from '../soundService';

// عند إكمال طلب بنجاح
async function handleOrderComplete(orderId: string) {
  try {
    // ... كود إكمال الطلب
    await api.completeOrder(orderId);
    
    // تشغيل صوت النجاح
    soundService.playSuccess();
    // أو استخدام الدالة المباشرة:
    // playClose();
    
    // عرض رسالة للمستخدم
    showNotification('تم إكمال الطلب بنجاح');
  } catch (error) {
    // تشغيل صوت الخطأ
    soundService.playError();
    // أو:
    // playAlert();
    
    showErrorNotification('فشل إكمال الطلب');
  }
}

// ============================================================================
// Example 2: Adding Sound to Email Notifications (EmailNotificationModal)
// ============================================================================

import React, { useEffect } from 'react';
import useSoundSettings from '../hooks/useSoundSettings';

interface EmailNotificationProps {
  email: {
    subject: string;
    from: string;
    id: string;
  };
  onDismiss: () => void;
}

export function EnhancedEmailNotificationModal(props: EmailNotificationProps) {
  const { playSound } = useSoundSettings();

  // تشغيل صوت عند استقبال بريد جديد
  useEffect(() => {
    playSound('success'); // أو 'active' للتنبيه الخفيف
  }, [props.email.id]);

  return (
    <div className="notification-modal">
      <div className="notification-content">
        <h3>{props.email.subject}</h3>
        <p>من: {props.email.from}</p>
        <button onClick={props.onDismiss}>إغلاق</button>
      </div>
    </div>
  );
}

// ============================================================================
// Example 3: Adding Sound to Inbox/Message Notifications
// ============================================================================

import { soundPatterns } from '../utils/soundUtils';

function InboxWithSounds() {
  const handleNewMessage = async (message: any) => {
    // تشغيل صوت عند استقبال رسالة جديدة
    soundPatterns.onNewMessage();
    
    // ... باقي الكود
  };

  const handleMessageError = () => {
    // تشغيل صوت عند حدوث خطأ
    soundPatterns.onFormSubmitError();
  };

  return (
    <div>
      {/* محتوى الصندوق الوارد */}
    </div>
  );
}

// ============================================================================
// Example 4: Adding Sound to Form Submission
// ============================================================================

import { useCallback } from 'react';
import { withSoundEffect } from '../utils/soundUtils';

function SupplyRequestForm() {
  const handleSubmit = useCallback(async (formData: any) => {
    try {
      // استخدم withSoundEffect للتعامل التلقائي مع الأصوات
      await withSoundEffect(
        api.submitSupplyRequest(formData),
        'success', // صوت عند النجاح
        'error'    // صوت عند الفشل
      );
      
      resetForm();
    } catch (error) {
      // الخطأ يتم التعامل معه بواسطة withSoundEffect
      console.error(error);
    }
  }, []);

  return (
    <form onSubmit={handleSubmit}>
      {/* محتوى النموذج */}
    </form>
  );
}

// ============================================================================
// Example 5: Adding Sound to Report Automation
// ============================================================================

import { ReportAutomator } from './ReportAutomator';
import { SoundSequence } from '../utils/soundUtils';

// في ReportAutomator.tsx
function EnhancedReportAutomator() {
  const { playSound } = useSoundSettings();

  const generateReportWithSound = async () => {
    try {
      playSound('active'); // صوت البدء
      
      // توليد التقرير
      const report = await generateReport();
      
      // تشغيل سلسلة أصوات عند النجاح
      const sequence = new SoundSequence([
        { sound: 'success', delay: 0 },
        { sound: 'success', delay: 300 }
      ]);
      sequence.play();
      
      showSuccess('تم توليد التقرير بنجاح');
    } catch (error) {
      playSound('error');
      showError('فشل توليد التقرير');
    }
  };

  return (
    <button onClick={generateReportWithSound}>
      توليد التقرير
    </button>
  );
}

// ============================================================================
// Example 6: Adding Sound Settings to Settings Page
// ============================================================================

import SoundSettingsIntegration from '../components/SoundSettingsIntegration';

function SettingsPage() {
  return (
    <div className="settings-container">
      <h1>الإعدادات</h1>
      
      <section>
        <h2>إعدادات عامة</h2>
        {/* other settings */}
      </section>

      {/* قسم إعدادات الأصوات */}
      <section>
        <h2>الأصوات والنوتيفيكشن</h2>
        <SoundSettingsIntegration />
      </section>

      <section>
        <h2>إعدادات أخرى</h2>
        {/* more settings */}
      </section>
    </div>
  );
}

// ============================================================================
// Example 7: Adding Sound Mute Button to Header
// ============================================================================

import { Volume2, VolumeX } from 'lucide-react';
import { volumeUtils } from '../utils/soundUtils';

function HeaderWithSoundControl() {
  const [isMuted, setIsMuted] = React.useState(false);

  const toggleMute = () => {
    if (isMuted) {
      volumeUtils.unmute();
    } else {
      volumeUtils.mute();
    }
    setIsMuted(!isMuted);
  };

  return (
    <header>
      <div className="header-content">
        <h1>Zanoun</h1>
        
        {/* Sound control button */}
        <button
          onClick={toggleMute}
          className="sound-control-btn"
          title={isMuted ? 'تفعيل الصوت' : 'كتم الصوت'}
        >
          {isMuted ? (
            <VolumeX className="w-5 h-5" />
          ) : (
            <Volume2 className="w-5 h-5" />
          )}
        </button>
      </div>
    </header>
  );
}

// ============================================================================
// Example 8: Adding Sound with Debounce (Prevent Sound Spam)
// ============================================================================

import { createDebouncedSound } from '../utils/soundUtils';

function SearchableTable() {
  // إنشاء صوت مع تأخير 300ms لمنع الإزعاج
  const debouncedSearchSound = createDebouncedSound('active', 300);

  const handleSearch = (query: string) => {
    debouncedSearchSound(); // سيشتغل مرة واحدة فقط كل 300ms
    
    // ... باقي كود البحث
  };

  return (
    <input
      type="text"
      placeholder="ابحث..."
      onChange={(e) => handleSearch(e.target.value)}
    />
  );
}

// ============================================================================
// Example 9: Adding Sound to Important Alerts
// ============================================================================

import { soundPatterns } from '../utils/soundUtils';

function CriticalAlertComponent({ message }: { message: string }) {
  React.useEffect(() => {
    // تشغيل تنبيه متكرر للتنبيهات المهمة
    soundPatterns.onImportantAlert();
    
    return () => {
      // إيقاف التنبيه عند إغلاق المكون
      soundPatterns.dismissImportantAlert();
    };
  }, []);

  const handleDismiss = () => {
    soundPatterns.dismissImportantAlert();
    // ... باقي كود الإغلاق
  };

  return (
    <div className="alert alert-critical">
      <p>{message}</p>
      <button onClick={handleDismiss}>تم الفهم</button>
    </div>
  );
}

// ============================================================================
// Example 10: Testing Sound System
// ============================================================================

import { testAllSounds, getSoundPreferences } from '../utils/soundUtils';

async function TestSoundsPage() {
  const preferences = getSoundPreferences();

  return (
    <div>
      <h2>اختبار الأصوات</h2>
      
      <div className="preferences-info">
        <p>حالة الأصوات: {preferences.enabled ? 'مفعل' : 'معطل'}</p>
        <p>مستوى الصوت: {preferences.volume}%</p>
        <p>أصوات مخصصة: {preferences.hasCustomSounds.success ? 'نعم' : 'لا'}</p>
      </div>

      <button onClick={testAllSounds}>اختبر جميع الأصوات</button>
      
      <div className="individual-tests">
        <button onClick={() => soundService.playActive()}>اختبر صوت التنشيط</button>
        <button onClick={() => soundService.playSuccess()}>اختبر صوت النجاح</button>
        <button onClick={() => soundService.playError()}>اختبر صوت الخطأ</button>
      </div>
    </div>
  );
}

// ============================================================================
// INTEGRATION CHECKLIST
// ============================================================================

/*
✅ Steps to integrate sounds into your app:

1. استخدم soundService مباشرة:
   import soundService from './soundService';
   soundService.play('success');

2. أضف SoundSettingsIntegration إلى صفحة الإعدادات:
   import SoundSettingsIntegration from './components/SoundSettingsIntegration';
   <SoundSettingsIntegration />

3. استخدم useSoundSettings hook في المكونات:
   const { playSound } = useSoundSettings();

4. استخدم soundPatterns و soundUtils للأنماط الشائعة:
   import { soundPatterns } from './utils/soundUtils';

5. اختبر الأصوات:
   import { testAllSounds } from './utils/soundUtils';
   testAllSounds();

✅ قوائم التحقق الموصى بها:
   - [ ] أضف الأصوات إلى إكمال الطلبات
   - [ ] أضف الأصوات إلى استقبال الرسائل
   - [ ] أضف الأصوات إلى الأخطاء الحرجة
   - [ ] أضف واجهة الإعدادات للمستخدمين
   - [ ] اختبر الأصوات في بيئة الإنتاج
   - [ ] تحقق من توافق المتصفح
*/
