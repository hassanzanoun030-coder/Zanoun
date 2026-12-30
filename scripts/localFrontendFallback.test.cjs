const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createLocalFrontendFallbackServer } = require('../localFrontendFallback.cjs');

test('serves the local UI and selects local storage without exposing the API as available', async (t) => {
  const frontendRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'zanoun-local-fallback-'));
  fs.writeFileSync(path.join(frontendRoot, 'index.html'), '<html><head></head><body>app</body></html>');
  fs.mkdirSync(path.join(frontendRoot, 'assets'));
  fs.writeFileSync(path.join(frontendRoot, 'assets', 'app.js'), 'window.localApp = true;');

  const server = createLocalFrontendFallbackServer(frontendRoot);
  server.listen(0, 'localhost');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    fs.rmSync(frontendRoot, { recursive: true, force: true });
  });

  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://localhost:${address.port}`;

  const page = await fetch(`${origin}/?localFallback=1`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /zanoun_shared_mode','false'/);
  assert.match(page.headers.get('content-type'), /text\/html/);

  const asset = await fetch(`${origin}/assets/app.js`);
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), 'window.localApp = true;');

  const health = await fetch(`${origin}/api/health`);
  assert.deepEqual(await health.json(), { status: 'healthy', mode: 'local' });

  const unavailableApi = await fetch(`${origin}/api/database/shared`);
  assert.equal(unavailableApi.status, 503);

  const traversal = await fetch(`${origin}/..%2f..%2fsecret.txt`);
  assert.equal(traversal.status, 403);
});
