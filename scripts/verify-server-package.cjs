const fs = require('fs');
const path = require('path');

const root = process.cwd();
const checks = [
  { path: path.join(root, 'server.js'), description: 'server.js' },
  { path: path.join(root, 'server.mjs'), description: 'server.mjs' },
  { path: path.join(root, 'embedded_node', process.platform === 'win32' ? 'node.exe' : 'node'), description: 'embedded_node/node executable' }
];

let failed = false;
for (const check of checks) {
  const exists = fs.existsSync(check.path);
  console.log(`${check.description}: ${exists ? 'FOUND' : 'MISSING'} (${check.path})`);
  if (!exists) failed = true;
}

if (failed) {
  console.error('\nOne or more required package resources are missing.');
  process.exit(1);
}

console.log('\nAll required server package resources are present.');
