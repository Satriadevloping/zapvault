/* ==================================================================
   SEND / REQUEST / ADD CREDITS
   Steps live in the URL (#/send, #/send/amount, #/send/review) so
   Back works. A confirm uses a one-time key, so repeat clicks or a
   reload can never create a second transfer.
   ================================================================== */
import { getState, transact, spendable, contactById, opCreateSend, opCreateRequest, opTopUp } from '../store.js';
import { CONTACTS, TOPUPS, NOTE_MAX } from '../config.js';
import { t } from '../i18n.js';
import { h, icon, toast } from '../ui.js';
import { pageHead, creditsText, newOpKey } from '../common.js';
import { parseCredits, phoneDigits, normalizePhone, formatPhone, maskPhone } from '../money.js';
import { navigate } from '../router.js';

const blank = (kind) => ({ kind, phone: '', contactId: null, amountText: '', amount: null, note: '', opKey: null });
const flows = { send: blank('send'), request: blank('request') };
let addFlow = { amount: null, opKey: null };
export function resetFlows(keep) {
  if (keep !== 'send') flows.send = blank('send');
  if (keep !== 'request') flows.request = blank('request');
  if (keep !== 'add') addFlow = { amount: null, opKey: null };
}

function lookup(phoneText) {
  const d = phoneDigits(phoneText);
  if (!d) return { state: 'empty' };
  if (d.length < 10) return { state: 'short' };
  const n = normalizePhone(phoneText);
  if (!n) return { state: 'long' };
  const c = CONTACTS.find((x) => x.phone === n);
  return c ? { state: 'match', contact: c } : { state: 'nomatch', digits: n };
}

function stepLabel(n) { return h('p', { class: 'step' }, t('step_of', { n, total: 3 })); }

/* ---------- Step 1: recipient ---------- */
function recipientStep(kind) {
  const f = flows[kind];
  const result = h('div', { class: 'lookup', id: 'lookup', 'aria-live': 'polite' });
  const cont = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, t('continue'));
  function update() {
    const r = lookup(f.phone);
    cont.disabled = r.state !== 'match';
    if (r.state === 'match') {
      result.className = 'lookup ok';
      result.replaceChildren(icon('check'), h('span', {}, h('strong', {}, r.contact.name), h('span', { class: 'muted' }, ` · ${maskPhone(r.contact.phone)}`)));
    } else if (r.state === 'nomatch') {
      result.className = 'lookup bad';
      result.replaceChildren(icon('x'), h('span', {}, h('strong', {}, t('no_contact')), h('span', { class: 'muted block' }, t('no_contact_help', { phone: formatPhone(r.digits) }))));
    } else {
      result.className = 'lookup';
      result.replaceChildren(h('span', { class: 'muted' }, r.state === 'long' ? t('phone_too_long') : r.state === 'short' ? t('phone_keep_typing') : t('phone_hint')));
    }
  }
  const input = h('input', { id: 'phone', type: 'tel', inputmode: 'tel', autocomplete: 'off', placeholder: '514-555-0136',
    value: f.phone, 'aria-describedby': 'lookup', oninput: (e) => { f.phone = e.target.value; f.contactId = null; update(); } });
  const form = h('form', { class: 'panel stack', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    const r = lookup(f.phone);
    if (r.state === 'match') { f.contactId = r.contact.id; navigate(`#/${kind}/amount`); }
  } },
    h('div', { class: 'field' }, h('label', { for: 'phone' }, t('phone_label')), h('div', { class: 'input-wrap has-icon' }, icon('phone'), input)),
    result, cont);
  update();
  return h('div', { class: 'page narrow' },
    pageHead(t(kind === 'send' ? 'send_title' : 'request_title'), { back: '#/home' }),
    stepLabel(1), form,
    h('section', { class: 'panel', 'aria-labelledby': 'contacts-title' },
      h('h2', { id: 'contacts-title' }, t('contacts')),
      h('ul', { class: 'contact-list' }, CONTACTS.map((c) => h('li', {},
        h('button', { type: 'button', class: 'contact', onclick: () => { f.contactId = c.id; f.phone = formatPhone(c.phone); navigate(`#/${kind}/amount`); } },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, c.name.split(' ').map((x) => x[0]).join('')),
          h('span', { class: 'contact-text' }, h('strong', {}, c.name), h('span', { class: 'muted' }, maskPhone(c.phone))),
          icon('chevron')))))));
}

