# ZapVault

A practice web wallet for a fictional economy. Zap Credits and Vaultcoin (ZVC) have no cash value.
Plain HTML, CSS and JavaScript modules. No build step, no frameworks, no API keys.
Each visitor's wallet lives only in their own browser.

## Preview on your computer (Linux)

```bash
cd zapvault
python3 -m http.server 8080
```

Open http://localhost:8080 in Chrome or Firefox. (Opening `index.html` by double-click will not work:
JavaScript modules need a web server.)

## Put it online (free HTTPS, no settings to change)

Netlify Drop:
1. Go to https://app.netlify.com/drop and sign in.
2. Drag the `zapvault` folder (the one that contains `index.html`) onto the page.
3. You get an `https://...netlify.app` address. That is the URL to open on your iPhone.

Any other static host works too (GitHub Pages, Cloudflare Pages, your own server). Upload the folder
contents as they are. It also works inside a subfolder such as `https://example.com/apps/zapvault/`.

## Add it to your iPhone Home Screen

1. Open the hosted HTTPS URL in Safari.
2. Tap Share, then Add to Home Screen.
3. Turn on Open as Web App if Safari offers it, then tap Add.

The same steps are in the app under Settings > Install on iPhone.

## Updating later

When you change any file, open `sw.js` and bump `CACHE_VERSION` (for example `v1.0.1`), then upload again.
Old app caches are cleared automatically. Wallet data is never deleted by an update.

## Where things are

- `js/config.js` - data table: contacts, merchants, top-up amounts, cards, Vaultcoin settings
- `js/i18n.js` - English and Québec French text
- `js/store.js` - the wallet state and ledger (all balance changes happen here)
- `js/views/` - one file per screen
- `sw.js` - offline cache
- A red bar appears at the top of the page if a JavaScript error happens. Copy its text to report a bug.
