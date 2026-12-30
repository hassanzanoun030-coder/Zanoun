/**
 * DEFAULT SOUNDS EXAMPLES
 * 
 * Examples of using default MP3/WAV sounds from public/sounds/
 */

// ============================================================================
// Example 1: استخدام الأصوات الافتراضية البسيط
// ============================================================================

import soundService from './soundService';

// الأصوات الافتراضية مفعلة بشكل تلقائي
function simpleExample() {
  soundService.playSuccess();  // ✅ يشغل /sounds/success.wav
  soundService.playError();    // ❌ يشغل /sounds/error.wav
  soundService.playActive();   // ⚠️ يشغل /sounds/active.wav
}

// ============================================================================
// Example 2: التبديل بين الأصوات الافتراضية والمخصصة
// ============================================================================

function switchBetweenSounds() {
  // استخدم الأصوات الافتراضية
  soundService.useDefaultSounds();
  soundService.playSuccess(); // ✅ من /sounds/success.wav

  // بعد حين، استخدم أصوات مخصصة
  soundService.useCustomSounds();
  soundService.playSuccess(); // ✅ من ملف مخصص (أو Web Audio)

  // العودة إلى الافتراضية
  soundService.useDefaultSounds();
  soundService.playSuccess(); // ✅ من /sounds/success.wav مرة أخرى
}

// ============================================================================
// Example 3: الحصول على مسارات الأصوات الافتراضية
// ============================================================================

function getDefaultPaths() {
  const paths = soundService.getDefaultSoundPaths();
  console.log('مسارات الأصوات الافتراضية:');
  console.log(paths);
  // {
  //   active: '/sounds/active.wav',
  //   success: '/sounds/success.wav',
  //   error: '/sounds/error.wav'
  // }
}

// ============================================================================
// Example 4: التحكم الكامل بالإعدادات
// ============================================================================

function fullConfiguration() {
  // تعيين الإعدادات
  soundService.setConfig({
    useDefaultFiles: true,   // استخدم الملفات الافتراضية
    useCustom: false,        // لا تستخدم ملفات مخصصة
    volume: 0.8              // مستوى الصوت 80%
  });

  // اختبر الأصوات الجديدة
  soundService.playSuccess();

  // الحصول على الإعدادات الحالية
  const currentConfig = soundService.getConfig();
  console.log('الإعدادات الحالية:', currentConfig);
}

// ============================================================================
// Example 5: في مكون React مع Hook
// ============================================================================

import React from 'react';
import useSoundSettings from './hooks/useSoundSettings';

export function AudioSettingsComponent() {
  const { playSound, setConfig, config } = useSoundSettings();

  const handleUseDefault = () => {
    setConfig({ 
      useDefaultFiles: true,
      useCustom: false 
    });
    playSound('success');
  };

  const handleUseCustom = () => {
    setConfig({ 
      useDefaultFiles: false,
      useCustom: true 
    });
    playSound('success');
  };

  return (
    <div className="audio-settings">
      <h3>إعدادات الأصوات</h3>
      
      <div className="option">
        <label>
          <input
            type="radio"
            name="sound-type"
            checked={config.useDefaultFiles && !config.useCustom}
            onChange={handleUseDefault}
          />
          استخدام الأصوات الافتراضية
        </label>
      </div>

      <div className="option">
        <label>
          <input
            type="radio"
            name="sound-type"
            checked={config.useCustom}
            onChange={handleUseCustom}
          />
          استخدام أصوات مخصصة
        </label>
      </div>

      <button onClick={() => playSound('success')}>اختبر الصوت</button>
    </div>
  );
}

// ============================================================================
// Example 6: في مكون OrdersTable مع الأصوات الافتراضية
// ============================================================================

import { useCallback } from 'react';

export function OrdersTableWithDefaultSounds() {
  // تأكد من استخدام الأصوات الافتراضية
  React.useEffect(() => {
    soundService.useDefaultSounds();
  }, []);

  const handleOrderComplete = useCallback(async (orderId: string) => {
    try {
      // ... كود إكمال الطلب
      
      // شغّل صوت النجاح الافتراضي
      soundService.playSuccess();
      
      // عرض رسالة للمستخدم
      showSuccess('تم إكمال الطلب بنجاح');
    } catch (error) {
      // شغّل صوت الخطأ الافتراضي
      soundService.playError();
      
      showError('فشل إكمال الطلب');
    }
  }, []);

  return (
    <table>
      {/* محتوى الجدول */}
    </table>
  );
}

// ============================================================================
// Example 7: اختبار جميع الأصوات الافتراضية
// ============================================================================

