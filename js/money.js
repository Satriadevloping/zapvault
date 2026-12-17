/* ==================================================================
   MONEY + PHONE HELPERS
   Integer math only. Credits are hundredths, ZVC is ten-thousandths.
   ================================================================== */
import { CREDIT_SCALE, ZVC_DECIMALS, ZVC_SCALE, MAX_AMOUNT, EXCHANGE_FEE_BPS, QUOTE_TTL_MS } from './config.js';

export const MASK = '••••••';
const nfCache = new Map();
export function intlLocale(lang) { return lang === 'fr' ? 'fr-CA' : 'en-CA'; }

function nf(lang, digits) {
  const key = lang + digits;
  if (!nfCache.has(key)) {
    nfCache.set(key, new Intl.NumberFormat(intlLocale(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  }
  return nfCache.get(key);
}

/* Format an integer amount of smallest units without going through floats. */
function formatScaled(units, decimals, lang) {
  const neg = units < 0;
  const abs = Math.abs(units);
  const scale = 10 ** decimals;
  const whole = Math.floor(abs / scale);
  const frac = abs % scale;
  // Intl gives the locale's grouping and decimal symbols; the fraction digits are swapped in exactly.
  const parts = nf(lang, decimals).formatToParts(whole);
  let out = '';
  for (const p of parts) {
    if (p.type === 'fraction') out += String(frac).padStart(decimals, '0');
    else if (p.type !== 'minusSign') out += p.value;
  }
  return (neg ? '-' : '') + out;
}

export function fmtCredits(hundredths, lang) { return formatScaled(hundredths, 2, lang); }
export function fmtZvc(units, lang) { return formatScaled(units, ZVC_DECIMALS, lang); }
export function fmtPercent(value, lang, digits = 1) {
  return new Intl.NumberFormat(intlLocale(lang), { style: 'percent', maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

/* ---------- Parsing typed amounts ("12.5", "12,50", "1 250,00") ---------- */
function parseScaled(input, decimals, max) {
  let s = String(input ?? '').trim().replace(/[\s\u00a0\u202f']/g, '');
  if (s === '') return { ok: false, error: 'amount_empty' };
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let intPart = s, fracPart = '';
  if (lastSep !== -1) {
    intPart = s.slice(0, lastSep).replace(/[.,]/g, '');
    fracPart = s.slice(lastSep + 1);
  }
  if (intPart === '') intPart = '0';
  if (!/^\d+$/.test(intPart) || !/^\d*$/.test(fracPart)) return { ok: false, error: 'amount_invalid' };
  if (fracPart.length > decimals) return { ok: false, error: decimals === 2 ? 'amount_decimals' : 'amount_decimals_zvc' };
  if (intPart.length > 12) return { ok: false, error: 'amount_too_large' };
  const value = parseInt(intPart, 10) * 10 ** decimals + parseInt((fracPart || '0').padEnd(decimals, '0'), 10);
  if (value <= 0) return { ok: false, error: 'amount_zero' };
  if (max && value > max) return { ok: false, error: 'amount_too_large' };
  return { ok: true, value };
}
export function parseCredits(input) { return parseScaled(input, 2, MAX_AMOUNT); }
export function parseZvc(input) { return parseScaled(input, ZVC_DECIMALS, 1e12); }

/* Plain editable string for prefilling inputs (no grouping). */
export function plainCredits(hundredths, lang) {
  const s = (Math.floor(hundredths / CREDIT_SCALE)) + '.' + String(hundredths % CREDIT_SCALE).padStart(2, '0');
  return lang === 'fr' ? s.replace('.', ',') : s;
}
export function plainZvc(units, lang) {
  const s = Math.floor(units / ZVC_SCALE) + '.' + String(units % ZVC_SCALE).padStart(ZVC_DECIMALS, '0');
  return lang === 'fr' ? s.replace('.', ',') : s;
}

/* ---------- Phone numbers (fictional North American format) ---------- */
export function phoneDigits(input) {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return d;
}
export function normalizePhone(input) {
  const d = phoneDigits(input);
  return d.length === 10 ? d : null;
}
export function formatPhone(d) { return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d; }
export function maskPhone(d) { return d && d.length === 10 ? `${d.slice(0, 3)}-•••-${d.slice(6)}` : ''; }

/* ---------- Vaultcoin quotes (single rounding rule: round down) ---------- */
export function computeQuote(side, input, rate, now) {
  if (!Number.isInteger(input) || input <= 0) return { ok: false, error: 'amount_zero' };
  let fee, output, gross;
  if (side === 'buy') {
    fee = Math.floor(input * EXCHANGE_FEE_BPS / 10000);
    const net = input - fee;
    output = Math.floor(net * ZVC_SCALE / rate);       // ZVC units
    gross = net;
  } else {
    gross = Math.floor(input * rate / ZVC_SCALE);       // credits before fee
    fee = Math.floor(gross * EXCHANGE_FEE_BPS / 10000);
    output = gross - fee;                               // credits
  }
  if (output <= 0) return { ok: false, error: 'zero_output' };
  return {
    ok: true,
    quote: {
      id: 'q_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 8),
      side, input, rate, fee, gross, output,
      createdAt: now, expiresAt: now + QUOTE_TTL_MS
    }
  };
}
