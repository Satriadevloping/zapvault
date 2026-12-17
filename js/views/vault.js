/* ==================================================================
   VAULT  -  savings goals, moves in and out
   ================================================================== */
import { getState, transact, spendable, vaultTotal, opCreateGoal, opMoveVault, opDeleteGoal } from '../store.js';
import { GOAL_NAME_MAX } from '../config.js';
import { t } from '../i18n.js';
import { h, icon, toast, confirmDialog } from '../ui.js';
import { pageHead, amountEl, creditsText, newOpKey, lang } from '../common.js';
import { parseCredits, plainCredits, fmtPercent } from '../money.js';
import { navigate } from '../router.js';

const goalDraft = { name: '', target: '' };
const move = { goalId: null, dir: 'in', amountText: '', opKey: null };
export function resetMove() { move.amountText = ''; move.opKey = null; }

function goalCard(g) {
  const pct = g.target ? g.saved / g.target : 0;
  const shown = Math.min(1, pct);
  const remaining = g.target - g.saved;
  const status = remaining > 0 ? t('goal_remaining', { amount: creditsText(remaining) })
    : remaining === 0 ? t('goal_reached') : t('goal_over', { amount: creditsText(-remaining) });
  const valueText = t('goal_progress_text', { pct: fmtPercent(pct, lang()), saved: creditsText(g.saved), target: creditsText(g.target) });
  return h('article', { class: 'panel goal' },
    h('div', { class: 'panel-head' }, h('h3', {}, g.name), remaining <= 0 ? h('span', { class: 'badge badge-completed' }, icon('check', 'ico ico-sm'), t('goal_done_badge')) : null),
    h('div', { class: 'progress', role: 'progressbar', 'aria-label': g.name, 'aria-valuemin': '0', 'aria-valuemax': '100',
      'aria-valuenow': String(Math.round(shown * 100)), 'aria-valuetext': valueText },
      h('span', { class: 'bar', style: `width:${(shown * 100).toFixed(1)}%` })),
    h('dl', { class: 'goal-figs' },
      h('div', {}, h('dt', {}, t('saved')), h('dd', {}, amountEl(g.saved))),
      h('div', {}, h('dt', {}, t('target')), h('dd', {}, amountEl(g.target))),
      h('div', {}, h('dt', {}, t('progress')), h('dd', { class: 'num' }, fmtPercent(pct, lang())))),
    h('p', { class: 'hint' }, status),
    h('div', { class: 'row-actions wrap' },
      h('a', { class: 'btn btn-primary btn-sm', href: `#/vault/move?goal=${g.id}&dir=in` }, t('add_to_goal')),
      g.saved > 0 ? h('a', { class: 'btn btn-secondary btn-sm', href: `#/vault/move?goal=${g.id}&dir=out` }, t('withdraw')) : null,
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
        const ok = await confirmDialog({ title: t('delete_goal_title', { name: g.name }),
          body: g.saved > 0 ? t('delete_goal_body_saved', { amount: creditsText(g.saved, { reveal: true }) }) : t('delete_goal_body'),
          confirmLabel: t('delete'), cancelLabel: t('cancel'), danger: true });
        if (!ok) return;
        transact((d) => opDeleteGoal(d, { goalId: g.id }));
        toast(t('toast_goal_deleted'));
      } }, icon('trash'), t('delete'))));
}

export function viewVault() {
  const s = getState();
  const nameErr = h('p', { class: 'error', id: 'goal-name-error', role: 'alert' });
  const targetErr = h('p', { class: 'error', id: 'goal-target-error', role: 'alert' });
  return h('div', { class: 'page vault-page' },
    pageHead(t('nav_vault')),
    h('section', { class: 'panel vault-summary' },
      h('div', {}, h('p', { class: 'label' }, t('vault_savings')), h('p', { class: 'big-amount sm' }, amountEl(vaultTotal(s)))),
      h('div', {}, h('p', { class: 'label' }, t('spendable')), h('p', { class: 'mid-amount' }, amountEl(spendable(s)))),
      h('a', { class: 'btn btn-primary', href: '#/vault/move' }, icon('vault'), t('act_move')),
      h('p', { class: 'hint full' }, t('vault_note'))),
    h('div', { class: 'goals' }, s.goals.length ? s.goals.map(goalCard) : h('p', { class: 'panel empty' }, t('no_goals'))),
    h('form', { class: 'panel stack new-goal', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      nameErr.textContent = ''; targetErr.textContent = '';
      const name = goalDraft.name.trim();
      const p = parseCredits(goalDraft.target);
      if (!name) nameErr.textContent = t('err_goal_name');
      if (!p.ok) targetErr.textContent = t('err_' + p.error);
      if (!name || !p.ok) return;
      const res = transact((d) => opCreateGoal(d, { name, target: p.value }));
      if (res.ok) { goalDraft.name = ''; goalDraft.target = ''; toast(t('toast_goal_created', { name })); }
    } },
      h('h2', {}, t('new_goal')),
      h('div', { class: 'two-col' },
        h('div', { class: 'field' }, h('label', { for: 'goal-name' }, t('goal_name')),
          h('div', { class: 'input-wrap' }, h('input', { id: 'goal-name', maxlength: String(GOAL_NAME_MAX), autocomplete: 'off', value: goalDraft.name,
            placeholder: t('goal_name_placeholder'), 'aria-describedby': 'goal-name-error', oninput: (e) => { goalDraft.name = e.target.value; } })), nameErr),
        h('div', { class: 'field' }, h('label', { for: 'goal-target' }, t('goal_target')),
          h('div', { class: 'input-wrap has-suffix' }, h('input', { id: 'goal-target', inputmode: 'decimal', autocomplete: 'off', value: goalDraft.target,
            placeholder: '0.00', 'aria-describedby': 'goal-target-error', oninput: (e) => { goalDraft.target = e.target.value; } }),
            h('span', { class: 'suffix', 'aria-hidden': 'true' }, t('unit_credits'))), targetErr)),
      h('button', { type: 'submit', class: 'btn btn-secondary' }, t('create_goal'))));
}

