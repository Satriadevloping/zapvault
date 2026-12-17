/* ==================================================================
   ACTIVITY  -  list, filters, detail + simulated outcomes
   ================================================================== */
import { getState, transact, findTx, opSettle } from '../store.js';
import { CARDS } from '../config.js';
import { t } from '../i18n.js';
import { h, icon, toast } from '../ui.js';
import { pageHead, txTitle, primaryAmount, secondaryAmount, amountEl, statusBadge, shortDate, dateTime,
         effectText, cardLabel, partyName, maskPhone, creditsText, zvcText, lang } from '../common.js';
import { fmtCredits } from '../money.js';

const filters = { q: '', type: 'all', status: 'all', card: 'all' };
const TYPE_GROUPS = { send: ['send'], request: ['request'], topup: ['topup'], purchase: ['purchase'],
  vault: ['vault_in', 'vault_out'], exchange: ['exchange_buy', 'exchange_sell'] };

export function txRow(tx) {
  const p = primaryAmount(tx), s2 = secondaryAmount(tx);
  const muted = tx.status === 'declined' || tx.status === 'cancelled';
  return h('li', {},
    h('a', { class: `tx-row ${muted ? 'is-muted' : ''}`, href: `#/activity/${tx.id}` },
      h('span', { class: `tx-ico t-${tx.type}` }, icon(tx.status === 'pending' ? 'clock' : ({ topup: 'add', send: 'send', request: 'request', purchase: 'card', vault_in: 'vault', vault_out: 'vault', exchange_buy: 'coin', exchange_sell: 'coin' })[tx.type])),
      h('span', { class: 'tx-main' },
        h('span', { class: 'tx-title' }, txTitle(tx)),
        h('span', { class: 'tx-meta' }, shortDate(tx.createdAt), tx.cardId ? ` · ${cardLabel(tx.cardId)}` : '', ' ', statusBadge(tx.status))),
      h('span', { class: 'tx-amt' },
        amountEl(p.value, { unit: p.unit, sign: p.sign, cls: p.sign === '+' && !muted ? 'pos' : '' }),
        s2 ? amountEl(s2.value, { unit: s2.unit, sign: s2.sign, cls: 'sub' }) : null)));
}

