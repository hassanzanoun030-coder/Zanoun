# نظام الأصوات المخصصة - دليل الاستخدام

## 📋 نظرة عامة

تم إضافة نظام أصوات مخصص وقابل للتكوين إلى التطبيق يدعم:
- ✅ تحميل ملفات صوتية مخصصة (MP3, WAV, OGG, etc.)
- ✅ استبدال جميع الأصوات (تنشيط، نجاح، خطأ)
- ✅ التحكم بمستوى الصوت
- ✅ التبديل بين الأصوات المخصصة والافتراضية
- ✅ معاينة واختبار الأصوات
- ✅ حفظ الإعدادات بشكل دائم

## 🎯 الملفات المضافة والمعدلة

### 1. **soundService.ts** (معدل)
ملف الخدمة الرئيسي الذي يدير تشغيل الأصوات:
- دعم الأصوات المخصصة والافتراضية
- إدارة الإعدادات عبر localStorage
- التحكم بمستوى الصوت

### 2. **components/SoundSettingsModal.tsx** (جديد)
نافذة مشروطة لتعديل إعدادات الأصوات:
- واجهة مستخدم لتحميل ملفات صوتية
- منظم الصوت (Volume Control)
- معاينة الأصوات
- حفظ الإعدادات

### 3. **hooks/useSoundSettings.ts** (جديد)
React Hook لإدارة إعدادات الأصوات في المكونات:
- الوصول إلى الإعدادات الحالية
- تشغيل الأصوات
- تحميل ملفات صوتية جديدة
- إدارة التنبيهات

### 4. **components/SoundSettingsIntegration.tsx** (جديد)
مثال تكامل يوضح الاستخدام الصحيح

## 🚀 طرق الاستخدام

### الطريقة 1: استخدام soundService مباشرة

```typescript
import soundService from '../soundService';

// تشغيل الأصوات
soundService.playActive();    // صوت التنشيط
soundService.playSuccess();   // صوت النجاح
soundService.playError();     // صوت الخطأ
soundService.play('success'); // نفس الشيء

// إدارة الإعدادات
soundService.setConfig({
  useCustom: true,
  volume: 0.7
});

const config = soundService.getConfig();

// التنبيهات المستمرة
soundService.startAlarm();
soundService.stopAlarm();
```

### الطريقة 2: استخدام React Hook

```typescript
import useSoundSettings from '../hooks/useSoundSettings';

function MyComponent() {
  const { 
    config, 
    playSound, 
    uploadCustomSound,
    startAlarm,
    stopAlarm 
  } = useSoundSettings();

  const handleOrderComplete = async () => {
    playSound('success');
  };

  const handleError = () => {
    playSound('error');
  };

  return (
    <div>
      <button onClick={handleOrderComplete}>أكمل الطلب</button>
      <button onClick={handleError}>اختبر الخطأ</button>
      <p>مستوى الصوت: {Math.round(config.volume * 100)}%</p>
    </div>
  );
}
```

### الطريقة 3: تطبيق واجهة الإعدادات

```typescript
import SoundSettingsIntegration from '../components/SoundSettingsIntegration';

function SettingsPage() {
  return (
    <div>
      <h1>الإعدادات</h1>
      <SoundSettingsIntegration />
    </div>
  );
}
```

## 📁 تحميل ملفات صوتية مخصصة

### الصيغ المدعومة:
- MP3 (.mp3)
- WAV (.wav)
- OGG (.ogg)
- FLAC (.flac)
- M4A (.m4a)

### متطلبات الملف:
- **الحد الأقصى للحجم**: 5 MB
- **مدة الصوت**: 1-10 ثواني (موصى به)
- **معدل العينات**: 44.1 kHz أو أعلى

## 🎵 الأصوات الافتراضية

إذا لم تحمل أصوات مخصصة، التطبيق يستخدم:
- **صوت التنشيط**: موجة جيبية 660 Hz، 140 ms
- **صوت النجاح**: موجة جيبية 880 Hz، 180 ms
- **صوت الخطأ**: موجة جيبية 220 Hz، 220 ms

## 💾 تخزين البيانات

الإعدادات تُحفظ تلقائياً في:
```
localStorage.soundConfig = {
  "active": "data:audio/...",
  "success": "data:audio/...",
  "error": "data:audio/...",
  "useCustom": true,
  "volume": 0.5
}
```

## 🧪 اختبار الأصوات

```typescript
import soundService from '../soundService';

// اختبر صوت معين
soundService.play('success');

// مع تأخير
setTimeout(() => soundService.play('error'), 1000);

// كل ثانية
setInterval(() => soundService.play('active'), 1000);
```

## ⚙️ التخصيص المتقدم

### تغيير الإعدادات برمجياً

```typescript
import soundService from '../soundService';

soundService.setConfig({
  useCustom: true,
  volume: 0.8,
  active: 'data:audio/...' // Base64 encoded audio
});
```

### دمج مع الأحداث

```typescript
// عند استقبال إشعار جديد
onNewNotification={() => soundService.playActive()};

// عند إكمال طلب
onOrderComplete={() => soundService.playSuccess()};

// عند حدوث خطأ
onError={() => soundService.playError()};

// عند تنبيه مهم
onImportantAlert={() => soundService.startAlarm()};

// إيقاف التنبيه
onAlertDismiss={() => soundService.stopAlarm()};
```

## 🔧 استكشاف الأخطاء

### الصوت لا يشتغل؟
1. تحقق من إعدادات صوت النظام
2. تأكد من تفعيل الصوت في إعدادات التطبيق
3. جرب الأصوات الافتراضية أولاً
4. افحص وحدة التحكم للأخطاء (F12)

### الملف الصوتي لم يحمّل؟
1. تحقق من صيغة الملف
2. تأكد من أن حجم الملف أقل من 5 MB
3. جرب ملف صوتي مختلف
4. افحص أذونات المتصفح

## 📚 أمثلة إضافية

### إنشاء تنبيه مخصص

```typescript
function NotificationAlert({ message }: { message: string }) {
  const { playSound } = useSoundSettings();

  useEffect(() => {
    playSound('success');
  }, [message]);

  return <div>{message}</div>;
}
```

### مدير الأصوات

```typescript
class SoundManager {
  playOrderSound = () => soundService.playSuccess();
  playErrorSound = () => soundService.playError();
  playAlertSound = () => soundService.playActive();
  playAlarm = () => soundService.startAlarm();
  stopAlarm = () => soundService.stopAlarm();
}

const soundManager = new SoundManager();
```

## 📞 الدعم والمساعدة

للأسئلة والمشاكل، يرجى التواصل مع فريق الدعم.

---

تم التحديث: مايو 2026
