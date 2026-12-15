// Tests the per-minute payment loop and the HTTP API against the MOCK nodes in dev/mock-fnn.js.
// These prove the app logic. They do not prove anything about real Fiber nodes.
const test = require('node:test');
const assert = require('node:assert');
const { createMockPair } = require('../dev/mock-fnn');
const { FiberClient, ckbToShannons, shannonsToCkb } = require('../src/fiber');
const { SessionManager } = require('../src/sessions');
const { MemoryStore } = require('../src/store');
const { createApp } = require('../src/app');
const { scriptToAddress } = require('../src/address');
const tutors = require('../src/tutors');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`)));

async function setup(opts = {}) {
  const pair = createMockPair(opts.mock || {});
  const sUrl = await listen(pair.student);
  const tUrl = await listen(pair.tutor);
  const student = new FiberClient(sUrl, { name: 'student' });
  const tutor = new FiberClient(tUrl, { name: 'tutor' });
  const manager = new SessionManager({
    student,
    tutor,
    tutors,
    store: new MemoryStore(),
    minuteMs: opts.minuteMs || 300,
    graceMs: opts.graceMs || 200,
    paymentTimeoutMs: 2000,
    pollMs: 20,
    log: { error() {} },
  });
  const close = () => {
    manager.shutdown();
    pair.student.close();
    pair.tutor.close();
  };
  return { pair, student, tutor, manager, close };
}

test('CKB amount helpers', () => {
  assert.strictEqual(ckbToShannons('2.5'), 250000000n);
  assert.strictEqual(shannonsToCkb('0x2540be400'), '100');
  assert.strictEqual(shannonsToCkb(150000000n), '1.5');
});

test('address encoder matches the RFC 0021 mainnet example', () => {
  const a = scriptToAddress(
    { code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8', hash_type: 'type', args: '0xb39bbc0b3673c7d36450bc14cfcdad2d559c6c64' },
    'mainnet'
  );
  assert.strictEqual(a, 'ckb1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdnnw7qkdnnclfkg59uzn8umtfd2kwxceqxwquc4');
});

test('minute 1 is paid at start, then one payment per minute until the cap, then grace, then pause', async () => {
  const { manager, pair, close } = await setup();
  try {
    const s = await manager.start({ tutorId: 'ada', capMinutes: 3 });
    assert.strictEqual(s.status, 'live');
    assert.strictEqual(s.minutesPaid, 1);
    assert.strictEqual(s.payments[0].status, 'paid');
    assert.strictEqual(s.payments[0].tutorInvoiceStatus, 'Paid');
    assert.ok(s.payments[0].paymentHash.startsWith('0x'));

    await sleep(700); // two more "minutes"
    let now = manager.get(s.id);
    assert.strictEqual(now.minutesPaid, 3);
    assert.strictEqual(now.totalPaidCkb, '6');
    assert.strictEqual(pair.shared.tutorBalance, 600000000n);

    await sleep(350); // minute 3 runs out -> cap reached -> grace
    now = manager.get(s.id);
    assert.strictEqual(now.status, 'grace');
    assert.strictEqual(now.pauseReason, 'cap_reached');

    await sleep(250); // grace over
    assert.strictEqual(manager.get(s.id).status, 'paused');

    const resumed = await manager.resume(s.id, { capMinutes: 5 });
    assert.strictEqual(resumed.status, 'live');
    assert.strictEqual(resumed.minutesPaid, 4);

    const ended = manager.end(s.id);
    assert.strictEqual(ended.status, 'ended');
    assert.strictEqual(ended.minutesPaid, 4);
  } finally {
    close();
  }
});

test('a failed payment pauses the call after the grace period', async () => {
  const { manager, close } = await setup({ mock: { failAfter: 1 } });
  try {
    const s = await manager.start({ tutorId: 'tunde', capMinutes: 10 });
    assert.strictEqual(s.minutesPaid, 1);
    await sleep(400);
    const now = manager.get(s.id);
    assert.strictEqual(now.status, 'grace');
    assert.strictEqual(now.pauseReason, 'payment_failed');
    assert.strictEqual(now.payments.at(-1).status, 'failed');
    await sleep(250);
    assert.strictEqual(manager.get(s.id).status, 'paused');
  } finally {
    close();
  }
});

test('stop paying lets the paid minute finish, then grace and pause', async () => {
  const { manager, close } = await setup();
  try {
    const s = await manager.start({ tutorId: 'ada', capMinutes: 10 });
    manager.stopPaying(s.id);
    await sleep(150);
    assert.strictEqual(manager.get(s.id).status, 'live'); // still inside the paid minute
    await sleep(250);
    const now = manager.get(s.id);
    assert.strictEqual(now.status, 'grace');
    assert.strictEqual(now.pauseReason, 'student_stopped');
    assert.strictEqual(now.minutesPaid, 1);
  } finally {
    close();
  }
});

test('only one session at a time, and bad input is refused', async () => {
  const { manager, close } = await setup();
  try {
    await assert.rejects(manager.start({ tutorId: 'nobody', capMinutes: 3 }), /No tutor/);
    await assert.rejects(manager.start({ tutorId: 'ada', capMinutes: 0 }), /between 1 and 60/);
    const s = await manager.start({ tutorId: 'ada', capMinutes: 3 });
    await assert.rejects(manager.start({ tutorId: 'ada', capMinutes: 3 }), /already running/);
    manager.end(s.id);
  } finally {
    close();
  }
});

test('HTTP API: health, tutors, session lifecycle, tutor dashboard, CORS', async () => {
  const { manager, student, tutor, close } = await setup();
  const app = createApp({ manager, student, tutor, tutors, allowedOrigins: ['https://example.github.io'] });
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.ok(health.student.ok && health.tutor.ok);
    assert.strictEqual(health.channel.state, 'ChannelReady');
    assert.strictEqual(health.channel.studentBalanceCkb, '500');

    const nodes = await (await fetch(`${base}/api/nodes`)).json();
    assert.ok(nodes.student.ckbAddress.startsWith('ckt1'));

    const list = await (await fetch(`${base}/api/tutors`)).json();
    assert.strictEqual(list.sample, true);

    const r = await fetch(`${base}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://example.github.io' },
      body: JSON.stringify({ tutorId: 'ada', capMinutes: 2 }),
    });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.headers.get('access-control-allow-origin'), 'https://example.github.io');
    const s = await r.json();

    const bad = await fetch(`${base}/api/tutors`, { headers: { origin: 'https://evil.example' } });
    assert.strictEqual(bad.headers.get('access-control-allow-origin'), null);

    const dash = await (await fetch(`${base}/api/tutor/dashboard`)).json();
    assert.strictEqual(dash.minutesSold, 1);
    assert.strictEqual(dash.totalEarnedCkb, '2');
    assert.strictEqual(dash.channelBalanceCkb, '2');

    const ended = await (await fetch(`${base}/api/sessions/${s.id}/end`, { method: 'POST' })).json();
    assert.strictEqual(ended.status, 'ended');
  } finally {
    srv.close();
    close();
  }
});