export async function testDefaultSounds() {
  // تأكد من تفعيل الأصوات الافتراضية
  soundService.useDefaultSounds();

  const soundTypes = [
    { type: 'active', label: 'صوت التنشيط' },
    { type: 'success', label: 'صوت النجاح' },
    { type: 'error', label: 'صوت الخطأ' }
  ] as const;

  for (const { type, label } of soundTypes) {
    console.log(`🔊 اختبار: ${label}`);
    soundService.play(type);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('✅ انتهى الاختبار');
}

// ============================================================================
// Example 8: نموذج كامل لإدارة الأصوات
// ============================================================================

class AudioManager {
  private isUsingDefault = true;

  init() {
    // ابدأ بالأصوات الافتراضية
    soundService.useDefaultSounds();
    this.isUsingDefault = true;
    console.log('✅ تم تهيئة مدير الأصوات');
  }

  switchToDefault() {
    soundService.useDefaultSounds();
    this.isUsingDefault = true;
    console.log('🔊 تم التبديل إلى الأصوات الافتراضية');
  }

  switchToCustom() {
    soundService.useCustomSounds();
    this.isUsingDefault = false;
    console.log('🎵 تم التبديل إلى الأصوات المخصصة');
  }

  playSuccess() {
    if (this.isUsingDefault) {
      console.log('▶️ تشغيل: /sounds/success.wav');
    } else {
      console.log('▶️ تشغيل: ملف صوت مخصص');
    }
    soundService.playSuccess();
  }

  playError() {
    if (this.isUsingDefault) {
      console.log('▶️ تشغيل: /sounds/error.wav');
    } else {
      console.log('▶️ تشغيل: ملف صوت مخصص');
    }
    soundService.playError();
  }

  getCurrentMode() {
    return this.isUsingDefault ? 'افتراضي' : 'مخصص';
  }
}

// الاستخدام:
const audioManager = new AudioManager();
audioManager.init();
audioManager.playSuccess();        // ✅
audioManager.switchToCustom();
audioManager.playError();          // ❌
audioManager.switchToDefault();
console.log(`الوضع الحالي: ${audioManager.getCurrentMode()}`);

// ============================================================================
// Example 9: Integration مع إعدادات التطبيق
// ============================================================================

import SoundSettingsIntegration from './components/SoundSettingsIntegration';

export function SettingsPageWithDefaults() {
  // يسمح للمستخدم بـ:
  // 1. استخدام الأصوات الافتراضية (الوضع الافتراضي)
  // 2. تحميل أصوات مخصصة
  // 3. التحكم بمستوى الصوت

  return (
    <div className="settings">
      <h1>الإعدادات</h1>
      <section>
        <h2>الأصوات والنوتيفيكشن</h2>
        <SoundSettingsIntegration />
        {/* 
          المكون سيعرض:
          - خيار استخدام الأصوات الافتراضية (مختار بشكل افتراضي)
          - خيار تحميل ملفات مخصصة
          - مستوى التحكم بالصوت
          - زر للاختبار
        */}
      </section>
    </div>
  );
}

// ============================================================================
// Example 10: معالجة الأخطاء والاحتياطيات
// ============================================================================

export async function robustSoundPlayback() {
  try {
    // جرب الأصوات الافتراضية أولاً
    soundService.useDefaultSounds();
    soundService.playSuccess();
    console.log('✅ تم تشغيل صوت افتراضي بنجاح');
  } catch (error) {
    console.warn('⚠️ فشل الصوت الافتراضي، جارٍ الاحتياطي...');
    
    try {
      // إذا فشل، جرب Web Audio API
      soundService.useCustomSounds();
      soundService.playSuccess();
      console.log('✅ تم تشغيل Web Audio API بنجاح');
    } catch (fallbackError) {
      console.error('❌ فشل تشغيل الصوت تماماً', fallbackError);
    }
  }
}

// ============================================================================
// QUICK START
// ============================================================================

/*
// في أسرع وقت:
1. soundService.useDefaultSounds();       // تفعيل الافتراضية
2. soundService.playSuccess();            // تشغيل صوت
3. soundService.playError();              // تشغيل خطأ
4. soundService.playActive();             // تشغيل تنشيط

// في مكون React:
const { playSound } = useSoundSettings();
<button onClick={() => playSound('success')}>اكمل</button>

// للتبديل:
soundService.useDefaultSounds();  // الافتراضية
soundService.useCustomSounds();   // المخصصة
*/

export default {
  simpleExample,
  switchBetweenSounds,
  getDefaultPaths,
  fullConfiguration,
  testDefaultSounds,
  AudioManager,
  robustSoundPlayback
};
