#!/usr/bin/env node

/**
 * سكريبت البناء المتقدم
 * ينشئ نسخ منفصلة من السيرفر والعميل
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const appType = process.argv[2] || 'all'; // 'server', 'client', or 'all'
const isDiag = process.env.DIAGNOSTIC === '1';

console.log('🚀 Zanoun Build System');
console.log('='.repeat(50));

function runCommand(cmd, description) {
  console.log(`\n📦 ${description}...`);
  try {
    execSync(cmd, { stdio: 'inherit', shell: true });
    console.log(`✅ ${description} completed`);
    return true;
  } catch (error) {
    console.error(`❌ ${description} failed:`, error.message);
    return false;
  }
}

function buildApp(type) {
  console.log(`\n${'='.repeat(50)}`);
  console.log(`🔨 Building ${type === 'server' ? 'Server' : 'Client'} Application`);
  console.log(`${'='.repeat(50)}`);

  // 1. تنظيف المجلد
  if (!runCommand('npm run clean:dist', 'Cleaning dist folder')) {
    return false;
  }

  // 2. تحويل الترجمات
  if (!runCommand('npm run i18n:convert', 'Converting translations')) {
    return false;
  }

  // 3. بناء السيرفر
  if (!runCommand('npm run build:server', 'Building server')) {
    return false;
  }

  // 4. بناء الواجهة الأمامية
  if (!runCommand('npm run build', 'Building frontend')) {
    return false;
  }

  // 5. بناء الملفات المشتركة
  if (!runCommand('npm run build:shared', 'Building shared modules')) {
    return false;
  }

  // 6. حزم التطبيق
  const configFile = type === 'server' 
    ? 'electron-builder-server.json'
    : 'electron-builder-client.json';
  
  const mainEntry = type === 'server'
    ? 'main-server.cjs'
    : 'main-client.cjs';

  // انسخ إعدادات electron-builder
  const configContent = JSON.parse(fs.readFileSync(configFile, 'utf-8'));
  const originalConfig = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
  
  // أضف الإعدادات إلى package.json مؤقتاً
  originalConfig.build = {
    ...originalConfig.build,
    ...configContent
  };
  originalConfig.main = mainEntry;

  // اكتب package.json المؤقت
  const tempPackagePath = path.join('package.json');
  fs.writeFileSync(tempPackagePath, JSON.stringify(originalConfig, null, 2));

  console.log(`\n📦 Packaging ${type === 'server' ? 'Server' : 'Client'} with electron-builder...`);

  const cmd = isDiag 
    ? `set DIAGNOSTIC=1&&npx electron-builder --config=${configFile}`
    : `npx electron-builder --config=${configFile}`;

  if (!runCommand(cmd, `Packaging ${type} application`)) {
    // استعد package.json الأصلي
    fs.writeFileSync(tempPackagePath, JSON.stringify(originalConfig, null, 2));
    return false;
  }

  // استعد package.json الأصلي
  fs.writeFileSync(tempPackagePath, JSON.stringify(originalConfig, null, 2));

  return true;
}

async function main() {
  try {
    if (appType === 'server' || appType === 'all') {
      if (!buildApp('server')) {
        process.exit(1);
      }
    }

    if (appType === 'client' || appType === 'all') {
      if (!buildApp('client')) {
        process.exit(1);
      }
    }

    console.log(`\n${'='.repeat(50)}`);
    console.log('✨ Build completed successfully!');
    console.log(`${'='.repeat(50)}`);
    console.log('\n📂 Output:');
    console.log('  Server: release-server/Zanoun-Server-Setup-*.exe');
    console.log('  Client: release-client/Zanoun-Setup-*.exe');
    console.log('           release-client/Zanoun-*.exe (portable)');
    console.log('\n📝 Next steps:');
    console.log('  1. Install Server Setup on the main server machine');
    console.log('  2. Install Client on client machines');
    console.log('  3. Both will auto-discover and connect\n');

  } catch (error) {
    console.error('❌ Build error:', error);
    process.exit(1);
  }
}

main();
