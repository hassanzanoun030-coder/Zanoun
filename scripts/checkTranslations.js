const fs = require('fs');
const path = require('path');
const glob = require('glob');

function collectKeysFromFiles(pattern) {
  return glob.sync(pattern, { nodir: true, ignore: ['**/node_modules/**', '**/dist/**'] }).reduce((set, file) => {
    const txt = fs.readFileSync(file, 'utf8');
    const regex = /t\(\s*['\"]([^'\"]+)['\"]/g;
    let m;
    while ((m = regex.exec(txt))) set.add(m[1]);
    return set;
  }, new Set());
}

function collectTranslationKeys(dir) {
  const files = glob.sync(path.join(dir, '*.ts'), { nodir: true });
  const keys = new Set();
  const regex = /([A-Za-z0-9_]+)\s*:\s*['\"]([^'\"]*)['\"]/g;
  for (const file of files) {
    const txt = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = regex.exec(txt))) keys.add(m[1]);
  }
  return keys;
}

const sourceKeys = collectKeysFromFiles('**/*.{ts,tsx}');
const enKeys = collectTranslationKeys(path.join('src', 'locales', 'en'));
const arKeys = collectTranslationKeys(path.join('src', 'locales', 'ar'));
const missingEn = [...sourceKeys].filter(k => !enKeys.has(k)).sort();
const missingAr = [...sourceKeys].filter(k => !arKeys.has(k)).sort();
console.log('sourceKeys', sourceKeys.size);
console.log('enKeys', enKeys.size, 'arKeys', arKeys.size);
console.log('missing en', missingEn.length);
missingEn.forEach(k => console.log(k));
console.log('missing ar', missingAr.length);
missingAr.forEach(k => console.log(k));
