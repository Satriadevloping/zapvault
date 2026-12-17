/* ==================================================================
   CARDS  -  picker, nickname, flip, freeze, try a purchase
   ================================================================== */
import { getState, transact, spendable, cardById, opSelectCard, opNickname, opFreeze, opPurchase } from '../store.js';
import { CARDS, MERCHANTS, NICKNAME_MAX } from '../config.js';
import { t } from '../i18n.js';
import { h, icon, toast } from '../ui.js';
import { pageHead, creditsText, cardLabel, newOpKey, lang } from '../common.js';
import { parseCredits, plainCredits } from '../money.js';
import { navigate } from '../router.js';

let showBack = false;
let nickDraft = null;
const buy = { merchantId: null, amountText: '', opKey: null };

function statusBadge(frozen) {
  return h('span', { class: `badge ${frozen ? 'badge-declined' : 'badge-completed'}` }, icon(frozen ? 'freeze' : 'check', 'ico ico-sm'), frozen ? t('frozen') : t('active'));
}

export function viewCards() {
  const s = getState();
  const card = cardById(s.cards.selected);
  const cs = s.cards.items[card.id];
  if (nickDraft === null || nickDraft.id !== card.id) nickDraft = { id: card.id, value: cs.nickname };

  const flipBtn = h('button', { type: 'button', class: 'btn btn-secondary', 'aria-pressed': String(showBack),
    onclick: () => { showBack = !showBack; stage.classList.toggle('is-back', showBack); flipBtn.setAttribute('aria-pressed', String(showBack)); flipLabel.textContent = showBack ? t('show_front') : t('show_back'); live.textContent = showBack ? t('showing_back') : t('showing_front'); } },
    icon('flip'));
  const flipLabel = h('span', {}, showBack ? t('show_front') : t('show_back'));
  flipBtn.append(flipLabel);
  const live = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const stage = h('div', { class: `card-stage ${showBack ? 'is-back' : ''} ${cs.frozen ? 'is-frozen' : ''}` },
    h('div', { class: 'flipper' },
      h('img', { class: 'face front', src: card.front, alt: t('card_alt_front', { name: card.name }), width: '603', height: '412' }),
      h('img', { class: 'face back', src: card.back, alt: t('card_alt_back', { name: card.name }), width: '609', height: '418' })),
    cs.frozen ? h('span', { class: 'frozen-tag' }, icon('freeze', 'ico ico-sm'), t('frozen')) : null);

  const nickInput = h('input', { id: 'nickname', maxlength: String(NICKNAME_MAX), autocomplete: 'off', value: nickDraft.value,
    placeholder: t('nickname_placeholder'), oninput: (e) => { nickDraft.value = e.target.value; } });

  return h('div', { class: 'page cards-page' },
    pageHead(t('nav_cards')),
    h('div', { class: 'cards-grid' },
      h('section', { class: 'card-display', 'aria-label': t('card_preview') },
        stage, live,
        h('div', { class: 'row-actions center' }, flipBtn, statusBadge(cs.frozen))),
      h('div', { class: 'stack' },
        h('fieldset', { class: 'panel card-picker' }, h('legend', {}, t('choose_card')),
          CARDS.map((c) => h('label', { class: 'pick' },
            h('input', { type: 'radio', name: 'card', value: c.id, checked: c.id === card.id,
              onchange: () => { showBack = false; transact((d) => opSelectCard(d, { cardId: c.id })); } }),
            h('img', { src: c.front, alt: '', width: '603', height: '412', loading: 'lazy' }),
            h('span', { class: 'pick-text' }, h('strong', {}, c.name), h('span', { class: 'muted small' }, s.cards.items[c.id].nickname || ' '), s.cards.items[c.id].frozen ? h('span', { class: 'muted small' }, t('frozen')) : null)))),
        h('form', { class: 'panel stack', onsubmit: (e) => {
          e.preventDefault();
          transact((d) => opNickname(d, { cardId: card.id, nickname: nickDraft.value }));
          toast(t('toast_nickname'));
        } },
          h('div', { class: 'field' }, h('label', { for: 'nickname' }, t('nickname_label', { name: card.name })),
            h('div', { class: 'input-row' }, h('div', { class: 'input-wrap' }, nickInput), h('button', { type: 'submit', class: 'btn btn-secondary' }, t('save'))))),
        h('section', { class: 'panel stack' },
          h('p', {}, cs.frozen ? t('frozen_help') : t('active_help')),
          h('div', { class: 'row-actions wrap' },
            h('button', { type: 'button', class: cs.frozen ? 'btn btn-primary' : 'btn btn-secondary', onclick: () => {
              transact((d) => opFreeze(d, { cardId: card.id, frozen: !cs.frozen }));
              toast(cs.frozen ? t('toast_unfrozen', { name: card.name }) : t('toast_frozen', { name: card.name }));
            } }, icon('freeze'), cs.frozen ? t('unfreeze') : t('freeze')),
            h('a', { class: 'btn btn-primary', href: '#/cards/purchase' }, icon('card'), t('try_purchase')),
            h('a', { class: 'btn btn-ghost', href: `#/activity?card=${card.id}` }, t('card_activity')))))));
}

