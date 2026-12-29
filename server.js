const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');

const LEGACY_REDIRECTS = {
  '/fwala': '/grills-seafood/',
  '/fwala/': '/grills-seafood/',
  '/fwala-2': '/family-catering/',
  '/fwala-2/': '/family-catering/',
  '/business-lunch': '/vip-lounge/',
  '/business-lunch/': '/vip-lounge/',
  '/kids-menu': '/book-menu/',
  '/kids-menu/': '/book-menu/',
  '/business-lunch-1': '/chef-selection/',
  '/business-lunch-1/': '/chef-selection/',
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function saveSubmission(kind, payload) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const file = path.join(DATA_DIR, 'submissions.json');
    let existing = [];
    if (fs.existsSync(file)) {
      existing = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    const entry = {
      id: `RD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      kind,
      timestamp: new Date().toISOString(),
      payload,
    };
    existing.push(entry);
    fs.writeFileSync(file, JSON.stringify(existing, null, 2), 'utf8');
    return entry;
  } catch {
    return {
      id: `RD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      kind,
      timestamp: new Date().toISOString(),
    };
  }
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        const params = new URLSearchParams(raw);
        resolve(Object.fromEntries(params.entries()));
      }
    });
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function resolveFilePath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const safePath = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(PUBLIC_DIR, safePath);
  if (!candidate.startsWith(PUBLIC_DIR)) return null;

  if (fs.existsSync(candidate)) {
    const stat = fs.statSync(candidate);
    if (stat.isDirectory()) {
      const idx = path.join(candidate, 'index.html');
      if (fs.existsSync(idx)) return idx;
    } else if (stat.isFile()) {
      return candidate;
    }
  }

  const asDir = path.join(candidate, 'index.html');
  if (fs.existsSync(asDir)) return asDir;

  return null;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'POST' && pathname.startsWith('/api/')) {
    const body = await readJsonBody(req);
    if (pathname === '/api/newsletter') {
      const email = (body.email || body.ne || '').trim();
      if (!email || !email.includes('@')) {
        return sendJson(res, 400, { ok: false, message: 'Please enter a valid email address.' });
      }
      const entry = saveSubmission('newsletter', { email });
      return sendJson(res, 200, {
        ok: true,
        id: entry.id,
        message: 'Thank you for subscribing to Royal Dream Restaurant updates.',
      });
    }

    if (pathname === '/api/reservations') {
      const entry = saveSubmission('reservation', body);
      return sendJson(res, 200, {
        ok: true,
        confirmationCode: entry.id,
        message: `Your table at Royal Dream Restaurant is confirmed (${entry.id}). We look forward to welcoming you at Bukit Bintang, Kuala Lumpur.`,
      });
    }

    if (pathname === '/api/orders') {
      const entry = saveSubmission('order', body);
      return sendJson(res, 200, {
        ok: true,
        orderId: entry.id,
        message: `Your Royal Dream self-pickup order (${entry.id}) has been received. Ready in 25-35 minutes at Level 2 & 3, 82-A, Jalan Bukit Bintang.`,
      });
    }

    if (pathname === '/api/submit') {
      const entry = saveSubmission(body.formType || 'enquiry', body);
      return sendJson(res, 200, {
        ok: true,
        reference: entry.id,
        message: `Thank you for contacting Royal Dream Restaurant (Ref: ${entry.id}). Our Bukit Bintang team will respond shortly.`,
      });
    }

    return sendJson(res, 404, { ok: false, message: 'Unknown API endpoint.' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    return res.end('Method Not Allowed');
  }

  const normalizedPath = pathname.toLowerCase().replace(/\/+/g, '/').replace(/\/index\.html$/, '') || '/';
  const redirectTarget = LEGACY_REDIRECTS[normalizedPath];
  if (redirectTarget) {
    res.writeHead(301, { Location: redirectTarget + (reqUrl.search || '') });
    return res.end();
  }

  const filePath = resolveFilePath(pathname);
  if (!filePath) {
    const html404 = `<!DOCTYPE html>
<html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page Not Found - Royal Dream Restaurant</title>
<style>
body{margin:0;font-family:'Avenir',Arial,sans-serif;background:#eee8df;color:#1a1c1e;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;}
.card{background:#fff;padding:56px 48px;border-radius:30px;max-width:520px;box-shadow:0 20px 50px rgba(0,0,0,0.08);}
h1{font-size:56px;margin:0 0 12px;color:#4b502d;}
p{font-size:17px;line-height:1.6;color:#5c5c5c;margin:0 0 28px;}
a{display:inline-block;background:#9d7f36;color:#fff;text-decoration:none;padding:14px 36px;border-radius:50px;font-size:15px;letter-spacing:0.4px;}
a:hover{background:#4b502d;}
</style></head><body><div class="card"><h1>404</h1><p>The page you requested could not be found. Welcome back to Royal Dream Restaurant.</p><a href="/">Return Home</a></div></body></html>`;
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html404);
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheHeader = (ext === '.html' || ext === '.css' || ext === '.js') ? 'no-cache' : 'public, max-age=86400';

  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': cacheHeader,
  });

  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Royal Dream Restaurant local server running at http://${HOST}:${PORT}/`);
});
