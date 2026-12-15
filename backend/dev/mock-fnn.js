// DEVELOPMENT ONLY. A fake pair of Fiber nodes (student + tutor) that answer the handful of
// JSON-RPC methods MinuteMeet uses, so the app can be tested without a real CKB testnet.
// The real demo and the submission use two real fnn nodes. Never point the hosted app at this.
//
//   node dev/mock-fnn.js            -> student mock on :8227, tutor mock on :8237
//   MOCK_FAIL_AFTER=3 node dev/...  -> payments start failing after 3 successes

const http = require('http');
const crypto = require('crypto');

const hex = (n) => '0x' + BigInt(n).toString(16);
const rand32 = () => '0x' + crypto.randomBytes(32).toString('hex');

function createMockPair({ fundingCkb = 500, failAfter = Infinity, settleDelayMs = 50 } = {}) {
  const shared = {
    channelId: rand32(),
    studentBalance: BigInt(fundingCkb) * 100000000n,
    tutorBalance: 0n,
    invoices: new Map(), // payment_hash -> { amount, status, address }
    payments: new Map(), // payment_hash -> { status, fee, failed_error }
    successes: 0,
    failAfter,
    forceFail: false,
  };
  const studentKey = '02' + crypto.randomBytes(32).toString('hex');
  const tutorKey = '03' + crypto.randomBytes(32).toString('hex');

  function channelFor(side) {
    const isStudent = side === 'student';
    return {
      channel_id: shared.channelId,
      is_public: true,
      is_acceptor: !isStudent,
      pubkey: isStudent ? tutorKey : studentKey,
      state: { state_name: 'ChannelReady' },
      local_balance: hex(isStudent ? shared.studentBalance : shared.tutorBalance),
      remote_balance: hex(isStudent ? shared.tutorBalance : shared.studentBalance),
      offered_tlc_balance: '0x0',
      received_tlc_balance: '0x0',
      pending_tlcs: [],
      enabled: true,
    };
  }

  function handler(side) {
    return (method, p = {}) => {
      switch (method) {
        case 'node_info':
          return {
            version: '0.10.1-mock',
            pubkey: side === 'student' ? studentKey : tutorKey,
            addresses: [],
            peers_count: '0x1',
            channel_count: '0x1',
            default_funding_lock_script: {
              code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
              hash_type: 'type',
              args: '0x' + crypto.createHash('sha256').update(side).digest('hex').slice(0, 40),
            },
          };
        case 'list_channels':
          return { channels: [channelFor(side)] };
        case 'list_peers':
          return { peers: [{ pubkey: side === 'student' ? tutorKey : studentKey, address: '/ip4/127.0.0.1/tcp/0' }] };
        case 'connect_peer':
          return null;
        case 'open_channel':
          return { temporary_channel_id: rand32() };
        case 'new_invoice': {
          if (side !== 'tutor') throw new Error('mock: only the tutor issues invoices');
          const hash = rand32();
          const address = 'fibtmock' + hash.slice(2, 40);
          shared.invoices.set(hash, { amount: BigInt(p.amount), status: 'Open', address, hash });
          return { invoice_address: address, invoice: { currency: 'Fibt', amount: p.amount, data: { payment_hash: hash, timestamp: hex(Date.now()), attrs: [] } } };
        }
        case 'get_invoice':
        case 'cancel_invoice': {
          const inv = shared.invoices.get(p.payment_hash);
          if (!inv) throw new Error('invoice not found');
          if (method === 'cancel_invoice') {
            if (inv.status !== 'Open') throw new Error('only Open invoices can be cancelled');
            inv.status = 'Cancelled';
          }
          return { invoice_address: inv.address, invoice: { amount: hex(inv.amount), data: { payment_hash: inv.hash } }, status: inv.status };
        }
        case 'send_payment': {
          if (side !== 'student') throw new Error('mock: only the student pays');
          const inv = [...shared.invoices.values()].find((i) => i.address === p.invoice);
          if (!inv) throw new Error('invoice not found');
          const hash = inv.hash;
          const pay = { payment_hash: hash, status: 'Inflight', fee: '0x0', created_at: hex(Date.now()) };
          shared.payments.set(hash, pay);
          setTimeout(() => {
            if (shared.forceFail || shared.successes >= shared.failAfter || shared.studentBalance < inv.amount) {
              pay.status = 'Failed';
              pay.failed_error = 'mock: no path found / insufficient balance';
              return;
            }
            shared.studentBalance -= inv.amount;
            shared.tutorBalance += inv.amount;
            inv.status = 'Paid';
            pay.status = 'Success';
            shared.successes += 1;
          }, settleDelayMs);
          return { ...pay };
        }
        case 'get_payment': {
          const pay = shared.payments.get(p.payment_hash);
          if (!pay) throw new Error('payment not found');
          return { ...pay };
        }
        default:
          throw new Error(`mock: method ${method} not implemented`);
      }
    };
  }

  function server(side) {
    const handle = handler(side);
    return http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        let msg;
        try {
          msg = JSON.parse(body);
        } catch {
          res.writeHead(400).end();
          return;
        }
        let out;
        try {
          out = { jsonrpc: '2.0', id: msg.id, result: handle(msg.method, (msg.params || [])[0]) };
        } catch (e) {
          out = { jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: e.message } };
        }
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(out));
      });
    });
  }

  return { shared, student: server('student'), tutor: server('tutor') };
}

if (require.main === module) {
  const pair = createMockPair({ failAfter: Number(process.env.MOCK_FAIL_AFTER || Infinity) });
  pair.student.listen(8227, '127.0.0.1', () => console.log('MOCK student node on http://127.0.0.1:8227 (dev only)'));
  pair.tutor.listen(8237, '127.0.0.1', () => console.log('MOCK tutor node on http://127.0.0.1:8237 (dev only)'));
}

module.exports = { createMockPair };
