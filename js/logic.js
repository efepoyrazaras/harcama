/**
 * Saf yardımcılar: tarih, tutar ve aylık harcama hesapları.
 * DOM ya da localStorage kullanmaz.
 */

export function round2(value) {
  const num = Number(value) || 0;
  return Math.round((num + Number.EPSILON * Math.sign(num)) * 100) / 100;
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function todayLocalISO(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function currentLocalMonth(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function parseDateParts(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function parseMonthParts(monthStr) {
  const [y, m] = String(monthStr).split('-').map(Number);
  return { year: y, month: m };
}

export function monthOfDate(dateStr) {
  return String(dateStr).slice(0, 7);
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function addMonths(monthStr, delta) {
  const { year, month } = parseMonthParts(monthStr);
  const total = year * 12 + (month - 1) + delta;
  const newYear = Math.floor(total / 12);
  const newMonth = ((total % 12) + 12) % 12 + 1;
  return `${newYear}-${pad2(newMonth)}`;
}

export function addDays(dateStr, delta) {
  const { year, month, day } = parseDateParts(dateStr);
  return todayLocalISO(new Date(year, month - 1, day + delta));
}

export function clampDayDate(monthStr, day) {
  const { year, month } = parseMonthParts(monthStr);
  const maxDay = daysInMonth(year, month);
  const clamped = Math.max(1, Math.min(Number(day) || 1, maxDay));
  return `${year}-${pad2(month)}-${pad2(clamped)}`;
}

/** Bir sabit giderin verilen aydaki kaydı (yoksa null). */
export function recurringOccurrence(item, month) {
  if (!item || item.active === false) return null;
  if (item.startMonth && month < item.startMonth) return null;
  if (item.endMonth && month > item.endMonth) return null;
  return {
    id: `rec:${item.id}:${month}`,
    recurringId: item.id,
    note: item.name,
    amount: round2(item.amount),
    categoryId: item.categoryId || 'diger',
    date: clampDayDate(month, item.day || 1),
    recurring: true
  };
}

/** Ayın tüm harcamaları: elle girilenler + o aya düşen sabit giderler. Yeni tarih önce. */
export function monthEntries(state, month) {
  const list = [];
  for (const tx of state.transactions || []) {
    if (monthOfDate(tx.date) === month) list.push(tx);
  }
  for (const item of state.recurring || []) {
    const occ = recurringOccurrence(item, month);
    if (occ) list.push(occ);
  }
  return list.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

/** Ay toplamı ve kategori dağılımı (büyükten küçüğe). */
export function monthBreakdown(state, month) {
  const entries = monthEntries(state, month);
  let total = 0;
  let recurringTotal = 0;
  const byCat = new Map();
  for (const e of entries) {
    total = round2(total + e.amount);
    if (e.recurring) recurringTotal = round2(recurringTotal + e.amount);
    const key = e.categoryId || 'diger';
    const row = byCat.get(key) || { categoryId: key, amount: 0, count: 0 };
    row.amount = round2(row.amount + e.amount);
    row.count += 1;
    byCat.set(key, row);
  }
  const categories = [...byCat.values()]
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((r) => ({ ...r, share: total > 0 ? r.amount / total : 0 }));
  return { total, recurringTotal, count: entries.length, categories, entries };
}

/** Günlere göre gruplu liste. */
export function groupByDay(entries) {
  const groups = [];
  let current = null;
  for (const e of entries) {
    if (!current || current.date !== e.date) {
      current = { date: e.date, total: 0, items: [] };
      groups.push(current);
    }
    current.items.push(e);
    current.total = round2(current.total + e.amount);
  }
  return groups;
}

/**
 * Ayın her günü için toplam: [{ day, date, total, count }], 1'den ay sonuna.
 * Sabit giderler varsayılan olarak dahil edilmez; günlük alışkanlığı gösterir.
 */
export function dailyTotals(state, month, { includeRecurring = false } = {}) {
  const { year, month: m } = parseMonthParts(month);
  const days = Array.from({ length: daysInMonth(year, m) }, (_, i) => ({
    day: i + 1,
    date: `${month}-${String(i + 1).padStart(2, '0')}`,
    total: 0,
    count: 0
  }));
  for (const e of monthEntries(state, month)) {
    if (e.recurring && !includeRecurring) continue;
    const row = days[parseDateParts(e.date).day - 1];
    if (!row) continue;
    row.total = round2(row.total + e.amount);
    row.count += 1;
  }
  return days;
}

/** Son `count` ayın toplamları, eskiden yeniye. */
export function monthlyTotals(state, endMonth, count = 6) {
  const rows = [];
  for (let i = count - 1; i >= 0; i--) {
    const m = addMonths(endMonth, -i);
    rows.push({ month: m, total: monthBreakdown(state, m).total });
  }
  return rows;
}

function categoryTotals(state, month, throughDay) {
  const map = new Map();
  for (const e of monthEntries(state, month)) {
    if (throughDay && parseDateParts(e.date).day > throughDay) continue;
    map.set(e.categoryId, round2((map.get(e.categoryId) || 0) + e.amount));
  }
  return map;
}

/**
 * İki ay arasındaki kategori farkları, mutlak değişime göre sıralı.
 * `throughDay` verilirse iki ayın da yalnızca ilk o kadar günü karşılaştırılır
 * (devam eden ayı geçen ayın tamamıyla kıyaslamamak için).
 */
export function categoryDelta(state, month, throughDay = null) {
  const curMap = categoryTotals(state, month, throughDay);
  const prevMap = categoryTotals(state, addMonths(month, -1), throughDay);
  const ids = new Set([...curMap.keys(), ...prevMap.keys()]);
  return [...ids]
    .map((id) => {
      const a = curMap.get(id) || 0;
      const b = prevMap.get(id) || 0;
      return { categoryId: id, current: a, previous: b, diff: round2(a - b) };
    })
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
}

/**
 * Ay içindeki ilerleme: bugüne kadar geçen gün oranı ve günlük ortalama.
 * Geçmiş aylar için gün sayısı ayın tamamıdır; gelecek aylar için 0.
 */
export function monthPace(month, total, today = todayLocalISO()) {
  const { year, month: m } = parseMonthParts(month);
  const dim = daysInMonth(year, m);
  const thisMonth = monthOfDate(today);
  let elapsed;
  if (month < thisMonth) elapsed = dim;
  else if (month > thisMonth) elapsed = 0;
  else elapsed = parseDateParts(today).day;
  const daily = elapsed > 0 ? round2(total / elapsed) : 0;
  return { daysInMonth: dim, elapsed, daily, progress: elapsed / dim };
}

/** Ayın ilk `day` gününde yapılan toplam harcama (karşılaştırma için). */
export function totalThroughDay(state, month, day) {
  let total = 0;
  for (const e of monthEntries(state, month)) {
    if (parseDateParts(e.date).day <= day) total = round2(total + e.amount);
  }
  return total;
}

/** Bir kategoride en son kullanılan farklı tutarlar (yeniden eskiye). */
export function recentAmounts(state, categoryId, limit = 4) {
  const seen = new Set();
  const out = [];
  const txs = (state.transactions || [])
    .filter((t) => t.categoryId === categoryId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || (a.date < b.date ? 1 : -1));
  for (const t of txs) {
    const key = round2(t.amount);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= limit) break;
  }
  return out;
}

const trLower = (s) => String(s).toLocaleLowerCase('tr');
const FILLER = new Set(['tl', 'lira', '₺', 'dedi', 'dedim', 'için', 've']);

/**
 * "taksi 200", "200 tl kahve", "yemek 145,50 döner" gibi yazıyı çözer.
 * Kategori adı (ya da en az 3 harflik başı) ve bir tutar bulunmalı; kalan kelimeler not olur.
 */
export function parseQuickText(text, categories) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  let amount = NaN;
  let category = null;
  const rest = [];
  for (const raw of words) {
    const w = trLower(raw).replace(/[.,!?;:]+$/, (m) => (/\d/.test(raw) ? m : ''));
    if (Number.isNaN(amount)) {
      const n = parseTrAmount(w.replace(/(tl|lira|₺)$/, ''));
      if (n > 0) {
        amount = n;
        continue;
      }
    }
    if (!category && w.length >= 3) {
      const hit = categories.find((c) => {
        const name = trLower(c.name);
        return name === w || name.startsWith(w) || w.startsWith(name);
      });
      if (hit) {
        category = hit;
        continue;
      }
    }
    if (!FILLER.has(w)) rest.push(raw);
  }
  return {
    amount: amount > 0 ? amount : null,
    categoryId: category ? category.id : null,
    note: rest.join(' ').slice(0, 80)
  };
}

export function parseTrAmount(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? round2(raw) : NaN;
  }
  let s = String(raw ?? '').trim().replace(/\s+/g, '').replace(/₺|TL/gi, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) {
    // "1.234,56" -> nokta binlik, virgül ondalık
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.250" -> bin iki yüz elli
    s = s.replace(/\./g, '');
  }
  const num = Number(s);
  return Number.isFinite(num) ? round2(num) : NaN;
}
