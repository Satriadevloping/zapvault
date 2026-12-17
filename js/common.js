/* ==================================================================
   SHARED VIEW PIECES  -  amounts, transaction labels, page headers
   ================================================================== */
import { getState, cardById } from './store.js';
import { t } from './i18n.js';
import { fmtCredits, fmtZvc, intlLocale, MASK, maskPhone } from './money.js';
import { h, icon } from './ui.js';

export const lang = () => getState().prefs.locale;
export const hidden = () => getState().prefs.hideBalances;

/* "1,248.50" (or the mask when Hide Balances is on) */
export function creditsStr(v, { sign = '', reveal = false } = {}) {
  if (hidden() && !reveal) return MASK;
  return sign + fmtCredits(v, lang());
}
export function zvcStr(v, { sign = '', reveal = false } = {}) {
  if (hidden() && !reveal) return MASK;
  return sign + fmtZvc(v, lang());
}
/* Amount + unit as an element. unit: 'ZC' | 'ZVC' */
export function amountEl(v, { unit = 'ZC', sign = '', cls = '', reveal = false } = {}) {
  const isHidden = hidden() && !reveal;
  const num = unit === 'ZVC' ? zvcStr(v, { sign, reveal }) : creditsStr(v, { sign, reveal });
  const unitLabel = unit === 'ZVC' ? 'ZVC' : t('unit_credits');
  return h('span', { class: `amount ${cls}`, 'aria-label': isHidden ? `${t('hidden_amount')} ${unitLabel}` : null },
    h('span', { class: 'num', 'aria-hidden': isHidden ? 'true' : null }, num), ' ', h('span', { class: 'unit' }, unitLabel));
}
export const creditsText = (v, opts) => `${creditsStr(v, opts)} ${t('unit_credits')}`;
export const zvcText = (v, opts) => `${zvcStr(v, opts)} ZVC`;

export function dateTime(ts, style = 'full') {
  const opt = style === 'date' ? { month: 'short', day: 'numeric' }
    : style === 'time' ? { hour: 'numeric', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  return new Intl.DateTimeFormat(intlLocale(lang()), opt).format(new Date(ts));
}
export function shortDate(ts) {
  const d = new Date(ts), now = new Date();
  const same = d.toDateString() === now.toDateString();
  return same ? dateTime(ts, 'time') : `${dateTime(ts, 'date')}, ${dateTime(ts, 'time')}`;
}

/* ---------- Transactions ---------- */
export const TYPE_ICON = { topup: 'add', send: 'send', request: 'request', purchase: 'card', vault_in: 'vault', vault_out: 'vault', exchange_buy: 'coin', exchange_sell: 'coin' };
export function partyName(tx) {
  if (!tx.party) return '';
  if (tx.party.kind === 'system') return tx.party.id === 'welcome' ? t('party_welcome') : tx.party.id === 'zvc' ? 'Vaultcoin' : t('party_topup');
  return tx.party.name;
}
export function txTitle(tx) {
  const n = partyName(tx);
  switch (tx.type) {
    case 'topup': return tx.party.id === 'welcome' ? t('title_welcome') : t('title_topup');
    case 'send': return t('title_send', { name: n });
    case 'request': return t('title_request', { name: n });
    case 'purchase': return n;
    case 'vault_in': return t('title_vault_in', { name: n });
    case 'vault_out': return t('title_vault_out', { name: n });
    case 'exchange_buy': return t('title_buy');
    case 'exchange_sell': return t('title_sell');
  }
  return tx.type;
}
/* Main signed amount for lists: { value, unit, sign } */
export function primaryAmount(tx) {
  const done = tx.status === 'completed';
  const pending = tx.status === 'pending';
  const live = done || pending;
  switch (tx.type) {
    case 'topup': case 'request': case 'vault_out': return { value: tx.amount, unit: 'ZC', sign: live ? '+' : '' };
    case 'send': case 'purchase': case 'vault_in': return { value: tx.amount, unit: 'ZC', sign: live ? '-' : '' };
    case 'exchange_buy': return { value: tx.zvc, unit: 'ZVC', sign: '+' };
    case 'exchange_sell': return { value: tx.amount, unit: 'ZC', sign: '+' };
  }
  return { value: tx.amount, unit: 'ZC', sign: '' };
}
export function secondaryAmount(tx) {
  if (tx.type === 'exchange_buy') return { value: tx.amount, unit: 'ZC', sign: '-' };
  if (tx.type === 'exchange_sell') return { value: tx.zvc, unit: 'ZVC', sign: '-' };
  return null;
}
export function statusBadge(status) {
  const ic = { pending: 'clock', completed: 'check', declined: 'x', cancelled: 'x' }[status];
  return h('span', { class: `badge badge-${status}` }, icon(ic, 'ico ico-sm'), t('status_' + status));
}
export function effectText(tx) {
  const c = (v) => creditsText(v);
  const z = (v) => zvcText(v);
  if (tx.status === 'declined' || tx.status === 'cancelled') {
    return tx.type === 'send' ? t('effect_hold_released', { amount: c(tx.amount) }) : t('effect_none');
  }
  switch (tx.type) {
    case 'topup': return t('effect_added', { amount: c(tx.amount) });
    case 'send': return tx.status === 'pending' ? t('effect_hold', { amount: c(tx.amount) }) : t('effect_deducted', { amount: c(tx.amount) });
    case 'request': return tx.status === 'pending' ? t('effect_request_pending') : t('effect_added', { amount: c(tx.amount) });
    case 'purchase': return t('effect_deducted', { amount: c(tx.amount) });
    case 'vault_in': return t('effect_vault_in', { amount: c(tx.amount), name: tx.party.name });
    case 'vault_out': return t('effect_vault_out', { amount: c(tx.amount), name: tx.party.name });
    case 'exchange_buy': return t('effect_buy', { credits: c(tx.amount), zvc: z(tx.zvc) });
    case 'exchange_sell': return t('effect_sell', { credits: c(tx.amount), zvc: z(tx.zvc) });
  }
  return '';
}
export function cardLabel(cardId) {
  const c = cardById(cardId); if (!c) return '';
  const nick = getState().cards.items[cardId].nickname;
  return nick ? `${c.name} (${nick})` : c.name;
}
export { maskPhone };

/* ---------- Layout bits ---------- */
export function pageHead(title, { back, sub } = {}) {
  return h('header', { class: 'page-head' },
    back ? h('a', { class: 'back-link', href: back }, icon('back'), h('span', {}, t('back'))) : null,
    h('h1', { tabindex: '-1', class: 'page-title' }, title),
    sub ? h('p', { class: 'page-sub' }, sub) : null);
}
export function field({ id, label, input, hint, error, suffix }) {
  return h('div', { class: 'field' },
    h('label', { for: id }, label),
    h('div', { class: suffix ? 'input-wrap has-suffix' : 'input-wrap' }, input, suffix ? h('span', { class: 'suffix', 'aria-hidden': 'true' }, suffix) : null),
    hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null,
    h('p', { class: 'error', id: `${id}-error`, role: 'alert' }, error || ''));
}
export function newOpKey(prefix) { return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`; }