function recipientChip(kind, c) {
  return h('div', { class: 'chip-row' },
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, c.name.split(' ').map((x) => x[0]).join('')),
    h('span', { class: 'contact-text' }, h('span', { class: 'muted small' }, t(kind === 'send' ? 'to' : 'from')), h('strong', {}, c.name), h('span', { class: 'muted' }, maskPhone(c.phone))),
    h('a', { href: `#/${kind}`, class: 'link' }, t('change')));
}

/* ---------- Step 2: amount + note ---------- */
function amountStep(kind) {
  const f = flows[kind];
  const c = contactById(f.contactId);
  if (!c) { navigate(`#/${kind}`, { replace: true }); return h('div'); }
  const s = getState();
  const err = h('p', { class: 'error', id: 'amount-error', role: 'alert' });
  const amount = h('input', { id: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: f.amountText,
    'aria-describedby': 'amount-hint amount-error', oninput: (e) => { f.amountText = e.target.value; err.textContent = ''; amount.removeAttribute('aria-invalid'); } });
  const note = h('input', { id: 'note', maxlength: String(NOTE_MAX), autocomplete: 'off', value: f.note, placeholder: t('note_placeholder'),
    oninput: (e) => { f.note = e.target.value; } });
  const form = h('form', { class: 'panel stack', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    const p = parseCredits(f.amountText);
    let code = p.ok ? null : p.error;
    if (!code && kind === 'send' && p.value > spendable(getState())) code = 'insufficient';
    if (code) { err.textContent = t('err_' + code); amount.setAttribute('aria-invalid', 'true'); amount.focus(); return; }
    f.amount = p.value; f.opKey = newOpKey(kind);
    navigate(`#/${kind}/review`);
  } },
    recipientChip(kind, c),
    h('div', { class: 'field' }, h('label', { for: 'amount' }, t('amount_label')),
      h('div', { class: 'input-wrap has-suffix' }, amount, h('span', { class: 'suffix', 'aria-hidden': 'true' }, t('unit_credits'))),
      h('p', { class: 'hint', id: 'amount-hint' }, kind === 'send' ? t('available', { amount: creditsText(spendable(s), { reveal: true }) }) : t('request_hint')),
      err),
    h('div', { class: 'field' }, h('label', { for: 'note' }, t('note_label')), h('div', { class: 'input-wrap' }, note)),
    h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, t('review')));
  return h('div', { class: 'page narrow' }, pageHead(t(kind === 'send' ? 'send_title' : 'request_title'), { back: `#/${kind}` }), stepLabel(2), form);
}

