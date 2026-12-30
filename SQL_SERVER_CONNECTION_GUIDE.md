# 🔗 دليل اتصال SQL Server التلقائي

## نظرة عامة
تم إضافة نظام اتصال تلقائي بـ SQL Server يتم تفعيله عند بدء تطبيق الخادم. النظام يشمل:

✅ اتصال تلقائي عند بدء الخادم  
✅ معالجة شاملة للأخطاء  
✅ إعادة محاولة الاتصال (5 محاولات، كل 5 ثوانٍ)  
✅ واجهة إدارة سهلة في الإعدادات  
✅ اختبار الاتصال الفوري  

---

## التثبيت والإعداد الأولي

### 1. تثبيت المكتبات
تم إضافة مكتبة `mssql` إلى `package.json`:
```bash
npm install
```

### 2. إضافة Component إلى الواجهة
أضف المكون إلى صفحة الإعدادات:

```tsx
import DatabaseConnectionSettings from '@/components/DatabaseConnectionSettings';

// في صفحة الإعدادات:
<DatabaseConnectionSettings />
```

---

## API Endpoints

### 1. الحصول على حالة الاتصال
```
GET /api/database/status
```

**الرد الناجح:**
```json
{
  "isConnected": true,
  "config": {
    "server": "localhost",
    "port": 1433,
    "database": "master",
    "username": "sa"
  },
  "retryCount": 0
}
```

---

### 2. تكوين واختبار الاتصال
```
POST /api/database/configure
```

**البيانات المطلوبة:**
```json
{
  "serverName": "localhost",
  "port": 1433,
  "databaseName": "MyDatabase",
  "username": "sa",
  "password": "MyPassword123",
  "authType": "default",
  "encrypt": true,
  "trustServerCertificate": false
}
```

**الرد الناجح:**
```json
{
  "success": true,
  "message": "Database configured and connected successfully",
  "config": {
    "server": "localhost",
    "port": 1433,
    "database": "MyDatabase"
  }
}
```

---

### 3. اختبار الاتصال
```
POST /api/database/test
```

**الرد الناجح:**
```json
{
  "success": true,
  "message": "Database connection test successful",
  "info": {
    "database_name": "MyDatabase",
    "sql_version": "Microsoft SQL Server 2019...",
    "table_count": 15
  }
}
```

---

### 4. الحصول على معلومات قاعدة البيانات
```
GET /api/database/info
```

**الرد:**
```json
{
  "database_name": "MyDatabase",
  "sql_version": "Microsoft SQL Server 2019...",
  "table_count": 15
}
```

---

### 5. تنفيذ استعلام مخصص
```
POST /api/database/query
```

**البيانات المطلوبة:**
```json
{
  "username": "admin_username",
  "password": "admin_password",
  "query": "SELECT TOP 10 * FROM YourTable",
  "params": []
}
```

---

## ملفات النظام

### 1. `src/server/databaseService.ts`
خدمة إدارة الاتصال بقاعدة البيانات:
- `initializeDatabaseConfig()` - تهيئة التكوين
- `connectToDatabase()` - الاتصال مع إعادة المحاولة
- `testConnection()` - اختبار الاتصال
- `executeQuery()` - تنفيذ استعلام
- `getDatabaseInfo()` - الحصول على معلومات DB
- `disconnectDatabase()` - قطع الاتصال

### 2. `src/components/DatabaseConnectionSettings.tsx`
واجهة الإدارة:
- عرض حالة الاتصال الحالية
- تعديل بيانات الاتصال
- اختبار الاتصال الفوري
- معالجة الأخطاء والرسائل

### 3. `server.ts`
المودل الرئيسي:
- استيراد خدمة قاعدة البيانات
- إضافة endpoints الاتصال
- تفعيل الاتصال التلقائي عند البدء

---

## تخزين الإعدادات

يتم حفظ إعدادات الاتصال في ملف `default_settings.json`:

```json
{
  "sqlServer": {
    "serverName": "localhost",
    "port": 1433,
    "databaseName": "MyDatabase",
    "username": "sa",
    "authType": "default",
    "encrypt": true,
    "trustServerCertificate": false
  }
}
```

---

## المتغيرات البيئية (اختيارية)

يمكن تعيين إعدادات الاتصال عبر متغيرات البيئة:

```env
SQL_SERVER=localhost
SQL_PORT=1433
SQL_DATABASE=master
SQL_USERNAME=sa
SQL_PASSWORD=MyPassword123
```

---

## منطق إعادة المحاولة

عند فشل الاتصال الأول:
1. ✓ محاولة 1 - فشل
2. ✓ انتظار 5 ثوانٍ
3. ✓ محاولة 2 - فشل
4. ✓ انتظار 5 ثوانٍ
5. ... (حتى 5 محاولات)

بعد 5 محاولات فاشلة:
- ⚠️ تسجيل خطأ
- ⚠️ الانتظار لـ 30 ثانية ثم إعادة المحاولة تلقائياً

---

## سيناريوهات الاستخدام

### السيناريو 1: الاتصال المحلي
العميل على نفس الشبكة:
```json
{
  "serverName": "DESKTOP-ABC123\\SQLEXPRESS",
  "port": 1433,
  "databaseName": "ZanounDB",
  "username": "sa",
  "password": "SecurePassword123",
  "authType": "default"
}
```

### السيناريو 2: الاتصال البعيد
عبر عنوان IP:
```json
{
  "serverName": "192.168.1.100",
  "port": 1433,
  "databaseName": "CompanyDB",
  "username": "sqluser",
  "password": "SecurePassword123",
  "authType": "default"
}
```

### السيناريو 3: Windows Authentication
بدون كلمة مرور:
```json
{
  "serverName": "SERVER-NAME\\SQLEXPRESS",
  "port": 1433,
  "databaseName": "ZanounDB",
  "authType": "windows"
}
```

---

## معالجة الأخطاء الشائعة

### ❌ خطأ: "Connection refused"
**السبب:** SQL Server غير مشغل أو المنفذ مختلف
**الحل:**
1. تأكد من تشغيل SQL Server
2. تحقق من المنفذ الصحيح (1433 افتراضي)
3. تحقق من جدار الحماية

### ❌ خطأ: "Login failed"
**السبب:** بيانات المصادقة غير صحيحة
**الحل:**
1. تحقق من اسم المستخدم والكلمة
2. تأكد من نوع المصادقة (SQL vs Windows)

### ❌ خطأ: "Connection timeout"
**السبب:** الخادم بطيء أو غير متاح
**الحل:**
1. تحقق من توفر الخادم
2. تحقق من الاتصال بالشبكة
3. زيادة Timeout إذا لزم الأمر

---

## البث عبر WebSockets

عند الاتصال الناجح، يتم بث الحدث للعملاء:

```javascript
socket.on('database-connected', (data) => {
  console.log('Database connected:', data);
  // تحديث واجهة المستخدم
});
```

---

## الخطوات التالية

بعد تثبيت النظام:

1. ✓ أضف Component إلى صفحة الإعدادات
2. ✓ اختبر الاتصال من الواجهة
3. ✓ تحقق من السجلات (console)
4. ✓ نفذ queries للجداول المطلوبة
5. ✓ اختبر مع العملاء الفعليين

---

## الملخص

✅ اتصال تلقائي يعمل عند بدء التطبيق  
✅ معالجة أخطاء شاملة وإعادة محاولة  
✅ واجهة سهلة الاستخدام  
✅ API بسيط وقوي  
✅ تخزين آمن للإعدادات  

يمكنك الآن بدء استخدام النظام! 🚀
