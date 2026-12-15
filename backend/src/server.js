// Starts the MinuteMeet backend.  Run:  npm start   (from the backend folder)
const path = require('path');
const fs = require('fs');

// Load .env if present (no extra package needed)
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const { FiberClient } = require('./fiber');
const { SessionManager } = require('./sessions');
const { JsonStore } = require('./store');
const { createApp } = require('./app');
const tutors = require('./tutors');

const PORT = Number(process.env.PORT || 8787);
const student = new FiberClient(process.env.STUDENT_RPC || 'http://127.0.0.1:8227', { name: 'student' });
const tutor = new FiberClient(process.env.TUTOR_RPC || 'http://127.0.0.1:8237', { name: 'tutor' });
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://nsatoshie-afk.github.io,http://127.0.0.1:8787,http://localhost:8787')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const manager = new SessionManager({
  student,
  tutor,
  tutors,
  store: new JsonStore(path.join(__dirname, '..', 'data', 'sessions.json')),
  minuteMs: Number(process.env.MINUTE_MS || 60000),
  graceMs: Number(process.env.GRACE_MS || 15000),
});

// The backend also serves the front end, so http://127.0.0.1:8787 is the whole app on your PC.
const staticDir = path.join(__dirname, '..', '..', 'frontend');
const app = createApp({ manager, student, tutor, tutors, allowedOrigins, staticDir: fs.existsSync(staticDir) ? staticDir : null });
app.listen(PORT, '127.0.0.1', () => {
  console.log(`MinuteMeet backend on http://127.0.0.1:${PORT}`);
  console.log(`Student node RPC: ${student.url}   Tutor node RPC: ${tutor.url}`);
  console.log(`Browsers allowed from: ${allowedOrigins.join(', ')}`);
});
