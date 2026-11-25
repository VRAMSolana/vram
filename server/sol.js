// Solana by hand: base58, RPC, wallet signatures, reading payments off the chain, and the three
// transactions the treasury signs (a refund, a burn, a memo that seals an hour of receipts).
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', B58I = Object.fromEntries([...B58].map((c, i) => [c, BigInt(i)]));
export function b58enc(bytes) { let n = 0n; for (const b of bytes) n = (n << 8n) | BigInt(b); let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const b of bytes) { if (b === 0) s = '1' + s; else break; } return s; }
export function b58dec(str) { let n = 0n; for (const c of str) { const v = B58I[c]; if (v === undefined) throw new Error('not base58'); n = n * 58n + v; } const out = []; while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; } for (const c of str) { if (c === '1') out.unshift(0); else break; } return Uint8Array.from(out); }
export const isAddress = (s) => { try { return typeof s === 'string' && s.length >= 32 && s.length <= 44 && b58dec(s).length === 32; } catch { return false; } };
export const isSignature = (s) => { try { return typeof s === 'string' && b58dec(s).length === 64; } catch { return false; } };

export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', WSOL = 'So11111111111111111111111111111111111111112';
export const SYSTEM = '11111111111111111111111111111111', TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const NETWORK = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';

const RPCS = (process.env.RPC_URL || 'https://api.mainnet-beta.solana.com').split(',').map((s) => s.trim()).filter(Boolean);
export async function rpc(method, params = []) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(RPCS[i % RPCS.length], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(15000) });
      if (r.status === 429) { last = new Error('Solana RPC is busy'); await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); continue; }
      const j = await r.json(); if (j.error) throw new Error(j.error.message || 'RPC error'); return j.result;
    } catch (e) { last = e; }
  }
  throw last;
}

// ed25519 with node:crypto. A Solana secret key is 64 bytes: the seed, then the public key.
const PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex'), SPKI = Buffer.from('302a300506032b6570032100', 'hex');
export const verifySig = (address, message, signature) => { try { return verify(null, Buffer.from(message), createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(b58dec(address))]), format: 'der', type: 'spki' }), Buffer.from(signature)); } catch { return false; } };
export function signer(secretB58) {
  const raw = b58dec(secretB58); if (raw.length !== 64) throw new Error('the secret must be a 64-byte base58 secret key');
  const key = createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(raw.subarray(0, 32))]), format: 'der', type: 'pkcs8' });
  return { address: b58enc(raw.subarray(32)), sign: (message) => sign(null, Buffer.from(message), key) };
}

export async function tokenAccounts(owner, mint) {
  const r = await rpc('getTokenAccountsByOwner', [owner, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  return (r.value || []).map((a) => ({ address: a.pubkey, program: a.account.owner, atomic: BigInt(a.account.data.parsed.info.tokenAmount.amount), decimals: a.account.data.parsed.info.tokenAmount.decimals })).sort((a, b) => (b.atomic > a.atomic ? 1 : -1));
}
export async function tokenBalance(owner, mint) { return (await tokenAccounts(owner, mint)).reduce((s, a) => s + a.atomic, 0n); }

// What a confirmed transaction, signed by `wallet`, paid into `treasury`: lamports when mint is null,
// otherwise atomic units of that mint landing in token accounts the treasury owns. Null until the chain has it.
export async function readPayment(signature, wallet, treasury, mint) {
  const tx = await rpc('getTransaction', [signature, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
  if (!tx) return null;
  if (tx.meta?.err) return { failed: true };
  const keys = tx.transaction.message.accountKeys.map((k) => (typeof k === 'string' ? { pubkey: k, signer: false } : k));
  const signed = !wallet || keys.some((k) => k.signer && k.pubkey === wallet), blockTime = tx.blockTime || 0, payer = keys.find((k) => k.signer)?.pubkey || null;
  if (!mint) { const i = keys.findIndex((k) => k.pubkey === treasury); return { signed, blockTime, payer, atomic: i < 0 ? 0n : BigInt(tx.meta.postBalances[i] - tx.meta.preBalances[i]) }; }
  const bal = (list) => { const m = {}; for (const b of list || []) if (b.mint === mint && b.owner === treasury) m[b.accountIndex] = BigInt(b.uiTokenAmount.amount); return m; };
  const pre = bal(tx.meta.preTokenBalances), post = bal(tx.meta.postTokenBalances); let atomic = 0n, from = null;
  for (const i of Object.keys(post)) atomic += post[i] - (pre[i] || 0n);
  // the token account the money came from, so a refund can go straight back to it
  for (const b of tx.meta.preTokenBalances || []) if (b.mint === mint && b.owner === (wallet || payer)) from = keys[b.accountIndex]?.pubkey || from;
  return { signed, blockTime, payer, atomic, from };
}

const u64 = (v) => { let n = BigInt(v); const o = new Uint8Array(8); for (let i = 0; i < 8; i++) { o[i] = Number(n & 255n); n >>= 8n; } return o; };
const cat = (...p) => { const o = new Uint8Array(p.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const shortvec = (n) => { const o = []; for (;;) { const b = n & 127; n >>= 7; if (n) o.push(b | 128); else { o.push(b); break; } } return Uint8Array.from(o); };
// A legacy message with one instruction. keys: [{k, s(igner), w(ritable)}] already in signer/writable order, program last.
function message(header, keys, blockhash, programIndex, accountIdx, data) {
  return cat(Uint8Array.from(header), shortvec(keys.length), ...keys.map(b58dec), b58dec(blockhash), Uint8Array.of(1, programIndex), shortvec(accountIdx.length), Uint8Array.from(accountIdx), shortvec(data.length), data);
}
export const transferCheckedMessage = (owner, source, dest, mint, program, blockhash, atomic, decimals) => message([1, 0, 2], [owner, source, dest, mint, program], blockhash, 4, [1, 3, 2, 0], cat(Uint8Array.of(12), u64(atomic), Uint8Array.of(decimals)));
export const solTransferMessage = (from, to, blockhash, lamports) => message([1, 0, 1], [from, to, SYSTEM], blockhash, 2, [0, 1], cat(Uint8Array.of(2, 0, 0, 0), u64(lamports)));
export const burnMessage = (owner, account, mint, program, blockhash, atomic) => message([1, 0, 1], [owner, account, mint, program], blockhash, 3, [1, 2, 0], cat(Uint8Array.of(8), u64(atomic)));
export const memoMessage = (payer, blockhash, text) => message([1, 0, 1], [payer, MEMO], blockhash, 1, [], new TextEncoder().encode(text));
export const blockhash = async () => (await rpc('getLatestBlockhash', [{ commitment: 'finalized' }])).value.blockhash;
export async function sendSigned(key, msg) {
  const tx = cat(Uint8Array.of(1), key.sign(msg), msg);
  return rpc('sendTransaction', [Buffer.from(tx).toString('base64'), { encoding: 'base64', preflightCommitment: 'confirmed' }]);
}

// Dollar price of a mint from Jupiter, keyless.
export async function usdPrice(mint) {
  const r = await fetch('https://lite-api.jup.ag/price/v3?ids=' + mint, { signal: AbortSignal.timeout(10000) }), j = await r.json();
  const p = Number(j?.[mint]?.usdPrice); if (!(p > 0)) throw new Error('no price for ' + mint); return p;
}
