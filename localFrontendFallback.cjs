const fs = require('fs');
const http = require('http');
const path = require('path');

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function createLocalFrontendFallbackServer(frontendRoot, onFileError = console.error) {
  const resolvedRoot = path.resolve(frontendRoot);
  const indexPath = path.join(resolvedRoot, 'index.html');

  return http.createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }

    let requestUrl;
    let requestPath;
    try {
      requestUrl = new URL(request.url || '/', 'http://localhost');
      requestPath = decodeURIComponent(requestUrl.pathname);
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }

    if (requestUrl.pathname === '/api/health') {
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(JSON.stringify({ status: 'healthy', mode: 'local' }));
      return;
    }

    if (requestUrl.pathname.startsWith('/api/')) {
      response.writeHead(503, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(JSON.stringify({ error: 'Backend services are unavailable in local fallback mode' }));
      return;
    }

    let filePath = path.resolve(resolvedRoot, `.${requestPath}`);
    if (filePath !== resolvedRoot && !filePath.startsWith(`${resolvedRoot}${path.sep}`)) {
      response.writeHead(403);
      response.end();
      return;
    }

    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      if (path.extname(requestPath)) {
        response.writeHead(404);
        response.end();
        return;
      }
      filePath = indexPath;
    }

    try {
      let content = fs.readFileSync(filePath);
      if (filePath === indexPath && requestUrl.searchParams.has('localFallback')) {
        const localModeScript = `<script>try{localStorage.setItem('zanoun_shared_mode','false');localStorage.setItem('zanoun_local_server_data','true')}catch(error){console.error('Could not enable local data mode:',error)}</script>`;
        content = Buffer.from(content.toString('utf8').replace('</head>', `${localModeScript}</head>`));
      }

      const extension = path.extname(filePath).toLowerCase();
      response.writeHead(200, {
        'Content-Type': CONTENT_TYPES[extension] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': filePath === indexPath ? 'no-store' : 'public, max-age=31536000, immutable',
      });
      response.end(request.method === 'HEAD' ? undefined : content);
    } catch (error) {
      onFileError(error, filePath);
      response.writeHead(500);
      response.end();
    }
  });
}

module.exports = { createLocalFrontendFallbackServer };
