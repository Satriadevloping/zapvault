/* ==================================================================
   STORE  -  one versioned state object + ledger
   Every change goes through transact(): it re-reads the newest saved
   state, applies one guarded operation, and saves the whole result in
   a single write. Pending items can only settle once.
   ================================================================== */
import { STORAGE_KEY, STATE_VERSION, CONTACTS, MERCHANTS, CARDS, TOPUPS, MAX_AMOUNT,
         NOTE_MAX, NICKNAME_MAX, GOAL_NAME_MAX } from './config.js';
import { computeQuote } from './money.js';

export class OpError extends Error {
  constructor(code, data) { super(code); this.code = code; this.data = data; }
}

let state = null;
let persistent = true;
let storageIssue = null;           // null | 'unavailable' | 'quota'
const listeners = new Set();

/* ---------- Storage ---------- */
function probeStorage() {
  try {
    const k = '__zapvault_probe';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch (e) { return false; }
}
function validShape(s) {
  return s && s.version === STATE_VERSION && Number.isInteger(s.posted) && Number.isInteger(s.zvc) &&
    Array.isArray(s.tx) && Array.isArray(s.goals) && s.holds && s.cards && s.prefs;
}
function readSaved() {
  if (!persistent) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return validShape(s) ? s : null;
  } catch (e) { return null; }
}
function readSavedPrefs() {
  try {
    const s = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    return s && s.prefs ? s.prefs : null;
  } catch (e) { return null; }
}
function save(s) {
  if (!persistent) return;
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); }
  catch (e) { persistent = false; storageIssue = 'quota'; }
}
const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

export function initStore() {
  persistent = probeStorage();
  if (!persistent) storageIssue = 'unavailable';
  state = readSaved();
  if (!state) {
    const oldPrefs = persistent ? readSavedPrefs() : null;
    state = createSeedState(Date.now(), oldPrefs);
    save(state);
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    const s = readSaved();
    if (s) { state = s; emit(); }
  });
}
export const getState = () => state;
export const storageStatus = () => ({ persistent, issue: storageIssue });
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => fn(state)); }

/* Apply one operation atomically. Returns { ok, ...result } or { ok:false, code }. */
export function transact(op) {
  const base = readSaved() || state;
  const draft = clone(base);
  let result;
  try { result = op(draft) || {}; }
  catch (e) {
    if (e instanceof OpError) return { ok: false, code: e.code, data: e.data };
    throw e;
  }
  if (result.noChange) return { ok: true, ...result };
  draft.rev = (draft.rev || 0) + 1;
  state = draft;
  save(draft);
  emit();
  return { ok: true, ...result };
}

/* ---------- Derived values ---------- */
export const holdsTotal = (s) => Object.values(s.holds).reduce((a, b) => a + b, 0);
export const spendable = (s) => s.posted - holdsTotal(s);
export const vaultTotal = (s) => s.goals.reduce((a, g) => a + g.saved, 0);
export const findTx = (s, id) => s.tx.find((t) => t.id === id);
export const contactById = (id) => CONTACTS.find((c) => c.id === id);
export const merchantById = (id) => MERCHANTS.find((m) => m.id === id);
export const cardById = (id) => CARDS.find((c) => c.id === id);

/* ---------- Ids + idempotency ---------- */
function rand() {
  const a = new Uint32Array(1);
  (window.crypto || window.msCrypto).getRandomValues(a);
  return a[0].toString(36).padStart(7, '0').slice(0, 6);
}
function newId(s, prefix) {
  s.seq = (s.seq || 0) + 1;
  let id;
  do { id = `${prefix}_${s.seq.toString(36)}${rand()}`; } while (s.tx.some((t) => t.id === id) || s.goals.some((g) => g.id === id));
  return id;
}
function seen(s, opKey) {
  if (opKey && s.ops[opKey]) return { txId: s.ops[opKey], duplicate: true, noChange: true };
  return null;
}
function remember(s, opKey, txId) {
  if (!opKey) return;
  s.ops[opKey] = txId;
  const keys = Object.keys(s.ops);
  if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete s.ops[k]);
}
function checkAmount(amount) {
  if (!Number.isInteger(amount) || amount <= 0) throw new OpError('amount_zero');
  if (amount > MAX_AMOUNT) throw new OpError('amount_too_large');
}
function addTx(s, tx) { s.tx.unshift(tx); return tx; }
function party(kind, obj) { return obj ? { kind, id: obj.id, name: obj.name, phone: obj.phone || null } : null; }

