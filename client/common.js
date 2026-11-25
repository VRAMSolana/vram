// Shared by every page: the API, the wallet, and the two transactions a wallet signs, built by hand.
export const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const money = (n, d = 2) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: Math.max(d, n < 0.1 ? 4 : d) });
export const credits = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: n < 10 ? 4 : 2, maximumFractionDigits: n < 10 ? 4 : 2 });
export const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');
export const ago = (t) => { const s = Math.max(1, Math.round((Date.now() - t) / 1000)); return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago'; };
export const clock = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':');

let toastTimer; export function toast(msg, bad) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); } t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), bad ? 5200 : 3200); }
export const copy = async (text, what = 'Copied') => { try { await navigator.clipboard.writeText(text); toast(what); } catch { toast('Copy it by hand: ' + text); } };

export const session = { get token() { try { return sessionStorage.getItem('vram_token') || ''; } catch { return ''; } }, get wallet() { try { return sessionStorage.getItem('vram_wallet') || ''; } catch { return ''; } },
  set(token, wallet) { try { sessionStorage.setItem('vram_token', token); sessionStorage.setItem('vram_wallet', wallet); } catch { /* private window */ } }, clear() { try { sessionStorage.removeItem('vram_token'); sessionStorage.removeItem('vram_wallet'); } catch { /* private window */ } } };
export async function api(path, { method, body, raw } = {}) {
  const r = await fetch(path, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(session.token ? { authorization: 'Bearer ' + session.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (raw) return r; let j = {}; try { j = await r.json(); } catch { /* empty */ }
  if (r.status === 401 && session.token) { session.clear(); location.reload(); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status }); return j;
}
let cfg; export const config = () => (cfg ||= api('/api/config'));

// base58 and the two messages
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58dec(x) { let n = 0n; for (const ch of x) { const i = B58.indexOf(ch); if (i < 0) throw new Error('not base58'); n = n * 58n + BigInt(i); } const out = []; while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; } for (const ch of x) { if (ch === '1') out.unshift(0); else break; } return Uint8Array.from(out); }
export function b58enc(bytes) { let n = 0n; for (const x of bytes) n = n * 256n + BigInt(x); let o = ''; while (n > 0n) { o = B58[Number(n % 58n)] + o; n /= 58n; } for (const x of bytes) { if (x === 0) o = '1' + o; else break; } return o; }
const u64 = (v) => { let n = BigInt(v); const o = []; for (let i = 0; i < 8; i++) { o.push(Number(n & 255n)); n >>= 8n; } return o; };
const flat = (keys) => keys.flatMap((k) => [...b58dec(k)]);
// SPL TransferChecked: keys [owner, source, dest, mint, token program]
export const tokenTransfer = (owner, source, dest, mint, program, blockhash, atomic, decimals) => Uint8Array.from([1, 0, 2, 5, ...flat([owner, source, dest, mint, program]), ...b58dec(blockhash), 1, 4, 4, 1, 3, 2, 0, 10, 12, ...u64(atomic), decimals]);
// SystemProgram.transfer: keys [from, to, system program]
export const solTransfer = (from, to, blockhash, lamports) => Uint8Array.from([1, 0, 1, 3, ...flat([from, to, '11111111111111111111111111111111']), ...b58dec(blockhash), 1, 2, 2, 0, 1, 12, 2, 0, 0, 0, ...u64(lamports)]);

export const phantom = () => window.phantom?.solana || (window.solana?.isPhantom ? window.solana : null);
export async function connect() {
  const ph = phantom(); if (!ph) { toast('Install Phantom to connect a wallet', true); window.open('https://phantom.app/', '_blank', 'noopener'); return null; }
  const r = await ph.connect(), wallet = (r.publicKey || ph.publicKey).toString();
  const { message } = await api('/api/auth/nonce', { body: { wallet } });
  const s = await ph.signMessage(new TextEncoder().encode(message), 'utf8'), signature = b58enc(s.signature || s);
  const v = await api('/api/auth/verify', { body: { wallet, signature } }); session.set(v.token, v.wallet); return v.wallet;
}
export async function sendMessage(msg) { const ph = phantom(); if (!ph) throw new Error('Open Phantom to send it'); const r = await ph.request({ method: 'signAndSendTransaction', params: { message: b58enc(msg) } }); return r.signature || r; }

// nav links that only exist once they are set
export async function nav() { try { const c = await config(); for (const [id, u] of [['xlink', c.x], ['ghlink', c.gh]]) for (const a of $$('.' + id)) { if (u) { a.href = u; a.hidden = false; } } return c; } catch { return {}; } }
export const MARK = '<i>' + '<b></b>'.repeat(9) + '</i>';
