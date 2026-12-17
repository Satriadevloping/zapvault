/* ==================================================================
   APP SHELL  -  navigation, rendering, focus, offline status
   ================================================================== */
import { initStore, getState, subscribe, storageStatus } from './store.js';
import { t, setLang } from './i18n.js';
import { h, icon, toast } from './ui.js';
import { parseRoute, setRouteHandler } from './router.js';
import { initPwa, onPwaChange, installState } from './pwa.js';
import { hideToggle } from './views/home.js';
import { viewHome } from './views/home.js';
import { viewTransfer, viewAdd, resetFlows } from './views/transfer.js';
import { viewCards, viewPurchase, resetPurchase } from './views/cards.js';
import { viewVault, viewMove, resetMove } from './views/vault.js';
import { viewCrypto } from './views/crypto.js';
import { viewActivity, viewTxDetail } from './views/activity.js';
import { viewSettings } from './views/settings.js';

const NAV = [
  { id: 'home', icon: 'home', href: '#/home', label: 'nav_home', mobile: true },
  { id: 'activity', icon: 'activity', href: '#/activity', label: 'nav_activity', mobile: true },
  { id: 'cards', icon: 'card', href: '#/cards', label: 'nav_cards', mobile: true },
  { id: 'vault', icon: 'vault', href: '#/vault', label: 'nav_vault', mobile: true },
  { id: 'crypto', icon: 'coin', href: '#/crypto', label: 'nav_crypto_short', mobile: true },
  { id: 'settings', icon: 'settings', href: '#/settings', label: 'nav_settings', mobile: false }
];
const SECTION_OF = { send: 'home', request: 'home', add: 'home', home: 'home', activity: 'activity', cards: 'cards', vault: 'vault', crypto: 'crypto', settings: 'settings' };
const BG_OF = { home: 'home', cards: 'cards', vault: 'vault' };

let lastKey = null;
let lastSection = null;

function pickView(route) {
  const [a, b] = route.parts;
  switch (a) {
    case 'home': return viewHome();
    case 'send': case 'request': return viewTransfer(route);
    case 'add': return viewAdd(route);
    case 'cards': return b === 'purchase' ? viewPurchase() : viewCards();
    case 'vault': return b === 'move' ? viewMove(route) : viewVault();
    case 'crypto': return viewCrypto();
    case 'activity': return b ? viewTxDetail(route) : viewActivity(route);
    case 'settings': return viewSettings(route);
    default: return viewHome();
  }
}

function renderChrome(section) {
  const navLink = (n, cls) => h('a', { class: cls, href: n.href, 'aria-current': n.id === section ? 'page' : null },
    icon(n.icon), h('span', { class: 'nav-label' }, t(n.label)));
  const online = navigator.onLine;
  const offlineChip = online ? null : h('span', { class: 'chip-offline', role: 'status' }, icon('offline', 'ico ico-sm'), t('offline'));
  const inst = installState();

  document.getElementById('sidebar').replaceChildren(
    h('a', { class: 'brand', href: '#/home', 'aria-label': t('brand_home') }, h('img', { src: 'assets/wordmark.webp', alt: 'ZapVault', width: '510', height: '120' })),
    h('nav', { 'aria-label': t('main_nav') }, h('ul', {}, NAV.map((n) => h('li', {}, navLink(n, 'side-link'))))),
    h('div', { class: 'side-actions' },
      h('a', { class: 'btn btn-primary btn-block', href: '#/send' }, icon('send'), t('act_send')),
      h('a', { class: 'btn btn-secondary btn-block', href: '#/request' }, icon('request'), t('act_request')),
      inst.canPrompt ? h('a', { class: 'btn btn-ghost btn-block', href: '#/settings/install' }, icon('install'), t('install_button')) : null),
    h('div', { class: 'side-foot' }, offlineChip, h('p', { class: 'muted small' }, t('no_cash_value'))));

  document.getElementById('topbar').replaceChildren(
    h('a', { class: 'brand', href: '#/home', 'aria-label': t('brand_home') }, h('img', { src: 'assets/wordmark.webp', alt: 'ZapVault', width: '510', height: '120' })),
    h('div', { class: 'top-actions' }, offlineChip ? offlineChip.cloneNode(true) : null, hideToggle(),
      h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': t('nav_settings'), 'aria-current': section === 'settings' ? 'page' : null }, icon('settings'))));

  document.getElementById('bottomnav').replaceChildren(
    h('ul', {}, NAV.filter((n) => n.mobile).map((n) => h('li', {}, navLink(n, 'bottom-link')))));
  document.getElementById('bottomnav').setAttribute('aria-label', t('main_nav'));

  const st = storageStatus();
  const banner = document.getElementById('storage-banner');
  banner.hidden = st.persistent;
  if (!st.persistent) banner.replaceChildren(icon('info', 'ico ico-sm'), h('span', {}, t('storage_temp')));
}

export function render(navigated = false) {
  const s = getState();
  setLang(s.prefs.locale);
  document.documentElement.lang = s.prefs.locale === 'fr' ? 'fr-CA' : 'en';
  const reduce = s.prefs.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.toggle('reduce-motion', reduce);
  document.documentElement.classList.toggle('hide-balances', s.prefs.hideBalances);

  const route = parseRoute();
  const section = SECTION_OF[route.parts[0]] || 'home';
  const isNewRoute = route.key !== lastKey;

  // leaving a flow clears its draft so a new visit starts clean
  if (isNewRoute) {
    const prevTop = lastKey === null ? null : (lastKey.split('?')[0].split('/')[0] || 'home');
    const top = route.parts[0];
    if (prevTop !== top) {
      resetFlows(top);
      if (top !== 'cards') resetPurchase();
      if (top !== 'vault') resetMove();
    }
  }

  // remember focus so a data refresh does not throw the user out of a field
  const active = document.activeElement;
  const keepId = !isNewRoute && active && active.id ? active.id : null;
  const sel = keepId && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

  renderChrome(section);
  const main = document.getElementById('main');
  let view;
  try { view = pickView(route); }
  catch (e) { window.__zvShowError && window.__zvShowError(e); view = h('div', { class: 'page' }, h('h1', { tabindex: '-1' }, t('render_error'))); }
  main.replaceChildren(view);
  document.body.dataset.bg = BG_OF[section] || 'none';
  document.title = `${t('title_' + section)} · ZapVault`;

  if (isNewRoute) {
    lastKey = route.key;
    if (lastSection !== null || navigated) {
      window.scrollTo(0, 0);
      const h1 = main.querySelector('h1');
      if (h1) h1.focus({ preventScroll: true });
    }
    lastSection = section;
  } else if (keepId) {
    const el = document.getElementById(keepId);
    if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* some input types */ } } }
  }
}

/* Hide the bottom bar while typing on phones so the keyboard never covers the main button. */
function keyboardHelper() {
  const isField = (el) => el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(el.type)));
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target)) return;
    document.body.classList.add('typing');
    if (window.matchMedia('(max-width: 899px)').matches) setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'auto' }), 280);
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('typing'); }, 60));
}

function start() {
  initStore();
  setRouteHandler((nav) => render(nav));
  subscribe(() => render(false));
  window.addEventListener('hashchange', () => render(true));
  onPwaChange(() => render(false));
  initPwa({
    onOfflineReady: () => toast(t('toast_offline_ready')),
    onUpdated: () => toast(t('toast_updated'), { label: t('reload'), run: () => location.reload() })
  });
  keyboardHelper();
  if (!location.hash) history.replaceState(null, '', '#/home');
  render(false);
  document.documentElement.classList.add('ready');
}
start();
