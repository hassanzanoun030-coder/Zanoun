import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { localeNamespaces as ar } from '../../locales/ar';
import { localeNamespaces as en } from '../../locales/en';

const localesDir = path.resolve('public/locales');

const translations = { ar, en };

async function removeStaleJsonFiles(dir: string) {
  if (!existsSync(dir)) return;

  const entries = await fs.readdir(dir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => fs.unlink(path.join(dir, entry.name)))
  );
}

/**
 * سكريبت محسّن لتحويل الترجمات إلى ملفات JSON مقسمة (Namespaces)
 */
async function convert() {
  const entries = Object.entries(translations);
  console.log(`🚀 [i18n] جاري معالجة ${entries.length} لغة...`);

  await Promise.all(entries.map(async ([lng, namespaces]) => {
    const dir = path.join(localesDir, lng);
    
    // إنشاء المجلد إذا لم يكن موجوداً
    await fs.mkdir(dir, { recursive: true });
    await removeStaleJsonFiles(dir);

    // معالجة كل Namespace (مثل common, dashboard) بشكل منفصل
    await Promise.all(Object.entries(namespaces).map(async ([ns, content]) => {
      const filePath = path.join(dir, `${ns}.json`);
      const newContent = JSON.stringify(content, null, 2);

      try {
        // تجنب الكتابة إذا لم يتغير المحتوى لتسريع البناء
        if (existsSync(filePath)) {
          const existingContent = await fs.readFile(filePath, 'utf-8');
          if (existingContent === newContent) return;
        }

        await fs.writeFile(filePath, newContent, 'utf-8');
        console.log(`✅ [i18n] تم تحديث: ${lng}/${ns}.json`);
      } catch (err) {
        console.error(`❌ [i18n] خطأ في ملف ${ns}:`, err);
      }
    }));
  }));
}

convert().then(() => console.log('✨ [i18n] اكتملت عملية التحويل بنجاح.'));