const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const releaseRoot = path.join(root, 'release2');
const textExtensions = new Set([
  '.bat', '.cmd', '.ps1', '.sh', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.json', '.yml', '.yaml', '.txt', '.md', '.html', '.htm', '.css', '.scss', '.less', '.ini', '.cfg', '.conf', '.xml', '.json', '.lock'
]);

const replacements = [
  { from: 'FactoryCore', to: 'Zanoun' },
  { from: 'factorycore', to: 'zanoun' },
  { from: 'FACTORYCORE', to: 'ZANOUN' },
  { from: 'Factory Core', to: 'Zanoun' },
  { from: 'factory core', to: 'zanoun' },
  { from: 'FACTORY CORE', to: 'ZANOUN' }
];

const installerRenames = [
  { from: /^FactoryCore Setup (\d+\.\d+\.\d+)\.exe$/i, to: (version) => `Zanoun Setup ${version}.exe` },
  { from: /^FactoryCore Setup (\d+\.\d+\.\d+)\.exe\.blockmap$/i, to: (version) => `Zanoun Setup ${version}.exe.blockmap` },
  { from: /^FactoryCore-portable-(\d+\.\d+\.\d+)\.exe$/i, to: (version) => `Zanoun-portable-${version}.exe` }
];

function replaceText(content) {
  let updated = content;
  for (const { from, to } of replacements) {
    updated = updated.split(from).join(to);
  }
  return updated;
}

function walkDirectory(dir, callback) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDirectory(fullPath, callback);
    } else {
      callback(fullPath, entry.name);
    }
  }
}

function isTextFile(filePath) {
  return textExtensions.has(path.extname(filePath).toLowerCase());
}

const replacedFiles = [];
const renamedFiles = [];
const skippedFiles = [];

walkDirectory(releaseRoot, (fullPath, name) => {
  if (!isTextFile(fullPath)) return;

  let content;
  try {
    content = fs.readFileSync(fullPath, 'utf8');
  } catch (err) {
    skippedFiles.push({ file: fullPath, reason: `read-error: ${err.message}` });
    return;
  }

  const updated = replaceText(content);
  if (updated !== content) {
    fs.writeFileSync(fullPath, updated, 'utf8');
    replacedFiles.push(fullPath);
  }
});

const invalidRenamePatterns = [
  /^Zanoun Setup undefined\.exe$/i,
  /^Zanoun Setup undefined\.exe\.blockmap$/i,
  /^Zanoun-portable-undefined\.exe$/i
];

for (const dirToCheck of [releaseRoot, root]) {
  if (!fs.existsSync(dirToCheck) || !fs.statSync(dirToCheck).isDirectory()) continue;
  for (const entry of fs.readdirSync(dirToCheck)) {
    const fullPath = path.join(dirToCheck, entry);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) continue;

    if (invalidRenamePatterns.some(pattern => pattern.test(entry))) {
      const hasProperEquivalent = fs.readdirSync(dirToCheck).some(file => {
        if (entry.toLowerCase().includes('undefined.exe.blockmap')) {
          return /^Zanoun Setup \d+\.\d+\.\d+\.exe\.blockmap$/i.test(file);
        }
        if (entry.toLowerCase().includes('undefined.exe')) {
          return /^Zanoun Setup \d+\.\d+\.\d+\.exe$/i.test(file);
        }
        if (entry.toLowerCase().includes('undefined.exe')) {
          return /^Zanoun-portable-\d+\.\d+\.\d+\.exe$/i.test(file);
        }
        return false;
      });
      if (hasProperEquivalent) {
        fs.unlinkSync(fullPath);
        skippedFiles.push({ file: fullPath, reason: 'removed malformed undefined artifact because a proper versioned file exists' });
        continue;
      }
    }

    for (const rule of installerRenames) {
      const match = path.basename(entry).match(rule.from);
      if (match) {
        const targetName = rule.to(match[1]);
        const targetPath = path.join(dirToCheck, targetName);
        if (fs.existsSync(targetPath)) {
          skippedFiles.push({ file: fullPath, reason: `target already exists: ${targetPath}` });
        } else {
          fs.renameSync(fullPath, targetPath);
          renamedFiles.push({ from: fullPath, to: targetPath });
        }
      }
    }
  }
}

console.log('release2 FactoryCore cleanup complete.');
console.log('Replaced text in files:', replacedFiles.length);
for (const file of replacedFiles) {
  console.log('  -', path.relative(root, file));
}
console.log('Renamed installer files:', renamedFiles.length);
for (const item of renamedFiles) {
  console.log('  -', `${path.relative(root, item.from)} -> ${path.relative(root, item.to)}`);
}
if (skippedFiles.length) {
  console.log('Skipped files:');
  for (const item of skippedFiles) {
    console.log('  -', `${path.relative(root, item.file)} (${item.reason})`);
  }
}
