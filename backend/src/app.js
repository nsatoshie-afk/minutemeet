// HTTP API for the MinuteMeet front end. The front end calls this; this calls the two Fiber nodes.
// Built on Node's own http module, so the backend needs no npm packages at all.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { scriptToAddress } = require('./address');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 10 * 1024) {
        reject(new HttpError(413, 'Request body too large.'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Body must be JSON.'));
      }
    });
    req.on('error', reject);
  });
}

function createApp({ manager, student, tutor, tutors, allowedOrigins = [], staticDir = null }) {
  const hits = new Map();

  // [method, pattern, handler]. ":id" matches one path segment.
  // Starting a session answers 201 Created; every other route answers 200.
  const createSession = async ({ body }) => manager.start({ tutorId: body.tutorId, capMinutes: body.capMinutes });

  const routes = [
    ['GET', '/api/health', async () => manager.health()],
    // Node addresses, so you know where to send faucet CKB. Only lock scripts, never keys.
    ['GET', '/api/nodes', async () => {
      const out = {};
      for (const [name, client] of [['student', student], ['tutor', tutor]]) {
        try {
          const info = await client.nodeInfo();
          out[name] = {
            pubkey: info.pubkey,
            addresses: info.addresses,
            ckbAddress: scriptToAddress(info.default_funding_lock_script, 'testnet'),
          };
        } catch (e) {
          out[name] = { error: e.message };
        }
      }
      return out;
    }],
    ['GET', '/api/tutors', async () => ({ sample: true, tutors })],
    ['GET', '/api/sessions', async () => manager.list()],
    ['POST', '/api/sessions', createSession],
    ['GET', '/api/sessions/:id', async ({ id }) => {
      const s = manager.get(id);
      if (!s) throw new HttpError(404, 'Session not found.');
      return s;
    }],
    ['POST', '/api/sessions/:id/stop-paying', async ({ id }) => manager.stopPaying(id)],
    ['POST', '/api/sessions/:id/resume-autopay', async ({ id }) => manager.resumeAutopay(id)],
    ['POST', '/api/sessions/:id/resume', async ({ id, body }) => manager.resume(id, body)],
    ['POST', '/api/sessions/:id/end', async ({ id }) => manager.end(id)],
    ['GET', '/api/tutor/dashboard', async () => manager.tutorDashboard()],
  ];

  function match(method, pathname) {
    for (const [m, pattern, handler] of routes) {
      if (m !== method) continue;
      const a = pattern.split('/');
      const b = pathname.split('/');
      if (a.length !== b.length) continue;
      let id = null;
      let ok = true;
      for (let i = 0; i < a.length; i++) {
        if (a[i] === ':id') id = decodeURIComponent(b[i]);
        else if (a[i] !== b[i]) ok = false;
      }
      if (ok) return { handler, id };
    }
    return null;
  }

  function send(res, status, data, headers = {}) {
    const body = JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...headers });
    res.end(body);
  }

  function serveStatic(req, res, pathname) {
    if (!staticDir) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('MinuteMeet backend is running. Try /api/health');
    }
    const root = path.resolve(staticDir);
    let rel;
    try {
      rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
    } catch {
      return send(res, 400, { error: 'Bad path.' });
    }
    const file = path.resolve(root, '.' + rel);
    if (file !== root && !file.startsWith(root + path.sep)) return send(res, 404, { error: 'Not found.' });
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, { error: 'Not found.' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const origin = req.headers.origin;

    // CORS: same-machine tools (curl) send no Origin. Browsers must be on the allow list.
    const cors = {};
    if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
      cors['Access-Control-Allow-Origin'] = origin;
      cors['Vary'] = 'Origin';
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...cors,
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
      });
      return res.end();
    }

    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 404, { error: 'Not found.' });
      return serveStatic(req, res, url.pathname);
    }

    // Very small rate limit so a public tunnel can't be hammered.
    if (req.method !== 'GET') {
      const key = req.headers['cf-connecting-ip'] || req.socket.remoteAddress;
      const now = Date.now();
      const recent = (hits.get(key) || []).filter((t) => now - t < 60000);
      recent.push(now);
      hits.set(key, recent);
      if (recent.length > 30) return send(res, 429, { error: 'Too many requests, slow down a little.' }, cors);
    }

    const found = match(req.method, url.pathname);
    if (!found) return send(res, 404, { error: 'Not found.' }, cors);
    try {
      const body = req.method === 'POST' ? await readJson(req) : {};
      const out = await found.handler({ id: found.id, body: body || {} });
      send(res, found.handler === createSession ? 201 : 200, out, cors);
    } catch (e) {
      send(res, e.status || 500, { error: e.message }, cors);
    }
  });
}

module.exports = { createApp };
