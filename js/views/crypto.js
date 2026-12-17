/* ==================================================================
   CRYPTO CORNER  -  Vaultcoin (ZVC) chart, holdings, exchange
   ================================================================== */
import { getState, transact, spendable, opExchange } from '../store.js';
import { ZVC_CURRENT_RATE, ZVC_SCALE, EXCHANGE_FEE_BPS } from '../config.js';
import { t } from '../i18n.js';
import { h, icon, toast } from '../ui.js';
import { pageHead, amountEl, creditsText, zvcText, dateTime, lang } from '../common.js';
import { parseCredits, parseZvc, computeQuote, fmtCredits, fmtPercent, plainCredits, plainZvc } from '../money.js';
import { getSeries, summarize, renderChart } from '../chart.js';
import { navigate } from '../router.js';

const ex = { side: 'buy', amountText: '', quote: null, busy: false };
let period = '1W';
let timer = null;

const rateStr = (v) => fmtCredits(v, lang());

function chartPanel() {
  const pts = getSeries(period);
  const sum = summarize(pts);
  const stamp = (p) => (period === '1M' ? dateTime(p.t, 'date') : `${dateTime(p.t, 'date')}, ${dateTime(p.t, 'time')}`);
  const describe = (p) => t('chart_point', { when: stamp(p), rate: rateStr(p.v) });
  const readout = h('p', { class: 'readout num', id: 'chart-readout' });
  const chart = renderChart(pts, { label: t('chart_label', { period: t('period_' + period) }), describe,
    onSelect: (i) => { readout.textContent = describe(pts[i]); } });
  const summary = t('chart_summary', {
    period: t('period_' + period), from: rateStr(sum.first), to: rateStr(sum.last),
    change: (sum.change >= 0 ? '+' : '') + fmtPercent(sum.change, lang()),
    high: rateStr(sum.hi.v), low: rateStr(sum.lo.v) });
  return h('section', { class: 'panel chart-panel', 'aria-labelledby': 'chart-title' },
    h('div', { class: 'panel-head' }, h('h2', { id: 'chart-title' }, t('rate_history')),
      h('div', { class: 'seg-buttons', role: 'group', 'aria-label': t('period') },
        ['1D', '1W', '1M'].map((p) => h('button', { type: 'button', 'aria-pressed': String(p === period), 'aria-label': t('period_' + p),
          onclick: () => { period = p; const el = document.querySelector('.chart-panel'); el.replaceWith(chartPanel()); document.querySelector(`.seg-buttons [aria-label="${t('period_' + p)}"]`).focus(); } }, p)))),
    readout, chart,
    h('p', { class: 'hint small' }, t('chart_help')),
    h('p', { class: 'chart-summary' }, summary));
}

function quoteBox() {
  const q = ex.quote;
  const row = (k, v, cls) => h('div', { class: `dl-row ${cls || ''}` }, h('dt', {}, k), h('dd', {}, v));
  const exp = h('span', { class: 'num' });
  const confirmBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, t('confirm_exchange'));
  const err = h('p', { class: 'error', role: 'alert' });
  clearInterval(timer);
  const tick = () => {
    if (!exp.isConnected && timer) { clearInterval(timer); return; }
    const left = Math.max(0, Math.ceil((q.expiresAt - Date.now()) / 1000));
    exp.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left === 0) { confirmBtn.disabled = true; err.textContent = t('err_quote_expired'); clearInterval(timer); }
  };
  timer = setInterval(tick, 1000);
  confirmBtn.addEventListener('click', () => {
    if (ex.busy) return;
    ex.busy = true; confirmBtn.disabled = true;
    const res = transact((d) => opExchange(d, { quote: q }));
    ex.busy = false;
    if (!res.ok) { err.textContent = t('err_' + res.code); if (res.code !== 'quote_expired') confirmBtn.disabled = false; return; }
    ex.quote = null; ex.amountText = '';
    clearInterval(timer);
    toast(res.duplicate ? t('already_settled') : t('toast_exchanged'));
    navigate(`#/activity/${res.txId}`);
  });
  const buy = q.side === 'buy';
  const node = h('section', { class: 'quote stack', 'aria-labelledby': 'quote-title' },
    h('h3', { id: 'quote-title', tabindex: '-1' }, t('quote_title')),
    h('dl', { class: 'dl' },
      row(t('q_you_pay'), buy ? creditsText(q.input, { reveal: true }) : zvcText(q.input, { reveal: true })),
      buy ? null : row(t('q_gross'), creditsText(q.gross, { reveal: true })),
      row(t('q_fee_pct', { pct: fmtPercent(EXCHANGE_FEE_BPS / 10000, lang(), 2) }), creditsText(q.fee, { reveal: true })),
      row(t('q_rate'), t('rate_value', { rate: rateStr(q.rate) })),
      row(t('q_rounding'), buy ? t('round_zvc') : t('round_credits')),
      row(t('q_receive'), h('strong', {}, buy ? zvcText(q.output, { reveal: true }) : creditsText(q.output, { reveal: true })), 'total'),
      row(t('q_expires'), exp)),
    err,
    h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { ex.quote = null; clearInterval(timer); rerenderExchange(); } }, t('cancel')), confirmBtn));
  tick();
  return node;
}

