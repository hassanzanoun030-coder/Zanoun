#!/usr/bin/env md
# 🎵 دليل الأصوات المخصصة - مرجع سريع

## الاستخدام السريع (Copy-Paste)

### 1️⃣ تشغيل صوت بسيط
```typescript
import soundService from './soundService';

soundService.play('success');  // ✅ صوت النجاح
soundService.play('error');    // ❌ صوت الخطأ
soundService.play('active');   // ⚠️ صوت التنشيط
```

### 2️⃣ استخدام في مكون React
```typescript
import useSoundSettings from './hooks/useSoundSettings';

const { playSound } = useSoundSettings();
<button onClick={() => playSound('success')}>اكمل</button>
```

### 3️⃣ استخدام الأنماط الجاهزة
```typescript
import { soundPatterns } from './utils/soundUtils';

soundPatterns.onFormSubmitSuccess();    // ✅
soundPatterns.onFormSubmitError();      // ❌
soundPatterns.onNewMessage();           // 📧
soundPatterns.onImportantAlert();       // 🚨
soundPatterns.dismissImportantAlert();  // ⏹️
```

### 4️⃣ إضافة الواجهة إلى الإعدادات
```typescript
import SoundSettingsIntegration from './components/SoundSettingsIntegration';

export function SettingsPage() {
  return (
    <>
      <h1>الإعدادات</h1>
      <SoundSettingsIntegration />
    </>
  );
}
```

---

## الحالات الشائعة

### عند إكمال عملية بنجاح ✅
```typescript
try {
  await api.completeOrder(id);
  soundService.playSuccess();
  showSuccess('تم إكمال الطلب');
} catch (error) {
  soundService.playError();
  showError('فشل الطلب');
}
```

### عند استقبال رسالة جديدة 📧
```typescript
onNewMessage(() => {
  soundService.playActive();
  showNotification('رسالة جديدة');
});
```

### عند حدوث خطأ ❌
```typescript
const handleError = (error: any) => {
  soundService.playError();
  console.error(error);
};
```

### تنبيه مهم 🚨
```typescript
const showCriticalAlert = () => {
  soundService.startAlarm();
  showModal('تنبيه حرج!');
};

const dismissAlert = () => {
  soundService.stopAlarm();
  closeModal();
};
```

### تحكم بالصوت 🔊
```typescript
import { volumeUtils } from './utils/soundUtils';

volumeUtils.increaseVolume();  // زيادة
volumeUtils.decreaseVolume();  // تقليل
volumeUtils.mute();             // كتم
volumeUtils.unmute();           // إلغاء كتم
```

---

## جدول السريع

| العملية | الكود |
|---------|-------|
| صوت النجاح | `soundService.playSuccess()` |
| صوت الخطأ | `soundService.playError()` |
| صوت التنشيط | `soundService.playActive()` |
| تشغيل صوت عام | `soundService.play('success')` |
| زيادة الصوت | `volumeUtils.increaseVolume()` |
| تقليل الصوت | `volumeUtils.decreaseVolume()` |
| كتم الصوت | `volumeUtils.mute()` |
| بدء تنبيه | `soundService.startAlarm()` |
| إيقاف تنبيه | `soundService.stopAlarm()` |
| الحصول على الإعدادات | `soundService.getConfig()` |
| تعيين الإعدادات | `soundService.setConfig({...})` |

---

## اختبار سريع

```typescript
// افتح وحدة التحكم (F12) واكتب:
import soundService from './soundService';
soundService.play('success');  // ستسمع صوت
```

---

## الملفات المهمة

| الملف | الاستخدام |
|------|----------|
| `soundService.ts` | الكود الأساسي |
| `useSoundSettings.ts` | في مكونات React |
| `soundUtils.ts` | الأنماط والأدوات |
| `SoundSettingsModal.tsx` | واجهة الإعدادات |
| `SoundSettingsIntegration.tsx` | دمج في الإعدادات |

---

## صيغ الملفات المدعومة

✅ MP3, WAV, OGG, FLAC, M4A  
📏 أقصى حجم: 5 MB  
⏱️ المدة الموصى بها: 1-10 ثواني

---

## استكشاف الأخطاء السريع

| المشكلة | الحل |
|--------|-------|
| لا صوت | تحقق من مستوى الصوت بالنظام |
| صوت مشوه | قلل مستوى الصوت في الإعدادات |
| ملف لم يحمل | تحقق من صيغة الملف والحجم |
| بطء الأداة | استخدم ملفات صغيرة الحجم |

---

## نصائح مفيدة 💡

1. **استخدم soundPatterns** للأنماط الشائعة
2. **استخدم withSoundEffect** للعمليات غير المتزامنة
3. **استخدم createDebouncedSound** لمنع الإزعاج
4. **اختبر الأصوات** قبل الإطلاق
5. **اسمع الأصوات الافتراضية أولاً** قبل التخصيص

---

## أسرع مثال تكامل

```typescript
// 1. استيراد
import soundService from './soundService';

// 2. استخدام في أي مكان
soundService.playSuccess();

// 3. انتهيت! ✅
```

---

## المصادر

- **التوثيق الكامل:** `SOUND_SETTINGS_GUIDE.md`
- **الأمثلة العملية:** `SOUND_INTEGRATION_EXAMPLES.ts`
- **الملخص الشامل:** `SOUND_SYSTEM_SUMMARY.md`

---

**تلميح:** احفظ هذا الملف للمراجعة السريعة! 📌
