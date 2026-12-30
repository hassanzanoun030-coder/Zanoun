const fs = require('fs');
const path = require('path');

const patterns = ['FactoryCore', 'factorycore', 'Factory Core', 'factory core'];
const roots = process.argv.slice(2);

if (!roots.length) {
  console.error('Usage: node scripts/inspect-asar-factorycore.cjs <asar-file> [<asar-file> ...]');
  process.exit(1);
}

for (const input of roots) {
  const filePath = path.resolve(input);
  if (!fs.existsSync(filePath)) {
    console.error('MISSING:', filePath);
    continue;
  }
  console.log('===', filePath, '===');
  const buf = fs.readFileSync(filePath);
  let found = false;
  for (const pattern of patterns) {
    const patBuf = Buffer.from(pattern, 'utf8');
    let idx = buf.indexOf(patBuf);
    while (idx !== -1) {
      found = true;
      const start = Math.max(0, idx - 40);
      const end = Math.min(buf.length, idx + patBuf.length + 40);
      const context = buf.slice(start, end).toString('utf8').replace(/[\x00-\x1f\x7f-\x9f]/g, '.');
      console.log(`pattern=${pattern} offset=${idx} context=${JSON.stringify(context)}`);
      idx = buf.indexOf(patBuf, idx + 1);
    }
  }
  if (!found) {
    console.log('NONE');
  }
}