function exchangePanel() {
  const s = getState();
  const buy = ex.side === 'buy';
  const err = h('p', { class: 'error', id: 'ex-error', role: 'alert' });
  const avail = buy ? spendable(s) : s.zvc;
  const input = h('input', { id: 'ex-amount', inputmode: 'decimal', autocomplete: 'off', placeholder: buy ? '0.00' : '0.0000', value: ex.amountText,
    'aria-describedby': 'ex-hint ex-error', oninput: (e) => { ex.amountText = e.target.value; err.textContent = ''; if (ex.quote) { ex.quote = null; clearInterval(timer); const qb = document.querySelector('.quote'); if (qb) qb.remove(); } } });
  return h('section', { class: 'panel exchange', 'aria-labelledby': 'ex-title' },
    h('h2', { id: 'ex-title' }, t('exchange')),
    h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const p = buy ? parseCredits(ex.amountText) : parseZvc(ex.amountText);
      let code = p.ok ? null : p.error;
      if (!code && p.value > (buy ? spendable(getState()) : getState().zvc)) code = buy ? 'insufficient' : 'zvc_insufficient';
      let q = null;
      if (!code) { const r = computeQuote(ex.side, p.value, ZVC_CURRENT_RATE, Date.now()); if (r.ok) q = r.quote; else code = r.error; }
      if (code) { err.textContent = t('err_' + code); input.focus(); return; }
      ex.quote = q;
      rerenderExchange();
      const qt = document.getElementById('quote-title'); if (qt) qt.focus();
    } },
      h('fieldset', { class: 'segmented' }, h('legend', { class: 'sr-only' }, t('exchange_direction')),
        [['buy', t('buy_zvc')], ['sell', t('sell_zvc')]].map(([v, l]) => h('label', {},
          h('input', { type: 'radio', name: 'side', value: v, checked: ex.side === v, onchange: () => { ex.side = v; ex.amountText = ''; ex.quote = null; rerenderExchange(); } }), h('span', {}, l)))),
      h('div', { class: 'field' }, h('label', { for: 'ex-amount' }, buy ? t('ex_pay_credits') : t('ex_sell_zvc')),
        h('div', { class: 'input-row' },
          h('div', { class: 'input-wrap has-suffix' }, input, h('span', { class: 'suffix', 'aria-hidden': 'true' }, buy ? t('unit_credits') : 'ZVC')),
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { ex.amountText = buy ? plainCredits(avail, lang()) : plainZvc(avail, lang()); input.value = ex.amountText; err.textContent = ''; } }, t('max'))),
        h('p', { class: 'hint', id: 'ex-hint' }, buy ? t('available', { amount: creditsText(avail, { reveal: true }) }) : t('available', { amount: zvcText(avail, { reveal: true }) })),
        err),
      h('button', { type: 'submit', class: 'btn btn-secondary btn-block' }, t('review_quote'))),
    ex.quote ? quoteBox() : null);
}
function rerenderExchange() {
  const el = document.querySelector('.exchange');
  if (el) el.replaceWith(exchangePanel());
}

export function viewCrypto() {
  const s = getState();
  const value = Math.floor(s.zvc * ZVC_CURRENT_RATE / ZVC_SCALE);
  return h('div', { class: 'page crypto-page' },
    pageHead(t('nav_crypto')),
    h('div', { class: 'crypto-grid' },
      h('section', { class: 'panel coin-hero', 'aria-labelledby': 'zvc-title' },
        h('img', { class: 'coin-art', src: 'assets/vaultcoin.webp', alt: t('coin_alt'), width: '512', height: '502' }),
        h('div', { class: 'coin-text' },
          h('h2', { id: 'zvc-title' }, t('zvc_name')),
          h('p', { class: 'label' }, t('current_rate')),
          h('p', { class: 'mid-amount num' }, rateStr(ZVC_CURRENT_RATE), ' ', h('span', { class: 'unit' }, t('per_zvc'))),
          h('p', { class: 'label' }, t('your_holdings')),
          h('p', { class: 'mid-amount' }, amountEl(s.zvc, { unit: 'ZVC' })),
          h('p', { class: 'hint' }, '≈ ', creditsText(value)),
          h('p', { class: 'hint small' }, t('no_cash_value')))),
      chartPanel(),
      exchangePanel()));
}
