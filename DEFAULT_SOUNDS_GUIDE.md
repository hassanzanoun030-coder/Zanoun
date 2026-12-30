# 🎵 الأصوات الافتراضية MP3/WAV - دليل الاستخدام

## 📍 موقع الملفات

الملفات الصوتية الافتراضية موجودة في:
```
public/sounds/
├── success.wav   ✅ صوت النجاح
├── error.wav     ❌ صوت الخطأ
└── active.wav    ⚠️ صوت التنشيط
```

---

## ✨ المميزات

- ✅ **أصوات افتراضية جاهزة** - لا حاجة لتحميل ملفات
- ✅ **سهولة الاستخدام** - استخدم بدون إعدادات إضافية
- ✅ **سقوط آمن** - إذا فشل الملف، يرجع إلى Web Audio API
- ✅ **قابلية التبديل** - بدّل بين الأصوات الافتراضية والمخصصة بسهولة
- ✅ **أداء عالي** - ملفات صوتية محسنة

---

## 🚀 الاستخدام السريع

### استخدام الأصوات الافتراضية (الوضع الافتراضي)
```typescript
import soundService from './soundService';

// الأصوات الافتراضية تعمل بدون أي إعدادات
soundService.playSuccess();  // ✅ سيشغل success.wav
soundService.playError();    // ❌ سيشغل error.wav
soundService.playActive();   // ⚠️ سيشغل active.wav
```

### التبديل إلى الأصوات الافتراضية صراحة
```typescript
// تفعيل الأصوات الافتراضية (هي مفعلة بشكل افتراضي)
soundService.useDefaultSounds();

// الآن جميع الأصوات ستكون افتراضية
soundService.play('success');
```

### التبديل إلى أصوات مخصصة
```typescript
// استخدم أصوات المستخدم المخصصة
soundService.useCustomSounds();

// الآن ستستخدم الملفات المحملة من قبل المستخدم
soundService.play('success');
```

### العودة إلى الافتراضية
```typescript
soundService.useDefaultSounds();
```

---

## 🔧 التحكم الكامل بالإعدادات

```typescript
import soundService from './soundService';

// الحصول على مسارات الأصوات الافتراضية
const defaultPaths = soundService.getDefaultSoundPaths();
console.log(defaultPaths);
// {
//   active: '/sounds/active.wav',
//   success: '/sounds/success.wav',
//   error: '/sounds/error.wav'
// }

// تعيين الإعدادات
soundService.setConfig({
  useDefaultFiles: true,  // استخدم الملفات الافتراضية
  useCustom: false,       // لا تستخدم ملفات مخصصة
  volume: 0.7            // مستوى الصوت
});

// الحصول على الإعدادات الحالية
const config = soundService.getConfig();
console.log(config);
```

---

## 📋 نموذج الأولويات

النظام يستخدم النموذج التالي عند التشغيل:

1. **الملفات الافتراضية** (إذا كانت `useDefaultFiles` مفعلة) ← **الأولوية الأولى**
2. **الملفات المخصصة** (إذا كانت `useCustom` مفعلة)
3. **Web Audio API** (الصوت المولد برمجياً) ← **الاحتياطي**

```typescript
// مثال على سلوك النظام:

// المرحلة 1: محاولة تشغيل الملف الافتراضي
soundService.setConfig({ useDefaultFiles: true });
soundService.play('success');  // ✅ يشغل /sounds/success.wav

// المرحلة 2: إذا فشل الملف، يرجع إلى Web Audio API
// (تلقائياً، بدون تدخل من المستخدم)

// المرحلة 3: تحميل ملف مخصص
soundService.setConfig({ useCustom: true, useDefaultFiles: false });
soundService.play('success');  // ✅ يشغل الملف المخصص

// المرحلة 4: العودة إلى الافتراضية
soundService.useDefaultSounds();
soundService.play('success');  // ✅ يشغل /sounds/success.wav
```

---

## 🎧 في مكونات React

```typescript
import useSoundSettings from './hooks/useSoundSettings';

function AudioSettings() {
  const { playSound, setConfig } = useSoundSettings();

  const switchToDefault = () => {
    setConfig({ useDefaultFiles: true, useCustom: false });
    playSound('success');
  };

  const switchToCustom = () => {
    setConfig({ useCustom: true, useDefaultFiles: false });
    playSound('success');
  };

  return (
    <div>
      <button onClick={switchToDefault}>استخدم الأصوات الافتراضية</button>
      <button onClick={switchToCustom}>استخدم أصوات مخصصة</button>
    </div>
  );
}
```

