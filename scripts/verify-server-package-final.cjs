const fs = require('fs');
const path = require('path');

const root = process.cwd();
const releaseDir = path.join(root, 'release-server', 'win-unpacked');
const resourcesDir = path.join(releaseDir, 'resources');
const checks = [
  { path: path.join(resourcesDir, 'server.mjs'), description: 'release-server/win-unpacked/resources/server.mjs' },
  { path: path.join(resourcesDir, 'server.js'), description: 'release-server/win-unpacked/resources/server.js' },
  { path: path.join(resourcesDir, 'embedded_node', process.platform === 'win32' ? 'node.exe' : 'node'), description: 'release-server/win-unpacked/resources/embedded_node/node executable' },
  { path: path.join(resourcesDir, 'app.asar'), description: 'release-server/win-unpacked/resources/app.asar' }
];

let failed = false;
for (const check of checks) {
  const exists = fs.existsSync(check.path);
  console.log(`${check.description}: ${exists ? 'FOUND' : 'MISSING'} (${check.path})`);
  if (!exists) failed = true;
}

if (failed) {
  console.error('\nOne or more final package resources are missing.');
  process.exit(1);
}

console.log('\nFinal package verification succeeded.');
