#!/usr/bin/env node
// Prints one real MinuteMeet session as JSON, so the hosted page can replay it when the live backend is off.
//
//   node scripts/export-replay.js            picks the latest session with at least 2 paid minutes
//   node scripts/export-replay.js <id>       picks that session
//
// It reads data/sessions.json (the backend does not need to be running).
// If the two Fiber nodes are running, it also adds their public keys and the channel's funding transaction,
// so anyone can look the channel up on the CKB testnet explorer.
// It prints only public facts: no invoices, no keys, no passwords, no file paths.

const path = require('path');
const fs = require('fs');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const { FiberClient, fromHex, shannonsToCkb, channelStateName } = require('../src/fiber');

const dataFile = path.join(__dirname, '..', 'data', 'sessions.json');
const minuteMs = Number(process.env.MINUTE_MS || 60000);
const graceMs = Number(process.env.GRACE_MS || 15000);

function pickSession(all, id) {
  if (id) return all.find((s) => s.id === id);
  const good = all.filter((s) => s.startedAt && s.payments.filter((p) => p.status === 'paid').length >= 2);
  good.sort((a, b) => b.startedAt - a.startedAt);
  return good[0];
}

// channel_outpoint comes back as hex of tx hash (32 bytes) + index (4 bytes), or as { tx_hash, index }.
function fundingTx(outpoint) {
  if (!outpoint) return null;
  if (typeof outpoint === 'object' && outpoint.tx_hash) return outpoint.tx_hash;
  if (typeof outpoint === 'string' && /^0x[0-9a-fA-F]{64}/.test(outpoint)) return outpoint.slice(0, 66);
  return null;
}

async function nodeFacts() {
  const student = new FiberClient(process.env.STUDENT_RPC || 'http://127.0.0.1:8227', { name: 'student', timeoutMs: 5000 });
  const tutor = new FiberClient(process.env.TUTOR_RPC || 'http://127.0.0.1:8237', { name: 'tutor', timeoutMs: 5000 });
  try {
    const [si, ti] = await Promise.all([student.nodeInfo(), tutor.nodeInfo()]);
    const { channels } = await student.listChannels(ti.pubkey);
    const ch = channels && channels[0];
    return {
      fiberVersion: si.version,
      studentNodePubkey: si.pubkey,
      tutorNodePubkey: ti.pubkey,
      channel: ch
        ? {
            state: channelStateName(ch),
            fundingTx: fundingTx(ch.channel_outpoint),
            studentBalanceCkb: shannonsToCkb(fromHex(ch.local_balance)),
            tutorBalanceCkb: shannonsToCkb(fromHex(ch.remote_balance)),
            readAt: Date.now(),
          }
        : null,
    };
  } catch (e) {
    console.error(`(Nodes not reachable, so node details are left out: ${e.message})`);
    return null;
  }
}

async function main() {
  let all;
  try {
    all = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  } catch (e) {
    console.error(`Could not read ${path.relative(process.cwd(), dataFile)}: ${e.message}`);
    process.exit(1);
  }
  const s = pickSession(all, process.argv[2]);
  if (!s) {
    console.error('No session with at least 2 paid minutes found. Run a call first, or pass a session id.');
    process.exit(1);
  }

  const out = {
    kind: 'minutemeet-replay',
    network: 'Fiber on CKB testnet',
    recordedAt: s.startedAt,
    minuteMs,
    graceMs,
    session: {
      id: s.id,
      tutor: s.tutor,
      ratePerMinuteCkb: shannonsToCkb(s.rateShannons),
      capMinutes: s.capMinutes,
      minutesPaid: s.minutesPaid,
      totalPaidCkb: shannonsToCkb(s.totalPaidShannons),
      status: s.status,
      pauseReason: s.pauseReason || null,
      endReason: s.endReason || null,
      createdAt: s.createdAt,
      startedAt: s.startedAt,
      endedAt: s.endedAt || null,
      payments: s.payments.map((p) => ({
        minute: p.minute,
        status: p.status,
        amountCkb: p.amountCkb,
        feeCkb: p.feeCkb || null,
        paymentHash: p.paymentHash || null,
        tutorInvoiceStatus: p.tutorInvoiceStatus || null,
        startedAt: p.startedAt,
        settledAt: p.settledAt || null,
        latencyMs: p.latencyMs || null,
      })),
    },
    nodes: await nodeFacts(),
  };
  console.log('----- copy from the next line -----');
  console.log(JSON.stringify(out, null, 1));
  console.log('----- copy up to the line above -----');
}

main();
