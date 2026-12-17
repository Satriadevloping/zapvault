/* ==================================================================
   SETTINGS  -  language, privacy, motion, install help, about, reset
   ================================================================== */
import { getState, transact, opPref, resetWallet, storageStatus } from '../store.js';
import { APP_VERSION } from '../config.js';
import { t } from '../i18n.js';
import { h, icon, toast, confirmDialog } from '../ui.js';
import { pageHead } from '../common.js';
import { navigate } from '../router.js';
import { installState, promptInstall } from '../pwa.js';
import { resetFlows } from './transfer.js';

function toggle(id, key, label, help) {
  const on = getState().prefs[key];
  return h('div', { class: 'setting' },
    h('label', { class: 'switch', for: id },
      h('span', { class: 'setting-text' }, h('strong', {}, label), h('span', { class: 'muted small' }, help)),
      h('input', { id, type: 'checkbox', role: 'switch', checked: on, onchange: (e) => transact((d) => opPref(d, { key, value: e.target.checked })) }),
      h('span', { class: 'track', 'aria-hidden': 'true' })));
}
function linkRow(href, ic, label, sub) {
  return h('a', { class: 'setting link-row', href }, icon(ic), h('span', { class: 'setting-text' }, h('strong', {}, label), sub ? h('span', { class: 'muted small' }, sub) : null), icon('chevron'));
}

export function viewSettings(route) {
  if (route.parts[1] === 'install') return viewInstall();
  if (route.parts[1] === 'about') return viewAbout();
  const s = getState();
  const st = storageStatus();
  return h('div', { class: 'page narrow' },
    pageHead(t('nav_settings')),
    st.persistent ? null : h('p', { class: 'notice', role: 'status' }, icon('info'), t('storage_temp')),
    h('section', { class: 'panel stack' },
      h('div', { class: 'field' }, h('label', { for: 'lang' }, t('language')),
        h('select', { id: 'lang', onchange: (e) => transact((d) => opPref(d, { key: 'locale', value: e.target.value })) },
          h('option', { value: 'en', selected: s.prefs.locale === 'en', lang: 'en' }, 'English'),
          h('option', { value: 'fr', selected: s.prefs.locale === 'fr', lang: 'fr-CA' }, 'Français (Québec)')))),
    h('section', { class: 'panel settings-list' },
      toggle('hide', 'hideBalances', t('hide_balances'), t('hide_balances_help')),
      toggle('motion', 'reduceMotion', t('reduce_motion'), t('reduce_motion_help'))),
    h('section', { class: 'panel settings-list' },
      linkRow('#/settings/install', 'install', t('install_title'), t('install_sub')),
      linkRow('#/settings/about', 'info', t('about_title'), t('no_cash_value'))),
    h('section', { class: 'panel stack' },
      h('p', { class: 'muted small' }, st.persistent ? t('storage_ok') : t('storage_temp_short')),
      h('button', { type: 'button', class: 'btn btn-danger', onclick: async () => {
        const ok = await confirmDialog({ title: t('reset_title'), body: t('reset_body'), confirmLabel: t('reset_confirm'), cancelLabel: t('cancel'), danger: true });
        if (!ok) return;
        resetFlows();
        resetWallet();
        toast(t('toast_reset'));
        navigate('#/home');
      } }, icon('reset'), t('reset_wallet'))));
}

function viewInstall() {
  const inst = installState();
  const steps = [t('ios_step1'), t('ios_step2'), t('ios_step3')];
  return h('div', { class: 'page narrow' },
    pageHead(t('install_title'), { back: '#/settings' }),
    inst.standalone ? h('p', { class: 'notice ok', role: 'status' }, icon('check'), t('installed_already')) : null,
    h('section', { class: 'panel stack' },
      h('h2', {}, t('install_iphone')),
      h('ol', { class: 'steps' }, steps.map((x, i) => h('li', {}, h('span', { class: 'step-num', 'aria-hidden': 'true' }, String(i + 1)), h('span', {}, x)))),
      h('p', { class: 'hint' }, t('ios_note'))),
    h('section', { class: 'panel stack' },
      h('h2', {}, t('install_other')),
      inst.canPrompt
        ? h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => { const r = await promptInstall(); if (r === 'accepted') toast(t('toast_installed')); } }, icon('install'), t('install_button'))
        : h('p', { class: 'hint' }, t('install_menu_help')),
      h('p', { class: 'hint' }, t('install_optional'))));
}

function viewAbout() {
  return h('div', { class: 'page narrow' },
    pageHead(t('about_title'), { back: '#/settings' }),
    h('section', { class: 'panel stack about' },
      h('img', { src: 'assets/wordmark.webp', alt: 'ZapVault', width: '510', height: '120', class: 'about-mark' }),
      h('p', { class: 'lead' }, t('about_units')),
      h('p', {}, t('about_local')),
      h('p', {}, t('about_fiction')),
      h('p', { class: 'muted small' }, t('version', { v: APP_VERSION }))));
}