export function resetPurchase() { buy.merchantId = null; buy.amountText = ''; buy.opKey = null; }

export function viewPurchase() {
  const s = getState();
  const card = cardById(s.cards.selected);
  const cs = s.cards.items[card.id];
  if (!buy.opKey) buy.opKey = newOpKey('buy');
  const err = h('p', { class: 'error', id: 'buy-error', role: 'alert' });
  const amount = h('input', { id: 'buy-amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: buy.amountText,
    'aria-describedby': 'buy-hint buy-error', oninput: (e) => { buy.amountText = e.target.value; err.textContent = ''; } });
  const payBtn = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, t('pay_with', { name: card.name }));
  return h('div', { class: 'page narrow' },
    pageHead(t('try_purchase'), { back: '#/cards', sub: t('purchase_sub') }),
    h('section', { class: 'panel chip-row' },
      h('img', { src: card.front, alt: '', width: '603', height: '412', class: 'mini-card' }),
      h('span', { class: 'contact-text' }, h('strong', {}, cardLabel(card.id)), statusBadge(cs.frozen)),
      h('a', { class: 'link', href: '#/cards' }, t('change'))),
    h('form', { class: 'panel stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (!buy.merchantId) { err.textContent = t('err_pick_merchant'); return; }
      const p = parseCredits(buy.amountText);
      if (!p.ok) { err.textContent = t('err_' + p.error); amount.focus(); return; }
      payBtn.disabled = true;
      const res = transact((d) => opPurchase(d, { cardId: card.id, merchantId: buy.merchantId, amount: p.value, opKey: buy.opKey }));
      if (!res.ok) { err.textContent = t('err_' + res.code); payBtn.disabled = false; return; }
      toast(res.status === 'completed' ? t('toast_purchase_ok') : t('toast_purchase_declined', { reason: t('reason_' + res.reason) }));
      resetPurchase();
      navigate(`#/activity/${res.txId}`, { replace: true });
    } },
      h('fieldset', { class: 'options' }, h('legend', {}, t('choose_merchant')),
        MERCHANTS.map((m) => h('label', { class: 'option' },
          h('input', { type: 'radio', name: 'merchant', value: m.id, checked: buy.merchantId === m.id, onchange: () => {
            buy.merchantId = m.id; buy.amountText = plainCredits(m.price, lang()); amount.value = buy.amountText; err.textContent = '';
          } }),
          h('span', { class: 'option-body' }, h('strong', {}, m.name), h('span', { class: 'muted small num' }, creditsText(m.price, { reveal: true })))))),
      h('div', { class: 'field' }, h('label', { for: 'buy-amount' }, t('amount_label')),
        h('div', { class: 'input-wrap has-suffix' }, amount, h('span', { class: 'suffix', 'aria-hidden': 'true' }, t('unit_credits'))),
        h('p', { class: 'hint', id: 'buy-hint' }, t('available', { amount: creditsText(spendable(s), { reveal: true }) })),
        err),
      payBtn));
}
