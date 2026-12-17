/* ==================================================================
   UI HELPERS  -  safe DOM building (text only, never user HTML)
   ================================================================== */

/* h('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, 'Text', child) */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

/* ---------- Icons: line icons redrawn from the lavender reference set ---------- */
const P = {
  home: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/>',
  send: '<path d="M7 17 17 7"/><path d="M8.5 7H17v8.5"/>',
  request: '<path d="M12 5v13"/><path d="m6.5 12.5 5.5 5.5 5.5-5.5"/>',
  add: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  vault: '<rect x="4" y="4" width="16" height="15" rx="2.5"/><circle cx="11.5" cy="11.5" r="3"/><path d="M11.5 7v1.5M11.5 14.5V16M7 11.5h1.5M14.5 11.5H16M20 8.5v2M20 12.5v2M7.5 19v1.5M16.5 19v1.5"/>',
  card: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M3.5 10h17M7 14.5h3"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9h6l-6 6h6"/>',
  activity: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  settings: '<circle cx="12" cy="12" r="2.8"/><path d="M10.6 3.5h2.8l.5 2.2 1.6.9 2.1-.7 1.4 2.4-1.6 1.5v1.8l1.6 1.5-1.4 2.4-2.1-.7-1.6.9-.5 2.2h-2.8l-.5-2.2-1.6-.9-2.1.7-1.4-2.4 1.6-1.5v-1.8L4.6 8.3 6 5.9l2.1.7 1.6-.9z"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2.5"/>',
  freeze: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M12 11.5v6M9.4 13l5.2 3M9.4 16l5.2-3"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="M4 4l16 16"/><path d="M10 6.2A9 9 0 0 1 12 6c6 0 9.5 6 9.5 6a15 15 0 0 1-2.6 3.3M6.3 7.8A15 15 0 0 0 2.5 12s3.5 6 9.5 6a9 9 0 0 0 3.4-.7"/>',
  back: '<path d="M14.5 6 8.5 12l6 6"/>',
  chevron: '<path d="m9.5 6 6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  flip: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  install: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
  offline: '<path d="M4 4l16 16"/><path d="M8.5 8.6A5 5 0 0 0 7 18h10.5M14 6.6A5.5 5.5 0 0 1 18 12a3.5 3.5 0 0 1 2.2 4.3"/>',
  share: '<path d="M12 3.5v11"/><path d="m8 7.5 4-4 4 4"/><path d="M6.5 11H5.5v9h13v-9h-1"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 8v.5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 17.5h2"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5V9H9"/>'
};
export function icon(name, cls = 'ico') {
  const span = document.createElement('span');
  span.className = cls;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
  return span;
}

/* ---------- Toast ---------- */
let toastTimer = null;
export function toast(message, action) {
  const box = document.getElementById('toast');
  box.replaceChildren(...[h('span', { text: message }), action ? h('button', { class: 'toast-btn', type: 'button', onclick: () => { action.run(); box.hidden = true; } }, action.label) : null].filter(Boolean));
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, action ? 9000 : 3800);
}

/* ---------- Confirm dialog (native <dialog>, with a plain fallback) ---------- */
export function confirmDialog({ title, body, confirmLabel, cancelLabel, danger }) {
  const dlg = document.getElementById('dialog');
  if (!dlg || typeof dlg.showModal !== 'function') return Promise.resolve(window.confirm(`${title}\n\n${body}`));
  return new Promise((resolve) => {
    const done = (v) => { dlg.close(); resolve(v); };
    dlg.replaceChildren(
      h('form', { method: 'dialog', class: 'dialog-body', onsubmit: (e) => { e.preventDefault(); done(true); } },
        h('h2', { id: 'dlg-title', text: title }),
        h('p', { text: body }),
        h('div', { class: 'row-actions' },
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => done(false) }, cancelLabel),
          h('button', { type: 'submit', class: danger ? 'btn btn-danger' : 'btn btn-primary' }, confirmLabel)))
    );
    dlg.setAttribute('aria-labelledby', 'dlg-title');
    dlg.addEventListener('cancel', () => resolve(false), { once: true });
    dlg.showModal();
  });
}
