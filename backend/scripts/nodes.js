#!/usr/bin/env node
// Helper commands for the two Fiber nodes. Run from the backend folder:
//
//   node scripts/nodes.js status        shows both nodes, their CKB addresses, on-chain balances, peers and channel
//   node scripts/nodes.js connect       connects the student node to the tutor node
//   node scripts/nodes.js open [ckb]    opens a channel student -> tutor (default 500 CKB)
//   node scripts/nodes.js pay [ckb]     one test payment: tutor makes an invoice, student pays it (default 1 CKB)
//
// It only talks to your own nodes on 127.0.0.1 and to the public CKB testnet RPC for balances.
// It never reads or prints private keys.

const path = require('path');
const fs = require('fs');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const { FiberClient, fromHex, ckbToShannons, shannonsToCkb, channelStateName } = require('../src/fiber');
const { scriptToAddress } = require('../src/address');

const student = new FiberClient(process.env.STUDENT_RPC || 'http://127.0.0.1:8227', { name: 'student' });
const tutor = new FiberClient(process.env.TUTOR_RPC || 'http://127.0.0.1:8237', { name: 'tutor' });
const TUTOR_P2P = process.env.TUTOR_P2P || '/ip4/127.0.0.1/tcp/8238';
const CKB_RPC = process.env.CKB_RPC || 'https://testnet.ckbapp.dev/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function onChainBalance(script) {
  try {
    const res = await fetch(CKB_RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'get_cells_capacity', params: [{ script, script_type: 'lock' }] }),
      signal: AbortSignal.timeout(15000),
    });
    const json = await res.json();
    if (json.error) return `unknown (${json.error.message})`;
    return `${shannonsToCkb(json.result ? json.result.capacity : 0)} CKB`;
  } catch (e) {
    return `unknown (${e.message})`;
  }
}

async function status() {
  for (const [name, node] of [['STUDENT', student], ['TUTOR', tutor]]) {
    console.log(`\n== ${name} node (${node.url}) ==`);
    let info;
    try {
      info = await node.nodeInfo();
    } catch (e) {
      console.log(`  OFFLINE: ${e.message}`);
      continue;
    }
    console.log(`  version:      ${info.version}`);
    console.log(`  pubkey:       ${info.pubkey}`);
    console.log(`  CKB address:  ${scriptToAddress(info.default_funding_lock_script, 'testnet')}`);
    console.log(`  on-chain:     ${await onChainBalance(info.default_funding_lock_script)}`);
    console.log(`  peers:        ${Number(fromHex(info.peers_count))}`);
    const { channels = [] } = await node.listChannels();
    if (!channels.length) console.log('  channels:     none');
    for (const c of channels) {
      console.log(`  channel:      ${channelStateName(c)}  local ${shannonsToCkb(c.local_balance)} CKB / remote ${shannonsToCkb(c.remote_balance)} CKB  ${c.failure_detail ? '(' + c.failure_detail + ')' : ''}`);
    }
  }
  console.log('');
}

async function connect() {
  const t = await tutor.nodeInfo();
  // Same call as Fiber's Basic Transfer guide: tutor pubkey + tutor P2P address.
  await student.call('connect_peer', { pubkey: t.pubkey, address: TUTOR_P2P, save: true });
  for (let i = 0; i < 10; i++) {
    await sleep(1000);
    const { peers = [] } = await student.listPeers();
    if (peers.some((p) => p.pubkey === t.pubkey)) {
      console.log('Connected: the student node can see the tutor node.');
      return;
    }
  }
  console.log('Sent the connect request, but the tutor is not in the peer list yet. Run "status" in a few seconds.');
}

async function open(ckb = '500') {
  const t = await tutor.nodeInfo();
  const res = await student.openChannel({ pubkey: t.pubkey, fundingShannons: ckbToShannons(ckb), isPublic: true });
  console.log(`Channel requested (${ckb} CKB). Temporary id: ${res.temporary_channel_id || JSON.stringify(res)}`);
  console.log('It needs an on-chain transaction to confirm. Waiting for ChannelReady (this can take a few minutes)...');
  for (let i = 0; i < 60; i++) {
    await sleep(10000);
    const { channels = [] } = await student.listChannels(t.pubkey);
    const states = channels.map(channelStateName);
    process.stdout.write(`  ${new Date().toLocaleTimeString()}  ${states.join(', ') || 'no channel yet'}\n`);
    if (states.includes('ChannelReady')) {
      console.log('Channel is READY.');
      return;
    }
    const failed = channels.find((c) => c.failure_detail);
    if (failed) {
      console.log(`Channel failed: ${failed.failure_detail}`);
      return;
    }
  }
  console.log('Still not ready after 10 minutes. Run "status" later, and send the output to Claude.');
}

async function pay(ckb = '1') {
  const inv = await tutor.newInvoice({ amountShannons: ckbToShannons(ckb), description: 'MinuteMeet test payment' });
  const hash = inv.invoice.data.payment_hash;
  console.log(`Tutor made an invoice for ${ckb} CKB. Payment hash: ${hash}`);
  const started = Date.now();
  let p = await student.sendPayment({ invoice: inv.invoice_address });
  while (p.status !== 'Success' && p.status !== 'Failed' && Date.now() - started < 60000) {
    await sleep(500);
    p = await student.getPayment(hash);
  }
  const invNow = await tutor.getInvoice(hash);
  console.log(`Student payment status: ${p.status}${p.failed_error ? ' (' + p.failed_error + ')' : ''}`);
  console.log(`Tutor invoice status:   ${invNow.status}`);
  console.log(`Took ${((Date.now() - started) / 1000).toFixed(1)} seconds.`);
}

const [cmd, arg] = process.argv.slice(2);
const commands = { status, connect, open: () => open(arg), pay: () => pay(arg) };
if (!commands[cmd]) {
  console.log('Usage: node scripts/nodes.js status | connect | open [ckb] | pay [ckb]');
  process.exit(1);
}
commands[cmd]().catch((e) => {
  console.error(`\nError: ${e.message}`);
  process.exit(1);
});
