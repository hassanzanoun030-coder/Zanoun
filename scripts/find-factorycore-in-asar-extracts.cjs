const fs = require('fs');
const path = require('path');

const roots = [
  'scripts/temp-asar-release2',
  'scripts/temp-asar-release2-client',
  'scripts/temp-asar-release2-server'
].map(p => path.resolve(__dirname, '..', p));
const patterns = [
  'FactoryCore',
  'factorycore',
  'FACTORYCORE',
  'Factory Core',
  'factory core',
  'FACTORY CORE'
];
const textExt = new Set(['.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.json', '.html', '.htm', '.css', '.scss', '.less', '.bat', '.cmd', '.ps1', '.sh', '.txt', '.md', '.yml', '.yaml', '.xml', '.ini', '.cfg', '.conf', '.map']);

function matchesPattern(text) {
  return patterns.some(p => text.includes(p));
}

function walk(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
      continue;
    }
    if (matchesPattern(entry.name)) {
      results.push({ type: 'name', file: full });
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (textExt.has(ext) || ext === '') {
      try {
        const text = fs.readFileSync(full, 'utf8');
        if (matchesPattern(text)) {
          results.push({ type: 'content', file: full });
        }
      } catch (err) {
        // ignore binary or unreadable files
      }
    }
  }
  return results;
}

for (const root of roots) {
  if (!fs.existsSync(root)) {
    console.log(`MISSING: ${root}`);
    continue;
  }
  console.log(`=== ROOT: ${root} ===`);
  const matches = walk(root);
  if (!matches.length) {
    console.log('NONE');
    continue;
  }
  const seen = new Set();
  for (const m of matches) {
    const key = `${m.type}:${m.file}`;
    if (!seen.has(key)) {
      seen.add(key);
      console.log(`${m.type.toUpperCase()}: ${m.file}`);
    }
  }
}