---

## 🎯 الحالات الشائعة

### استخدام الأصوات الافتراضية فقط (بدون تحميل)
```typescript
// لا تحتاج إلى فعل شيء - الأصوات الافتراضية مفعلة بشكل افتراضي
soundService.playSuccess();
soundService.playError();
soundService.playActive();
```

### السماح للمستخدم بالاختيار
```typescript
import SoundSettingsIntegration from './components/SoundSettingsIntegration';

<SoundSettingsIntegration />
// سيسمح للمستخدم بـ:
// 1. استخدام الأصوات الافتراضية
// 2. تحميل ملفات مخصصة
// 3. التحكم بمستوى الصوت
```

### تعطيل الأصوات الافتراضية مؤقتاً
```typescript
soundService.setConfig({ useDefaultFiles: false });
soundService.play('success'); // سيحاول استخدام ملف مخصص أو Web Audio API
```

---

## 🧪 اختبار الأصوات الافتراضية

```typescript
import soundService from './soundService';

// اختبر كل صوت
async function testDefaultSounds() {
  const sounds = ['active', 'success', 'error'] as const;
  
  // تأكد من تفعيل الأصوات الافتراضية
  soundService.useDefaultSounds();
  
  for (const sound of sounds) {
    console.log(`🔊 اختبار ${sound}...`);
    soundService.play(sound);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log('✅ اختبار مكتمل');
}

testDefaultSounds();
```

---

## 📊 جدول الحالات

| الحالة | useDefaultFiles | useCustom | النتيجة |
|--------|-----------------|-----------|---------|
| افتراضي | `true` | `false` | يشغل `/sounds/*.wav` |
| مخصص | `false` | `true` | يشغل ملف مخصص |
| كلاهما | `true` | `true` | يشغل `/sounds/*.wav` |
| لا شيء | `false` | `false` | Web Audio API |

---

## 🔄 سير العمل الموصى به

### للمستخدمين العاديين
```
1. البرنامج يستخدم الأصوات الافتراضية بشكل افتراضي ✅
2. يمكن تحميل أصوات مخصصة من الإعدادات
3. سيتم التبديل تلقائياً
```

### للمطورين
```
1. استخدم soundService.useDefaultSounds() للأصوات الافتراضية
2. استخدم soundService.useCustomSounds() للملفات المخصصة
3. استخدم soundService.getDefaultSoundPaths() للحصول على المسارات
```

---

## ⚙️ الإضافة اليدوية للملفات

إذا أردت إضافة ملفات صوتية افتراضية جديدة:

1. **أضف الملف** في `public/sounds/`
   ```
   public/sounds/
   ├── success.wav     (موجود ✅)
   ├── error.wav       (موجود ✅)
   ├── active.wav      (موجود ✅)
   └── custom-sound.wav (جديد)
   ```

2. **حدّث DEFAULT_SOUNDS** في `soundService.ts`
   ```typescript
   const DEFAULT_SOUNDS = {
     active: '/sounds/active.wav',
     success: '/sounds/success.wav',
     error: '/sounds/error.wav',
     custom: '/sounds/custom-sound.wav'  // جديد
   };
   ```

3. **أضف دالة تشغيل**
   ```typescript
   playCustom(): void {
     if (this.config.useDefaultFiles) {
       this.playCustomAudio(DEFAULT_SOUNDS.custom);
     } else {
       this.playBeep(500, 150);
     }
   }
   ```

---

## 🐛 استكشاف الأخطاء

| المشكلة | الحل |
|--------|------|
| الملف لا يشتغل | تحقق من المسار `/sounds/` |
| صوت مشوه | تحقق من صيغة ملف الـ WAV |
| بطء في التحميل | استخدم ملفات صوتية صغيرة الحجم |
| خطأ CORS | تأكد من أن الملفات في `public/` |

---

## 📞 المساعدة

- **للأسئلة:** راجع `SOUND_SETTINGS_GUIDE.md`
- **للأمثلة:** راجع `SOUND_INTEGRATION_EXAMPLES.ts`
- **للمرجع السريع:** راجع `QUICK_SOUND_REFERENCE.md`

---

**تم التحديث:** مايو 2026
**الحالة:** ✅ جاهز للاستخدام