/* ---------- Operations (each receives a draft) ---------- */
export function opTopUp(s, { amount, opKey, ts = Date.now(), system = false }) {
  const dup = seen(s, opKey); if (dup) return dup;
  if (!system && !TOPUPS.includes(amount)) throw new OpError('topup_invalid');
  checkAmount(amount);
  s.posted += amount;
  const tx = addTx(s, { id: newId(s, 'tx'), type: 'topup', status: 'completed', amount, createdAt: ts, updatedAt: ts,
    party: { kind: 'system', id: system ? 'welcome' : 'topup', name: null }, cardId: null, note: '' });
  remember(s, opKey, tx.id);
  return { txId: tx.id };
}

function createTransfer(s, type, { contactId, amount, note = '', opKey, ts = Date.now() }) {
  const dup = seen(s, opKey); if (dup) return dup;
  const c = contactById(contactId);
  if (!c) throw new OpError('contact_missing');
  checkAmount(amount);
  if (type === 'send' && amount > spendable(s)) throw new OpError('insufficient');
  const tx = addTx(s, { id: newId(s, 'tx'), type, status: 'pending', amount, createdAt: ts, updatedAt: ts,
    party: party('contact', c), cardId: null, note: String(note).trim().slice(0, NOTE_MAX) });
  if (type === 'send') s.holds[tx.id] = amount;   // reserve the credits
  remember(s, opKey, tx.id);
  return { txId: tx.id };
}
export const opCreateSend = (s, args) => createTransfer(s, 'send', args);
export const opCreateRequest = (s, args) => createTransfer(s, 'request', args);

/* outcome: 'completed' | 'declined' | 'cancelled'. Settles at most once. */
export function opSettle(s, { txId, outcome, ts = Date.now() }) {
  const tx = findTx(s, txId);
  if (!tx || (tx.type !== 'send' && tx.type !== 'request')) throw new OpError('not_found');
  if (tx.status !== 'pending') return { txId, already: true, noChange: true };
  if (!['completed', 'declined', 'cancelled'].includes(outcome)) throw new OpError('state');
  if (tx.type === 'send') {
    const hold = s.holds[txId];
    if (hold !== tx.amount) throw new OpError('state');
    delete s.holds[txId];                         // release the hold
    if (outcome === 'completed') s.posted -= tx.amount; // post the deduction exactly once
  } else if (outcome === 'completed') {
    s.posted += tx.amount;                        // credit once, on acceptance
  }
  tx.status = outcome;
  tx.updatedAt = ts;
  return { txId };
}

export function opPurchase(s, { cardId, merchantId, amount, opKey, ts = Date.now() }) {
  const dup = seen(s, opKey); if (dup) return dup;
  const card = cardById(cardId); const m = merchantById(merchantId);
  if (!card || !m) throw new OpError('not_found');
  checkAmount(amount);
  let status = 'completed', reason = null;
  if (s.cards.items[cardId].frozen) { status = 'declined'; reason = 'frozen'; }
  else if (amount > spendable(s)) { status = 'declined'; reason = 'insufficient'; }
  if (status === 'completed') s.posted -= amount;
  const tx = addTx(s, { id: newId(s, 'tx'), type: 'purchase', status, reason, amount, createdAt: ts, updatedAt: ts,
    party: party('merchant', m), cardId, note: '' });
  remember(s, opKey, tx.id);
  return { txId: tx.id, status, reason };
}

export function opCreateGoal(s, { name, target, ts = Date.now() }) {
  const n = String(name || '').trim().slice(0, GOAL_NAME_MAX);
  if (!n) throw new OpError('goal_name');
  checkAmount(target);
  const g = { id: newId(s, 'goal'), name: n, target, saved: 0, createdAt: ts };
  s.goals.push(g);
  return { goalId: g.id };
}

