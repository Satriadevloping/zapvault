/* ==================================================================
   ROUTER  -  hash routes (#/cards) work on refresh, on any static
   host and inside any subfolder, with no server rules.
   ================================================================== */
let onChange = () => {};
export function setRouteHandler(fn) { onChange = fn; }

export function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { parts: parts.length ? parts : ['home'], query: new URLSearchParams(qs || ''), key: raw };
}

export function navigate(hash, { replace = false } = {}) {
  if (replace) {
    history.replaceState(history.state, '', hash);
    queueMicrotask(() => onChange(true));
  } else if (location.hash === hash) {
    onChange(true);
  } else {
    location.hash = hash;
  }
}