function matches(tx) {
  if (filters.type !== 'all' && !TYPE_GROUPS[filters.type].includes(tx.type)) return false;
  if (filters.status !== 'all' && tx.status !== filters.status) return false;
  if (filters.card !== 'all' && tx.cardId !== filters.card) return false;
  const q = filters.q.trim().toLocaleLowerCase();
  if (q) {
    const hay = [txTitle(tx), partyName(tx), tx.note, t('status_' + tx.status), tx.cardId ? cardLabel(tx.cardId) : ''].join(' ').toLocaleLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}
const anyFilter = () => filters.q || filters.type !== 'all' || filters.status !== 'all' || filters.card !== 'all';

function monthTotals(s) {
  const now = new Date(); let income = 0, spending = 0;
  for (const tx of s.tx) {
    const d = new Date(tx.createdAt);
    if (tx.status !== 'completed' || d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) continue;
    if (tx.type === 'topup' || tx.type === 'request') income += tx.amount;
    if (tx.type === 'send' || tx.type === 'purchase') spending += tx.amount;
  }
  return { income, spending };
}

export function viewActivity(route) {
  const s = getState();
  if (route.query.has('card')) { Object.assign(filters, { q: '', type: 'all', status: 'all', card: route.query.get('card') }); }
  if (route.query.has('status')) { filters.status = route.query.get('status'); }
  const listBox = h('div', { class: 'tx-list-box', 'aria-live': 'polite' });
  const clearBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
    Object.assign(filters, { q: '', type: 'all', status: 'all', card: 'all' });
    form.querySelectorAll('select').forEach((sel) => { sel.value = 'all'; });
    form.querySelector('#q').value = '';
    if (location.hash.includes('?')) history.replaceState(null, '', '#/activity');
    update();
  } }, t('clear_filters'));

  function update() {
    const rows = getState().tx.filter(matches).sort((a, b) => b.createdAt - a.createdAt);
    clearBtn.disabled = !anyFilter();
    listBox.replaceChildren(
      h('p', { class: 'count' }, t(rows.length === 1 ? 'results_count_one' : 'results_count', { n: rows.length })),
      rows.length ? h('ul', { class: 'tx-list' }, rows.map(txRow))
        : h('div', { class: 'empty' }, icon('search', 'ico ico-lg'),
            h('p', {}, anyFilter() ? t('empty_filtered') : t('empty_activity')),
            anyFilter() ? h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => clearBtn.click() }, t('clear_filters')) : null));
  }
  const sel = (id, label, options) => h('div', { class: 'field field-inline' },
    h('label', { for: id }, label),
    h('select', { id, onchange: (e) => { filters[id.replace('f-', '')] = e.target.value; update(); } },
      options.map(([v, l]) => h('option', { value: v, selected: filters[id.replace('f-', '')] === v }, l))));

  const form = h('form', { class: 'filters panel', role: 'search', onsubmit: (e) => e.preventDefault() },
    h('div', { class: 'field search-field' },
      h('label', { for: 'q', class: 'sr-only' }, t('search_label')),
      h('div', { class: 'input-wrap has-icon' }, icon('search'),
        h('input', { id: 'q', type: 'search', placeholder: t('search_placeholder'), value: filters.q, autocomplete: 'off',
          oninput: (e) => { filters.q = e.target.value; update(); } }))),
    h('div', { class: 'filter-row' },
      sel('f-type', t('filter_type'), [['all', t('all')], ['send', t('type_send')], ['request', t('type_request')], ['topup', t('type_topup')], ['purchase', t('type_purchase')], ['vault', t('type_vault')], ['exchange', t('type_exchange')]]),
      sel('f-status', t('filter_status'), [['all', t('all')], ['pending', t('status_pending')], ['completed', t('status_completed')], ['cancelled', t('status_cancelled')], ['declined', t('status_declined')]]),
      sel('f-card', t('filter_card'), [['all', t('all_cards')], ...CARDS.map((c) => [c.id, c.name])])),
    clearBtn);

  const m = monthTotals(s);
  update();
  return h('div', { class: 'page' },
    pageHead(t('nav_activity')),
    h('section', { class: 'panel month', 'aria-label': t('this_month') },
      h('div', {}, h('p', { class: 'label' }, t('income_month')), amountEl(m.income, { cls: 'pos' })),
      h('div', {}, h('p', { class: 'label' }, t('spending_month')), amountEl(m.spending)),
      h('p', { class: 'hint full' }, t('month_note'))),
    form, listBox);
}