export function opMoveVault(s, { goalId, dir, amount, opKey, ts = Date.now() }) {
  const dup = seen(s, opKey); if (dup) return dup;
  const g = s.goals.find((x) => x.id === goalId);
  if (!g) throw new OpError('not_found');
  checkAmount(amount);
  if (dir === 'in') {
    if (amount > spendable(s)) throw new OpError('insufficient');
    s.posted -= amount; g.saved += amount;
  } else {
    if (amount > g.saved) throw new OpError('goal_insufficient');
    g.saved -= amount; s.posted += amount;
  }
  const tx = addTx(s, { id: newId(s, 'tx'), type: dir === 'in' ? 'vault_in' : 'vault_out', status: 'completed', amount,
    createdAt: ts, updatedAt: ts, party: { kind: 'goal', id: g.id, name: g.name }, cardId: null, note: '' });
  remember(s, opKey, tx.id);
  return { txId: tx.id };
}

export function opDeleteGoal(s, { goalId, ts = Date.now() }) {
  const g = s.goals.find((x) => x.id === goalId);
  if (!g) return { noChange: true };
  let txId = null;
  if (g.saved > 0) txId = opMoveVault(s, { goalId, dir: 'out', amount: g.saved, ts }).txId;
  s.goals = s.goals.filter((x) => x.id !== goalId);
  return { txId };
}

/* Executes exactly the reviewed quote. The quote id doubles as the idempotency key. */
export function opExchange(s, { quote, now = Date.now() }) {
  const dup = seen(s, quote && quote.id); if (dup) return dup;
  if (!quote || !quote.id) throw new OpError('quote_missing');
  if (now > quote.expiresAt) throw new OpError('quote_expired');
  const check = computeQuote(quote.side, quote.input, quote.rate, quote.createdAt);
  if (!check.ok) throw new OpError(check.error);
  if (check.quote.output !== quote.output || check.quote.fee !== quote.fee) throw new OpError('quote_mismatch');
  let credits, zvc;
  if (quote.side === 'buy') {
    if (quote.input > spendable(s)) throw new OpError('insufficient');
    s.posted -= quote.input; s.zvc += quote.output; credits = quote.input; zvc = quote.output;
  } else {
    if (quote.input > s.zvc) throw new OpError('zvc_insufficient');
    s.zvc -= quote.input; s.posted += quote.output; credits = quote.output; zvc = quote.input;
  }
  const tx = addTx(s, { id: newId(s, 'tx'), type: quote.side === 'buy' ? 'exchange_buy' : 'exchange_sell', status: 'completed',
    amount: credits, zvc, fee: quote.fee, rate: quote.rate, quoteId: quote.id, createdAt: now, updatedAt: now,
    party: { kind: 'system', id: 'zvc', name: 'Vaultcoin' }, cardId: null, note: '' });
  remember(s, quote.id, tx.id);
  return { txId: tx.id };
}

export function opSelectCard(s, { cardId }) { if (cardById(cardId)) s.cards.selected = cardId; return {}; }
export function opNickname(s, { cardId, nickname }) {
  if (!cardById(cardId)) throw new OpError('not_found');
  s.cards.items[cardId].nickname = String(nickname || '').trim().slice(0, NICKNAME_MAX);
  return {};
}
export function opFreeze(s, { cardId, frozen }) {
  if (!cardById(cardId)) throw new OpError('not_found');
  s.cards.items[cardId].frozen = !!frozen;
  return {};
}
export function opPref(s, { key, value }) {
  if (!['locale', 'hideBalances', 'reduceMotion'].includes(key)) throw new OpError('state');
  s.prefs[key] = value;
  return {};
}
export function resetWallet() {
  const prefs = clone(state.prefs);
  const fresh = createSeedState(Date.now(), prefs);
  state = fresh;
  save(fresh);
  emit();
}

