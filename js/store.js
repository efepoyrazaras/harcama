import { todayLocalISO, currentLocalMonth, round2 } from './logic.js';

export const STORAGE_KEY = 'harcama:v1';
export const SCHEMA_VERSION = 2;

export const CATEGORY_COLORS = [
  '#d9822b', // turuncu
  '#8a5a3c', // kahve
  '#6f7b89', // arduvaz
  '#d4513a', // domates
  '#6a5acd', // menekşe
  '#2f9466', // yeşil
  '#2f74c0', // mavi
  '#c9508c', // pembe
  '#c9a227', // hardal
  '#3d4f8f', // çivit
  '#1f9a9a', // camgöbeği
  '#9aa1ab' // gri
];

const DEFAULT_CATEGORIES = [
  { id: 'yemek', name: 'Yemek', color: '#d4513a', quick: true },
  { id: 'kahve', name: 'Kahve', color: '#8a5a3c', quick: true },
  { id: 'taksi', name: 'Taksi', color: '#d9822b', quick: true },
  { id: 'sigara', name: 'Sigara', color: '#6f7b89', quick: true },
  { id: 'market', name: 'Market', color: '#2f9466', quick: true },
  { id: 'ulasim', name: 'Ulaşım', color: '#2f74c0', quick: false },
  { id: 'abonelik', name: 'Abonelik', color: '#6a5acd', quick: false },
  { id: 'fatura', name: 'Fatura', color: '#3d4f8f', quick: false },
  { id: 'giyim', name: 'Giyim', color: '#c9508c', quick: false },
  { id: 'eglence', name: 'Eğlence', color: '#c9a227', quick: false },
  { id: 'saglik', name: 'Sağlık', color: '#1f9a9a', quick: false },
  { id: 'diger', name: 'Diğer', color: '#9aa1ab', quick: false }
];

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultState(now = new Date()) {
  const setupMonth = currentLocalMonth(now);
  const rec = (id, name, amount, endMonth = null) => ({
    id,
    name,
    amount,
    categoryId: 'abonelik',
    day: 1,
    startMonth: setupMonth,
    endMonth,
    active: true
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    setupDate: todayLocalISO(now),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    recurring: [
      rec('netflix', 'Netflix', 390),
      rec('google-ai', 'Google AI', 220),
      rec('digiturk', 'Dijitürk', 200, '2027-10'),
      rec('prime', 'Amazon Prime', 70),
      rec('spotify', 'Spotify', 60)
    ],
    budget: null,
    lastCategoryId: 'yemek',
    lastBackupAt: null
  };
}

function cleanCategory(c, idx) {
  const known = DEFAULT_CATEGORIES.find((d) => d.id === c.id);
  return {
    id: String(c.id || uid('cat')),
    name: String(c.name || 'Kategori').slice(0, 40),
    color: /^#[0-9a-f]{6}$/i.test(c.color || '')
      ? c.color
      : known?.color || CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
    quick: Boolean(c.quick)
  };
}

function cleanTransaction(tx) {
  const amount = round2(Number(tx.amount));
  if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(tx.date || ''))) return null;
  let note = String(tx.note || '').slice(0, 80);
  const inst = Math.trunc(tx.installments || 1);
  if (inst > 1 && !note) note = `${inst} taksit`;
  return {
    id: String(tx.id || uid('tx')),
    amount,
    categoryId: String(tx.categoryId || 'diger'),
    date: tx.date,
    note,
    createdAt: Number(tx.createdAt) || 0
  };
}

function cleanRecurring(r) {
  const amount = round2(Number(r.amount));
  if (!(amount > 0)) return null;
  return {
    id: String(r.id || uid('rec')),
    name: String(r.name || 'Sabit gider').slice(0, 40),
    amount,
    categoryId: String(r.categoryId || 'abonelik'),
    day: Math.max(1, Math.min(31, Math.trunc(r.day) || 1)),
    startMonth: r.startMonth || null,
    endMonth: r.endMonth || null,
    active: r.active !== false
  };
}

/**
 * Eski (kartlı, schemaVersion 1) ya da yeni veriyi güncel şemaya çevirir.
 * Kart, limit, ekstre, ödeme ve gelir alanları atılır; harcamalar korunur.
 * Kart açılmadan önceki taksitli alımlar (preexisting) harcama sayılmaz.
 */
export function migrateState(raw) {
  const defaults = createDefaultState();
  const categories = (Array.isArray(raw.categories) && raw.categories.length
    ? raw.categories
    : defaults.categories
  ).map(cleanCategory);
  if (!categories.some((c) => c.id === 'diger')) {
    categories.push(cleanCategory({ id: 'diger', name: 'Diğer' }, categories.length));
  }
  const catIds = new Set(categories.map((c) => c.id));
  const fixCat = (o) => {
    if (!catIds.has(o.categoryId)) o.categoryId = 'diger';
    return o;
  };

  const transactions = (Array.isArray(raw.transactions) ? raw.transactions : [])
    .filter((tx) => !tx.preexisting)
    .map(cleanTransaction)
    .filter(Boolean)
    .map(fixCat);

  const recurringSrc = Array.isArray(raw.recurring)
    ? raw.recurring
    : Array.isArray(raw.subscriptions)
    ? raw.subscriptions
    : defaults.recurring;
  const recurring = recurringSrc.map(cleanRecurring).filter(Boolean).map(fixCat);

  const budget = Number(raw.budget);
  return {
    schemaVersion: SCHEMA_VERSION,
    setupDate: raw.setupDate || defaults.setupDate,
    categories,
    transactions,
    recurring,
    budget: budget > 0 ? round2(budget) : null,
    lastCategoryId: catIds.has(raw.lastCategoryId) ? raw.lastCategoryId : categories[0].id,
    lastBackupAt: raw.lastBackupAt || null
  };
}

export function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return createDefaultState();
  }
  if (!raw) {
    const seed = createDefaultState();
    saveState(seed);
    return seed;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('bozuk');
    const migrated = migrateState(parsed);
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      // Eski sürümü silmeden önce bir kopyasını sakla.
      try {
        localStorage.setItem(`${STORAGE_KEY}:yedek-v${parsed.schemaVersion || 0}`, raw);
      } catch {
        /* yer yoksa geç */
      }
      saveState(migrated);
    }
    return migrated;
  } catch {
    // Okunamayan veriyi ezmeden kenara al.
    try {
      localStorage.setItem(`${STORAGE_KEY}:okunamayan`, raw);
    } catch {
      /* geç */
    }
    const seed = createDefaultState();
    saveState(seed);
    return seed;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function parseBackupJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Dosya okunamadı: geçerli bir JSON değil.');
  }
  if (!parsed || typeof parsed !== 'object' || ![1, 2].includes(parsed.schemaVersion)) {
    throw new Error('Bu dosya bir Harcama yedeği değil.');
  }
  if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.categories)) {
    throw new Error('Yedekte harcama ya da kategori listesi eksik.');
  }
  return migrateState(parsed);
}

export function resetToDefaultState() {
  const fresh = createDefaultState();
  saveState(fresh);
  return fresh;
}
