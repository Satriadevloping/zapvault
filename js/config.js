/* ==================================================================
   ZAPVAULT  -  DATA TABLE
   Everything seeded or tunable lives here. Edit this file to change
   contacts, merchants, top-up amounts, cards or Vaultcoin settings.
   All Zap Credit amounts are integers in hundredths (1250 = 12.50).
   ================================================================== */

export const APP_VERSION = '1.0.0';

/* ---------- Storage ---------- */
export const STORAGE_KEY = 'zapvault.state';
export const STATE_VERSION = 1;

/* ---------- Money rules ---------- */
export const CREDIT_SCALE = 100;            // Zap Credits: 2 decimals, stored as hundredths
export const ZVC_DECIMALS = 4;              // Vaultcoin: 4 decimals
export const ZVC_SCALE = 10000;             // stored as ten-thousandths of a ZVC
export const MAX_AMOUNT = 100000000;        // 1,000,000.00 Zap Credits per action
export const EXCHANGE_FEE_BPS = 100;        // 1.00 % fee, always charged in Zap Credits
export const QUOTE_TTL_MS = 2 * 60 * 1000;  // a reviewed quote stays valid 2 minutes
/* Rounding rule (one rule everywhere): every computed result is rounded
   DOWN to the smallest unit (0.01 Zap Credits or 0.0001 ZVC). */

/* ---------- Vaultcoin rate (Zap Credits per ZVC, in hundredths) ---------- */
export const ZVC_CURRENT_RATE = 4217;       // 42.17 Zap Credits per ZVC
export const ZVC_SERIES = {
  '1D': { seed: 1701, points: 25, stepMs: 60 * 60 * 1000, volatility: 0.006 },
  '1W': { seed: 2702, points: 29, stepMs: 6 * 60 * 60 * 1000, volatility: 0.014 },
  '1M': { seed: 3703, points: 31, stepMs: 24 * 60 * 60 * 1000, volatility: 0.025 }
};

/* ---------- Fictional contacts (555-01xx numbers are fictional) ---------- */
export const CONTACTS = [
  { id: 'maya',   name: 'Maya Tremblay',  phone: '5145550136' },
  { id: 'leo',    name: 'Léo Gagnon',     phone: '4385550142' },
  { id: 'priya',  name: 'Priya Nair',     phone: '4505550177' },
  { id: 'samuel', name: 'Samuel Okafor',  phone: '5145550119' },
  { id: 'chloe',  name: 'Chloé Bergeron', phone: '8195550163' },
  { id: 'jonah',  name: 'Jonah Weiss',    phone: '6135550108' }
];

/* ---------- Fictional merchants (price = suggested amount) ---------- */
export const MERCHANTS = [
  { id: 'comet',  name: 'Comet Café',        price: 675 },
  { id: 'neon',   name: 'Neon Noodle Bar',   price: 1450 },
  { id: 'orbit',  name: 'Orbit Arcade',      price: 1200 },
  { id: 'books',  name: 'Volt Books',        price: 2299 },
  { id: 'pantry', name: 'Pixel Pantry',      price: 3480 },
  { id: 'lumen',  name: 'Lumen Cinema',      price: 1599 }
];

/* ---------- Add Credits options ---------- */
export const TOPUPS = [2500, 5000, 10000, 25000];

/* ---------- Cards ---------- */
export const CARDS = [
  { id: 'obsidian', name: 'Obsidian', front: 'assets/card-obsidian-front.webp', back: 'assets/card-obsidian-back.webp' },
  { id: 'amethyst', name: 'Amethyst', front: 'assets/card-amethyst-front.webp', back: 'assets/card-amethyst-back.webp' },
  { id: 'volt',     name: 'Volt',     front: 'assets/card-volt-front.webp',     back: 'assets/card-volt-back.webp' }
];

export const NOTE_MAX = 80;
export const NICKNAME_MAX = 24;
export const GOAL_NAME_MAX = 40;
