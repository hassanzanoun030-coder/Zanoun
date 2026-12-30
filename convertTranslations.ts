import fs from 'fs';
import path from 'path';
import { translations } from './src/translations'; // يشير إلى src/translations.ts

const localesDir = path.resolve('public/locales');

/**
 * سكريبت لتحويل كائن الترجمات من TypeScript إلى ملفات JSON
 * لتصغير حجم الحزمة الأساسية (Bundle Size) وتحسين الأداء
 */
function convert() {
  try {
    console.log('[i18n] بدء عملية تحويل ملفات الترجمة...');
    Object.entries(translations).forEach(([lng, namespaces]) => {
      const dir = path.join(localesDir, lng);
      
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
  
      // تقسيم الكائن إلى ملفات بناءً على المفاتيح (common, dashboard, etc)
      Object.entries(namespaces).forEach(([ns, content]) => {
        const filePath = path.join(dir, `${ns}.json`);
        fs.writeFileSync(filePath, JSON.stringify(content, null, 2), 'utf-8');
        console.log(`✅ [i18n] تم إنشاء الملف: ${lng}/${ns}.json`);
      });
    });
    console.log('🎉 [i18n] اكتملت عملية التحويل بنجاح!');
  } catch (error) {
    console.error('❌ [i18n] حدث خطأ أثناء تحويل ملفات الترجمة:', error);
    process.exit(1); // إنهاء العملية مع رمز خطأ
  }
}

convert();