export function viewTxDetail(route) {
  const s = getState();
  const tx = findTx(s, route.parts[1]);
  if (!tx) return h('div', { class: 'page' }, pageHead(t('not_found'), { back: '#/activity' }), h('p', {}, t('not_found_body')));
  const p = primaryAmount(tx), s2 = secondaryAmount(tx);
  const row = (k, v) => (v === null || v === undefined || v === '') ? null : h('div', { class: 'dl-row' }, h('dt', {}, k), h('dd', {}, v));
  const unitsText = tx.type.startsWith('exchange') ? `${t('unit_credits')} + ZVC` : t('unit_credits');

  let actions = null;
  if (tx.status === 'pending') {
    const act = (outcome, okMsg) => (e) => {
      actionsBox.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      const res = transact((d) => opSettle(d, { txId: tx.id, outcome }));
      toast(res.ok && !res.already ? okMsg : t('already_settled'));
    };
    const isSend = tx.type === 'send';
    const actionsBox = h('div', { class: 'stack' },
      h('p', { class: 'hint' }, isSend ? t('pending_send_help', { amount: creditsText(tx.amount) }) : t('pending_request_help', { name: tx.party.name })),
      h('div', { class: 'row-actions wrap' },
        isSend
          ? [h('button', { type: 'button', class: 'btn btn-primary', onclick: act('completed', t('toast_send_done')) }, t('sim_deliver')),
             h('button', { type: 'button', class: 'btn btn-secondary', onclick: act('declined', t('toast_send_declined')) }, t('sim_decline_send')),
             h('button', { type: 'button', class: 'btn btn-ghost', onclick: act('cancelled', t('toast_send_cancelled')) }, t('cancel_send'))]
          : [h('button', { type: 'button', class: 'btn btn-primary', onclick: act('completed', t('toast_request_done')) }, t('sim_accept')),
             h('button', { type: 'button', class: 'btn btn-secondary', onclick: act('declined', t('toast_request_declined')) }, t('sim_decline_request')),
             h('button', { type: 'button', class: 'btn btn-ghost', onclick: act('cancelled', t('toast_request_cancelled')) }, t('cancel_request'))]),
      h('p', { class: 'hint small' }, t('sim_note')));
    actions = h('section', { class: 'panel', 'aria-label': t('pending_actions') }, h('h2', {}, t('pending_actions')), actionsBox);
  }

  const reasonText = tx.reason ? t('reason_' + tx.reason) : null;
  return h('div', { class: 'page narrow' },
    pageHead(txTitle(tx), { back: '#/activity' }),
    h('section', { class: 'panel detail-hero' },
      h('span', { class: `tx-ico big t-${tx.type}` }, icon(tx.status === 'pending' ? 'clock' : (tx.type.startsWith('exchange') ? 'coin' : tx.type === 'purchase' ? 'card' : tx.type.startsWith('vault') ? 'vault' : tx.type === 'topup' ? 'add' : tx.type))),
      h('p', { class: 'detail-amount' }, amountEl(p.value, { unit: p.unit, sign: p.sign, cls: p.sign === '+' ? 'pos' : '' })),
      s2 ? h('p', { class: 'detail-sub' }, amountEl(s2.value, { unit: s2.unit, sign: s2.sign })) : null,
      statusBadge(tx.status),
      reasonText ? h('p', { class: 'reason', role: 'note' }, reasonText) : null),
    actions,
    h('section', { class: 'panel' },
      h('dl', { class: 'dl' },
        row(t('d_type'), t('type_' + tx.type)),
        row(t('d_status'), t('status_' + tx.status)),
        row(t('d_amount'), tx.type.startsWith('exchange') ? null : creditsText(tx.amount)),
        tx.type.startsWith('exchange') ? [
          row(tx.type === 'exchange_buy' ? t('d_paid') : t('d_received'), creditsText(tx.amount)),
          row(tx.type === 'exchange_buy' ? t('d_received') : t('d_sold'), zvcText(tx.zvc)),
          row(t('q_fee'), creditsText(tx.fee)),
          row(t('q_rate'), t('rate_value', { rate: fmtCredits(tx.rate, lang()) }))] : null,
        row(t('d_units'), unitsText),
        row(t('d_created'), dateTime(tx.createdAt)),
        tx.updatedAt !== tx.createdAt ? row(t('d_updated'), dateTime(tx.updatedAt)) : null,
        row(tx.party && tx.party.kind === 'merchant' ? t('d_merchant') : tx.party && tx.party.kind === 'contact' ? t('d_contact') : tx.party && tx.party.kind === 'goal' ? t('d_goal') : t('d_source'), partyName(tx)),
        tx.party && tx.party.phone ? row(t('d_phone'), maskPhone(tx.party.phone)) : null,
        tx.cardId ? row(t('d_card'), cardLabel(tx.cardId)) : null,
        tx.note ? row(t('d_note'), tx.note) : null,
        reasonText ? row(t('d_reason'), reasonText) : null,
        row(t('d_effect'), effectText(tx)),
        row(t('d_id'), h('code', {}, tx.id)))),
    h('p', {}, h('a', { class: 'btn btn-ghost', href: '#/activity' }, t('back_to_activity'))));
}
