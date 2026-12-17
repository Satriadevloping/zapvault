/* ==================================================================
   PWA  -  service worker, install prompt, online/offline status
   ================================================================== */
let deferred = null;
let onUpdate = () => {};
export function onPwaChange(fn) { onUpdate = fn; }

export function installState() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  return { standalone, canPrompt: !!deferred && !standalone };
}
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  onUpdate();
  return outcome;
}

export function initPwa({ onOfflineReady, onUpdated }) {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; onUpdate(); });
  window.addEventListener('appinstalled', () => { deferred = null; onUpdate(); });
  window.addEventListener('online', onUpdate);
  window.addEventListener('offline', onUpdate);

  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'activated') (hadController ? onUpdated : onOfflineReady)();
      });
    });
  }).catch(() => { /* site still works without offline support */ });
}
