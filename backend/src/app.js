// HTTP API for the MinuteMeet front end. The front end calls this; this calls the two Fiber nodes.
const express = require('express');
const cors = require('cors');
const { scriptToAddress } = require('./address');

function createApp({ manager, student, tutor, tutors, allowedOrigins = [], staticDir = null }) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use(
    cors({
      origin(origin, cb) {
        // Same-machine tools (curl) send no Origin. Browsers must be on the allow list.
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
    })
  );

  // Very small rate limit so a public tunnel can't be hammered.
  const hits = new Map();
  app.use((req, res, next) => {
    if (req.method === 'GET') return next();
    const key = req.ip;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < 60000);
    recent.push(now);
    hits.set(key, recent);
    if (recent.length > 30) return res.status(429).json({ error: 'Too many requests, slow down a little.' });
    next();
  });

  const wrap = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((e) => res.status(e.status || 500).json({ error: e.message }));

  app.get('/api/health', wrap(async (req, res) => res.json(await manager.health())));

  // Node addresses, so you know where to send faucet CKB. Only lock scripts, never keys.
  app.get('/api/nodes', wrap(async (req, res) => {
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
    res.json(out);
  }));

  app.get('/api/tutors', (req, res) => res.json({ sample: true, tutors }));

  app.get('/api/sessions', (req, res) => res.json(manager.list()));

  app.post('/api/sessions', wrap(async (req, res) => {
    const { tutorId, capMinutes } = req.body || {};
    res.status(201).json(await manager.start({ tutorId, capMinutes }));
  }));

  app.get('/api/sessions/:id', (req, res) => {
    const s = manager.get(req.params.id);
    if (!s) return res.status(404).json({ error: 'Session not found.' });
    res.json(s);
  });

  app.post('/api/sessions/:id/stop-paying', wrap(async (req, res) => res.json(manager.stopPaying(req.params.id))));
  app.post('/api/sessions/:id/resume-autopay', wrap(async (req, res) => res.json(manager.resumeAutopay(req.params.id))));
  app.post('/api/sessions/:id/resume', wrap(async (req, res) => res.json(await manager.resume(req.params.id, req.body || {}))));
  app.post('/api/sessions/:id/end', wrap(async (req, res) => res.json(manager.end(req.params.id))));

  app.get('/api/tutor/dashboard', wrap(async (req, res) => res.json(await manager.tutorDashboard())));

  if (staticDir) app.use(express.static(staticDir));
  else app.get('/', (req, res) => res.type('text').send('MinuteMeet backend is running. Try /api/health'));
  return app;
}

module.exports = { createApp };
