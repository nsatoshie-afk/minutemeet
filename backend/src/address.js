// Turns a CKB lock script into a CKB address (RFC 0021 "full" format, bech32m).
// We use it to show each node's testnet address, so you know where to send faucet CKB.

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32M_CONST = 0x2bc830a3;

function polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk >>> 0;
}

function hrpExpand(hrp) {
  const out = [];
  for (const c of hrp) out.push(c.charCodeAt(0) >> 5);
  out.push(0);
  for (const c of hrp) out.push(c.charCodeAt(0) & 31);
  return out;
}

function convertBits(data, from, to) {
  let acc = 0;
  let bits = 0;
  const out = [];
  const maxv = (1 << to) - 1;
  for (const value of data) {
    acc = (acc << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & maxv);
    }
  }
  if (bits > 0) out.push((acc << (to - bits)) & maxv);
  return out;
}

function bech32mEncode(hrp, bytes) {
  const data = convertBits(bytes, 8, 5);
  const values = hrpExpand(hrp).concat(data, [0, 0, 0, 0, 0, 0]);
  const mod = polymod(values) ^ BECH32M_CONST;
  const checksum = [];
  for (let i = 0; i < 6; i++) checksum.push((mod >>> (5 * (5 - i))) & 31);
  return hrp + '1' + data.concat(checksum).map((d) => CHARSET[d]).join('');
}

function hexToBytes(hex) {
  const clean = hex.replace(/^0x/, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  return out;
}

const HASH_TYPES = { data: 0x00, type: 0x01, data1: 0x02, data2: 0x04 };

function scriptToAddress(script, network = 'testnet') {
  const hrp = network === 'mainnet' ? 'ckb' : 'ckt';
  const hashType = HASH_TYPES[script.hash_type];
  if (hashType === undefined) throw new Error(`unknown hash_type ${script.hash_type}`);
  const payload = [0x00, ...hexToBytes(script.code_hash), hashType, ...hexToBytes(script.args)];
  return bech32mEncode(hrp, payload);
}

module.exports = { scriptToAddress };