/* ---------- Ledger check: rebuild balances from Activity ---------- */
export function reconcile(s) {
  let posted = 0, zvc = 0, holds = 0; const goals = {};
  for (const t of [...s.tx].reverse()) {
    if (t.type === 'topup' && t.status === 'completed') posted += t.amount;
    if (t.type === 'send') { if (t.status === 'completed') posted -= t.amount; if (t.status === 'pending') holds += t.amount; }
    if (t.type === 'request' && t.status === 'completed') posted += t.amount;
    if (t.type === 'purchase' && t.status === 'completed') posted -= t.amount;
    if (t.type === 'vault_in') { posted -= t.amount; goals[t.party.id] = (goals[t.party.id] || 0) + t.amount; }
    if (t.type === 'vault_out') { posted += t.amount; goals[t.party.id] = (goals[t.party.id] || 0) - t.amount; }
    if (t.type === 'exchange_buy') { posted -= t.amount; zvc += t.zvc; }
    if (t.type === 'exchange_sell') { posted += t.amount; zvc -= t.zvc; }
  }
  const goalsOk = s.goals.every((g) => (goals[g.id] || 0) === g.saved);
  return { ok: posted === s.posted && zvc === s.zvc && holds === holdsTotal(s) && goalsOk, posted, zvc, holds, goalsOk };
}

/* ---------- Seeded wallet, built through the same operations ---------- */
function guessLocale() {
  const l = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  return /^fr/i.test(l) ? 'fr' : 'en';
}
export function createSeedState(now, prefs) {
  const s = {
    version: STATE_VERSION, rev: 0, seq: 0, createdAt: now,
    prefs: { locale: guessLocale(), hideBalances: false, reduceMotion: false, ...(prefs || {}) },
    posted: 0, zvc: 0, holds: {}, goals: [], tx: [], ops: {},
    cards: { selected: 'amethyst', items: {
      obsidian: { nickname: '', frozen: false },
      amethyst: { nickname: 'Everyday', frozen: false },
      volt: { nickname: 'Weekend', frozen: true } } }
  };
  const D = 86400000, H = 3600000, at = (ms) => now - ms;
  opTopUp(s, { amount: 200000, ts: at(21 * D), system: true });
  const g1 = opCreateGoal(s, { name: 'New headphones', target: 30000, ts: at(20 * D) }).goalId;
  opMoveVault(s, { goalId: g1, dir: 'in', amount: 12000, ts: at(20 * D) });
  const g2 = opCreateGoal(s, { name: 'Summer trip', target: 120000, ts: at(19 * D) }).goalId;
  opMoveVault(s, { goalId: g2, dir: 'in', amount: 45000, ts: at(19 * D) });
  opPurchase(s, { cardId: 'obsidian', merchantId: 'comet', amount: 675, ts: at(16 * D) });
  let id = opCreateSend(s, { contactId: 'maya', amount: 4000, note: 'Concert tickets', ts: at(14 * D) }).txId;
  opSettle(s, { txId: id, outcome: 'completed', ts: at(14 * D - H) });
  const q1 = computeQuote('buy', 15000, 3985, at(11 * D)).quote;
  opExchange(s, { quote: q1, now: at(11 * D) });
  id = opCreateRequest(s, { contactId: 'leo', amount: 2500, note: 'Pizza night', ts: at(9 * D) }).txId;
  opSettle(s, { txId: id, outcome: 'completed', ts: at(8 * D) });
  opPurchase(s, { cardId: 'amethyst', merchantId: 'orbit', amount: 1200, ts: at(7 * D) });
  id = opCreateSend(s, { contactId: 'chloe', amount: 1000, ts: at(6 * D) }).txId;
  opSettle(s, { txId: id, outcome: 'cancelled', ts: at(6 * D - H) });
  opPurchase(s, { cardId: 'volt', merchantId: 'books', amount: 2299, ts: at(5 * D) }); // declined: Volt is frozen
  opTopUp(s, { amount: 10000, ts: at(4 * D) });
  const q2 = computeQuote('sell', 5000, 4102, at(3 * D)).quote;
  opExchange(s, { quote: q2, now: at(3 * D) });
  id = opCreateRequest(s, { contactId: 'priya', amount: 1500, ts: at(2 * D) }).txId;
  opSettle(s, { txId: id, outcome: 'declined', ts: at(2 * D - 2 * H) });
  opPurchase(s, { cardId: 'amethyst', merchantId: 'neon', amount: 1450, ts: at(D) });
  opCreateSend(s, { contactId: 'samuel', amount: 1850, note: 'Movie tickets', ts: at(20 * H) });
  opCreateRequest(s, { contactId: 'jonah', amount: 3000, note: 'Shared groceries', ts: at(3 * H) });
  opMoveVault(s, { goalId: g1, dir: 'in', amount: 2500, ts: at(H) });
  s.ops = {};
  return s;
}
