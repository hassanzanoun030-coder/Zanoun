const fs = require('fs');
const path = require('path');
const glob = require('glob');
const ts = require('typescript');

function extractObjectKeysFromNode(node, prefix = '') {
  const keys = [];
  if (!node || !node.properties) return keys;
  node.properties.forEach(prop => {
    if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop) || ts.isMethodDeclaration(prop)) {
      const name = prop.name && ts.isIdentifier(prop.name) ? prop.name.text : prop.name && ts.isStringLiteral(prop.name) ? prop.name.text : null;
      if (!name) return;
      const newPrefix = prefix ? `${prefix}.${name}` : name;
      if (prop.initializer && ts.isObjectLiteralExpression(prop.initializer)) {
        keys.push(...extractObjectKeysFromNode(prop.initializer, newPrefix));
      } else {
        keys.push(newPrefix);
      }
    }
  });
  return keys;
}

function collectTranslationKeys(dir) {
  const files = glob.sync(path.join(dir, '*.ts'));
  const keys = new Set();
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    sourceFile.forEachChild(node => {
      if (ts.isExportAssignment(node) && node.expression && ts.isObjectLiteralExpression(node.expression)) {
        extractObjectKeysFromNode(node.expression).forEach(k => keys.add(k));
      } else if (ts.isVariableStatement(node)) {
        node.declarationList.declarations.forEach(decl => {
          if (decl.initializer && ts.isObjectLiteralExpression(decl.initializer)) {
            extractObjectKeysFromNode(decl.initializer).forEach(k => keys.add(k));
          }
        });
      }
    });
  }
  return keys;
}

function collectKeysFromFiles(pattern) {
  const files = glob.sync(pattern, { nodir: true, ignore: ['**/node_modules/**', '**/dist/**'] });
  const keys = new Set();
  const regex = /t\(\s*['\"]([^'\"]+)['\"]/g;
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