/* ---------- Step 3: review + confirm ---------- */
function reviewStep(kind) {
  const f = flows[kind];
  const c = contactById(f.contactId);
  if (!c || !f.amount || !f.opKey) { navigate(`#/${kind}`, { replace: true }); return h('div'); }
  const s = getState();
  const err = h('p', { class: 'error', role: 'alert' });
  const row = (k, v) => h('div', { class: 'dl-row' }, h('dt', {}, k), h('dd', {}, v));
  const btn = h('button', { type: 'button', class: 'btn btn-primary btn-block', onclick: () => {
    btn.disabled = true;
    const op = kind === 'send' ? opCreateSend : opCreateRequest;
    const res = transact((d) => op(d, { contactId: c.id, amount: f.amount, note: f.note, opKey: f.opKey }));
    if (!res.ok) { err.textContent = t('err_' + res.code); btn.disabled = false; return; }
    resetFlows();
    toast(kind === 'send' ? t('toast_send_created') : t('toast_request_created'));
    navigate(`#/activity/${res.txId}`, { replace: true });
  } }, kind === 'send' ? t('confirm_send') : t('create_request'));
  return h('div', { class: 'page narrow' },
    pageHead(t('review_title'), { back: `#/${kind}/amount` }), stepLabel(3),
    h('section', { class: 'panel stack' },
      h('dl', { class: 'dl' },
        row(t(kind === 'send' ? 'to' : 'from'), c.name),
        row(t('d_phone'), maskPhone(c.phone)),
        row(t('d_amount'), creditsText(f.amount, { reveal: true })),
        f.note.trim() ? row(t('d_note'), f.note.trim()) : null,
        kind === 'send' ? row(t('spendable_after'), creditsText(spendable(s) - f.amount, { reveal: true })) : null),
      h('p', { class: 'hint' }, kind === 'send' ? t('send_review_help') : t('request_review_help', { name: c.name })),
      err, btn,
      h('a', { class: 'btn btn-ghost btn-block', href: `#/${kind}/amount` }, t('edit'))));
}

export function viewTransfer(route) {
  const kind = route.parts[0];
  const step = route.parts[1];
  if (step === 'amount') return amountStep(kind);
  if (step === 'review') return reviewStep(kind);
  return recipientStep(kind);
}

/* ---------- Add Credits ---------- */
export function viewAdd(route) {
  const s = getState();
  if (route.parts[1] === 'review') {
    if (!addFlow.amount || !addFlow.opKey) { navigate('#/add', { replace: true }); return h('div'); }
    const btn = h('button', { type: 'button', class: 'btn btn-primary btn-block', onclick: () => {
      btn.disabled = true;
      const res = transact((d) => opTopUp(d, { amount: addFlow.amount, opKey: addFlow.opKey }));
      if (!res.ok) { btn.disabled = false; toast(t('err_' + res.code)); return; }
      resetFlows();
      toast(t('toast_topup'));
      navigate(`#/activity/${res.txId}`, { replace: true });
    } }, t('confirm_add', { amount: creditsText(addFlow.amount, { reveal: true }) }));
    return h('div', { class: 'page narrow' }, pageHead(t('review_title'), { back: '#/add' }),
      h('section', { class: 'panel stack' },
        h('dl', { class: 'dl' },
          h('div', { class: 'dl-row' }, h('dt', {}, t('d_amount')), h('dd', {}, creditsText(addFlow.amount, { reveal: true }))),
          h('div', { class: 'dl-row' }, h('dt', {}, t('spendable_after')), h('dd', {}, creditsText(spendable(s) + addFlow.amount, { reveal: true })))),
        h('p', { class: 'hint' }, t('topup_note')),
        btn, h('a', { class: 'btn btn-ghost btn-block', href: '#/add' }, t('edit'))));
  }
  const err = h('p', { class: 'error', role: 'alert' });
  return h('div', { class: 'page narrow' }, pageHead(t('add_title'), { back: '#/home', sub: t('add_sub') }),
    h('form', { class: 'panel stack', onsubmit: (e) => {
      e.preventDefault();
      if (!addFlow.amount) { err.textContent = t('err_pick_topup'); return; }
      addFlow.opKey = newOpKey('topup');
      navigate('#/add/review');
    } },
      h('fieldset', { class: 'options' }, h('legend', {}, t('choose_amount')),
        TOPUPS.map((v) => h('label', { class: 'option' },
          h('input', { type: 'radio', name: 'topup', value: String(v), checked: addFlow.amount === v, onchange: () => { addFlow.amount = v; err.textContent = ''; } }),
          h('span', { class: 'option-body' }, h('strong', { class: 'num' }, creditsText(v, { reveal: true })), h('span', { class: 'muted small' }, t('virtual_topup')))))),
      err,
      h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, t('review'))));
}
