// Minimal JSON-RPC client for a Fiber Network Node (fnn v0.10.x).
// The browser never talks to a node. Only this backend does, on localhost.

const SHANNONS_PER_CKB = 100000000n;

function toHex(value) {
  return '0x' + BigInt(value).toString(16);
}

function fromHex(value) {
  if (value === undefined || value === null) return 0n;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(value);
  return BigInt(value); // BigInt understands "0x..." strings
}

function ckbToShannons(ckb) {
  // ckb may be a string like "1.5"; avoid float maths
  const [whole, frac = ''] = String(ckb).split('.');
  const fracPadded = (frac + '00000000').slice(0, 8);
  return BigInt(whole || '0') * SHANNONS_PER_CKB + BigInt(fracPadded);
}

function shannonsToCkb(shannons) {
  const s = fromHex(shannons);
  const whole = s / SHANNONS_PER_CKB;
  const frac = (s % SHANNONS_PER_CKB).toString().padStart(8, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

class FiberRpcError extends Error {
  constructor(method, message, code) {
    super(`${method}: ${message}`);
    this.method = method;
    this.code = code;
  }
}

class FiberClient {
  constructor(url, { name = 'node', timeoutMs = 15000 } = {}) {
    this.url = url;
    this.name = name;
    this.timeoutMs = timeoutMs;
    this.nextId = 1;
  }

  async call(method, params) {
    const body = {
      jsonrpc: '2.0',
      id: this.nextId++,
      method,
      params: params === undefined ? [] : [params],
    };
    let res;
    try {
      res = await fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new FiberRpcError(method, `${this.name} node not reachable at ${this.url} (${err.message})`, 'UNREACHABLE');
    }
    const json = await res.json().catch(() => null);
    if (!json) throw new FiberRpcError(method, `${this.name} node returned HTTP ${res.status} with no JSON`, 'BAD_RESPONSE');
    if (json.error) throw new FiberRpcError(method, json.error.message || JSON.stringify(json.error), json.error.code);
    return json.result;
  }

  nodeInfo() {
    return this.call('node_info');
  }

  listChannels(pubkey) {
    return this.call('list_channels', pubkey ? { pubkey } : {});
  }

  listPeers() {
    return this.call('list_peers');
  }

  connectPeer({ address, pubkey }) {
    return this.call('connect_peer', { address, pubkey, save: true });
  }

  openChannel({ pubkey, fundingShannons, isPublic = true }) {
    return this.call('open_channel', { pubkey, funding_amount: toHex(fundingShannons), public: isPublic });
  }

  newInvoice({ amountShannons, description, expirySeconds = 600, currency = 'Fibt' }) {
    return this.call('new_invoice', {
      amount: toHex(amountShannons),
      currency,
      description,
      expiry: toHex(expirySeconds),
    });
  }

  getInvoice(paymentHash) {
    return this.call('get_invoice', { payment_hash: paymentHash });
  }

  cancelInvoice(paymentHash) {
    return this.call('cancel_invoice', { payment_hash: paymentHash });
  }

  sendPayment({ invoice, timeoutSeconds = 30 }) {
    return this.call('send_payment', { invoice, timeout: toHex(timeoutSeconds) });
  }

  getPayment(paymentHash) {
    return this.call('get_payment', { payment_hash: paymentHash });
  }
}

// Channel state comes back as { state_name: "ChannelReady", state_flags: ... }
function channelStateName(channel) {
  const s = channel && channel.state;
  if (!s) return 'Unknown';
  if (typeof s === 'string') return s;
  return s.state_name || Object.keys(s)[0] || 'Unknown';
}

module.exports = {
  FiberClient,
  FiberRpcError,
  toHex,
  fromHex,
  ckbToShannons,
  shannonsToCkb,
  channelStateName,
  SHANNONS_PER_CKB,
};
