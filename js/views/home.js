/* ==================================================================
   HOME  -  balances, quick actions, selected card, recent activity
   ================================================================== */
import { getState, transact, spendable, holdsTotal, vaultTotal, cardById, opPref } from '../store.js';
import { ZVC_CURRENT_RATE, ZVC_SCALE } from '../config.js';
import { t } from '../i18n.js';
import { h, icon } from '../ui.js';
import { amountEl, creditsText, cardLabel } from '../common.js';
import { txRow } from './activity.js';

export function hideToggle(cls = 'icon-btn') {
  const on = getState().prefs.hideBalances;
  return h('button', { type: 'button', class: cls, 'aria-pressed': String(on), 'aria-label': t('hide_balances'),
    title: t('hide_balances'), onclick: () => transact((d) => opPref(d, { key: 'hideBalances', value: !on })) },
    icon(on ? 'eyeOff' : 'eye'));
}

export function campaign() {
  return h('section', { class: 'campaign', 'aria-labelledby': 'campaign-title' },
    h('picture', {},
      h('source', { media: '(min-width: 900px)', srcset: 'assets/campaign-wide.webp', width: '2172', height: '240' }),
      h('img', { src: 'assets/campaign-portrait.webp', alt: '', width: '640', height: '800', decoding: 'async' })),
    h('div', { class: 'campaign-text' },
      h('p', { class: 'eyebrow' }, t('campaign_eyebrow')),
      h('h2', { id: 'campaign-title' }, t('campaign_title')),
      h('p', {}, t('campaign_body')),
      h('a', { class: 'btn btn-primary', href: '#/crypto' }, t('campaign_cta'))));
}

export function viewHome() {
  const s = getState();
  const sp = spendable(s), hold = holdsTotal(s);
  const card = cardById(s.cards.selected), cs = s.cards.items[card.id];
  const zvcValue = Math.floor(s.zvc * ZVC_CURRENT_RATE / ZVC_SCALE);
  const recent = [...s.tx].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const action = (href, ic, label) => h('a', { class: 'action', href }, h('span', { class: 'action-ico' }, icon(ic)), h('span', {}, label));

  return h('div', { class: 'page dash' },
    h('h1', { class: 'sr-only', tabindex: '-1' }, t('nav_home')),
    h('section', { class: 'panel hero area-hero', 'aria-labelledby': 'bal-label' },
      h('div', { class: 'hero-top' }, h('h2', { id: 'bal-label', class: 'label' }, t('spendable')), hideToggle()),
      h('p', { class: 'big-amount' }, amountEl(sp)),
      h('p', { class: 'hero-sub' },
        t('posted_balance'), ' ', amountEl(s.posted, { cls: 'inline' }),
        hold > 0 ? h('span', {}, ' · ', h('a', { href: '#/activity?status=pending' }, t('on_hold')), ' ', amountEl(hold, { cls: 'inline' })) : null),
      h('nav', { class: 'actions', 'aria-label': t('quick_actions') },
        action('#/send', 'send', t('act_send')), action('#/request', 'request', t('act_request')),
        action('#/add', 'add', t('act_add')), action('#/vault/move', 'vault', t('act_move')))),

    h('div', { class: 'stats area-stats' },
      h('a', { class: 'panel stat', href: '#/vault' },
        h('span', { class: 'stat-head' }, icon('vault'), h('span', { class: 'label' }, t('vault_savings'))),
        amountEl(vaultTotal(s), { cls: 'stat-amount' }),
        h('span', { class: 'hint' }, t(s.goals.length === 1 ? 'goals_count_one' : 'goals_count', { n: s.goals.length }))),
      h('a', { class: 'panel stat', href: '#/crypto' },
        h('span', { class: 'stat-head' }, icon('coin'), h('span', { class: 'label' }, t('zvc_holdings'))),
        amountEl(s.zvc, { unit: 'ZVC', cls: 'stat-amount' }),
        h('span', { class: 'hint' }, '≈ ', creditsText(zvcValue)))),

    h('a', { class: 'panel card-panel area-card', href: '#/cards' },
      h('span', { class: 'label' }, t('selected_card')),
      h('img', { src: card.front, alt: t('card_alt_front', { name: card.name }), width: '603', height: '412', class: 'card-thumb', decoding: 'async' }),
      h('span', { class: 'card-line' }, h('strong', {}, cardLabel(card.id)),
        h('span', { class: `badge ${cs.frozen ? 'badge-declined' : 'badge-completed'}` }, icon(cs.frozen ? 'freeze' : 'check', 'ico ico-sm'), cs.frozen ? t('frozen') : t('active')))),

    h('section', { class: 'panel area-activity', 'aria-labelledby': 'recent-title' },
      h('div', { class: 'panel-head' }, h('h2', { id: 'recent-title' }, t('recent_activity')),
        h('a', { href: '#/activity', class: 'link' }, t('see_all'), icon('chevron', 'ico ico-sm'))),
      recent.length ? h('ul', { class: 'tx-list' }, recent.map(txRow)) : h('p', { class: 'empty' }, t('empty_activity'))),

    h('div', { class: 'area-campaign' }, campaign()));
}