export function viewMove(route) {
  const s = getState();
  if (route.query.get('goal')) move.goalId = route.query.get('goal');
  if (route.query.get('dir')) move.dir = route.query.get('dir') === 'out' ? 'out' : 'in';
  if (!s.goals.find((g) => g.id === move.goalId)) move.goalId = s.goals[0] ? s.goals[0].id : null;
  if (!move.opKey) move.opKey = newOpKey('vault');
  const head = pageHead(t('move_title'), { back: '#/vault' });
  if (!s.goals.length) return h('div', { class: 'page narrow' }, head, h('p', { class: 'panel empty' }, t('no_goals'), ' ', h('a', { href: '#/vault' }, t('create_goal'))));

  const goal = () => getState().goals.find((g) => g.id === move.goalId);
  const avail = () => (move.dir === 'in' ? spendable(getState()) : goal().saved);
  const err = h('p', { class: 'error', id: 'move-error', role: 'alert' });
  const hint = h('p', { class: 'hint', id: 'move-hint' });
  const amount = h('input', { id: 'move-amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: move.amountText,
    'aria-describedby': 'move-hint move-error', oninput: (e) => { move.amountText = e.target.value; err.textContent = ''; } });
  const refreshHint = () => { hint.textContent = move.dir === 'in' ? t('available', { amount: creditsText(avail(), { reveal: true }) }) : t('in_goal', { amount: creditsText(avail(), { reveal: true }) }); };
  refreshHint();
  const btn = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, t('move_now'));
  return h('div', { class: 'page narrow' }, head,
    h('form', { class: 'panel stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const p = parseCredits(move.amountText);
      let code = p.ok ? null : p.error;
      if (!code && p.value > avail()) code = move.dir === 'in' ? 'insufficient' : 'goal_insufficient';
      if (code) { err.textContent = t('err_' + code); amount.focus(); return; }
      btn.disabled = true;
      const g = goal();
      const res = transact((d) => opMoveVault(d, { goalId: g.id, dir: move.dir, amount: p.value, opKey: move.opKey }));
      if (!res.ok) { err.textContent = t('err_' + res.code); btn.disabled = false; return; }
      toast(move.dir === 'in' ? t('toast_moved_in', { amount: creditsText(p.value, { reveal: true }), name: g.name }) : t('toast_moved_out', { amount: creditsText(p.value, { reveal: true }), name: g.name }));
      resetMove();
      navigate('#/vault', { replace: true });
    } },
      h('div', { class: 'field' }, h('label', { for: 'move-goal' }, t('goal')),
        h('select', { id: 'move-goal', onchange: (e) => { move.goalId = e.target.value; refreshHint(); } },
          s.goals.map((g) => h('option', { value: g.id, selected: g.id === move.goalId }, g.name)))),
      h('fieldset', { class: 'segmented' }, h('legend', {}, t('direction')),
        [['in', t('dir_in')], ['out', t('dir_out')]].map(([v, l]) => h('label', {},
          h('input', { type: 'radio', name: 'dir', value: v, checked: move.dir === v, onchange: () => { move.dir = v; err.textContent = ''; refreshHint(); } }), h('span', {}, l)))),
      h('div', { class: 'field' }, h('label', { for: 'move-amount' }, t('amount_label')),
        h('div', { class: 'input-row' },
          h('div', { class: 'input-wrap has-suffix' }, amount, h('span', { class: 'suffix', 'aria-hidden': 'true' }, t('unit_credits'))),
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { move.amountText = plainCredits(avail(), lang()); amount.value = move.amountText; err.textContent = ''; } }, t('max'))),
        hint, err),
      btn));
}
