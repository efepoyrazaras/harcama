import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths,
  recurringOccurrence,
  monthEntries,
  monthBreakdown,
  groupByDay,
  monthlyTotals,
  categoryDelta,
  monthPace,
  totalThroughDay,
  parseTrAmount,
  parseQuickText,
  recentAmounts,
  dailyTotals
} from '../js/logic.js';

// store.js localStorage'a dokunmadan da içe aktarılabilir
const { migrateState, parseBackupJson, createDefaultState } = await import('../js/store.js');

function baseState() {
  return {
    categories: [
      { id: 'yemek', name: 'Yemek', color: '#d4513a' },
      { id: 'kahve', name: 'Kahve', color: '#8a5a3c' },
      { id: 'abonelik', name: 'Abonelik', color: '#6a5acd' },
      { id: 'diger', name: 'Diğer', color: '#9aa1ab' }
    ],
    transactions: [
      { id: 't1', amount: 120, categoryId: 'yemek', date: '2026-12-03', note: '' },
      { id: 't2', amount: 45.5, categoryId: 'kahve', date: '2026-12-03', note: 'latte' },
      { id: 't3', amount: 300, categoryId: 'yemek', date: '2026-12-14', note: '' },
      { id: 't4', amount: 80, categoryId: 'kahve', date: '2026-11-02', note: '' },
      { id: 't5', amount: 200, categoryId: 'yemek', date: '2026-11-20', note: '' }
    ],
    recurring: [
      { id: 'netflix', name: 'Netflix', amount: 390, categoryId: 'abonelik', day: 1, startMonth: '2026-12', endMonth: null, active: true },
      { id: 'dt', name: 'Dijitürk', amount: 200, categoryId: 'abonelik', day: 31, startMonth: '2026-12', endMonth: '2027-01', active: true }
    ],
    budget: null
  };
}

test('addMonths yıl sınırını geçer', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addMonths('2026-03', -15), '2024-12');
});

test('sabit gider başlangıç, bitiş ve durdurmaya uyar; gün ay sonuna kısılır', () => {
  const dt = baseState().recurring[1];
  assert.equal(recurringOccurrence(dt, '2026-11'), null);
  assert.equal(recurringOccurrence(dt, '2027-02'), null);
  assert.equal(recurringOccurrence({ ...dt, endMonth: null }, '2027-02').date, '2027-02-28');
  assert.equal(recurringOccurrence({ ...dt, active: false }, '2026-12'), null);
});

test('ay dökümü elle girilenleri ve sabit giderleri toplar', () => {
  const b = monthBreakdown(baseState(), '2026-12');
  assert.equal(b.total, 120 + 45.5 + 300 + 390 + 200);
  assert.equal(b.recurringTotal, 590);
  assert.equal(b.count, 5);
  assert.deepEqual(
    b.categories.map((c) => c.categoryId),
    ['abonelik', 'yemek', 'kahve']
  );
  const share = b.categories.reduce((s, c) => s + c.share, 0);
  assert.ok(Math.abs(share - 1) < 1e-9);
});

test('kasımda sabit gider yok çünkü aralıkta başlıyor', () => {
  assert.equal(monthBreakdown(baseState(), '2026-11').total, 280);
});

test('kayıtlar yeniden eskiye sıralanır ve günlere gruplanır', () => {
  const entries = monthEntries(baseState(), '2026-12');
  assert.equal(entries[0].date, '2026-12-31');
  const groups = groupByDay(entries);
  const d3 = groups.find((g) => g.date === '2026-12-03');
  assert.equal(d3.items.length, 2);
  assert.equal(d3.total, 165.5);
});

test('altı aylık toplamlar eskiden yeniye', () => {
  const rows = monthlyTotals(baseState(), '2026-12', 6);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].month, '2026-07');
  assert.equal(rows[5].total, 1055.5);
  assert.equal(rows[4].total, 280);
});

test('kategori farkı önceki aya göre hesaplanır', () => {
  const d = categoryDelta(baseState(), '2026-12');
  const kahve = d.find((x) => x.categoryId === 'kahve');
  assert.equal(kahve.diff, -34.5);
  assert.equal(d[0].categoryId, 'abonelik');
});

test('ayın belli gününe kadar toplam', () => {
  assert.equal(totalThroughDay(baseState(), '2026-11', 14), 80);
  assert.equal(totalThroughDay(baseState(), '2026-12', 3), 390 + 120 + 45.5);
});

test('ay temposu: geçmiş, içinde bulunulan ve gelecek ay', () => {
  assert.equal(monthPace('2026-11', 300, '2026-12-15').elapsed, 30);
  const cur = monthPace('2026-12', 310, '2026-12-15');
  assert.equal(cur.elapsed, 15);
  assert.equal(cur.daily, 20.67);
  assert.equal(monthPace('2027-01', 0, '2026-12-15').elapsed, 0);
});

test('Türkçe tutar biçimleri', () => {
  assert.equal(parseTrAmount('1.234,56'), 1234.56);
  assert.equal(parseTrAmount('45,5'), 45.5);
  assert.equal(parseTrAmount('12.500'), 12500);
  assert.equal(parseTrAmount('12.5'), 12.5);
  assert.equal(parseTrAmount('₺ 300'), 300);
  assert.ok(Number.isNaN(parseTrAmount('')));
  assert.ok(Number.isNaN(parseTrAmount('abc')));
});

test('kartlı eski veri yeni şemaya taşınır, harcamalar korunur', () => {
  const old = {
    schemaVersion: 1,
    setupDate: '2026-12-14',
    pools: [{ id: 'garanti', limit: 10000 }],
    cards: [{ id: 'bonus', type: 'credit' }],
    categories: [
      { id: 'kahve', name: 'Kahve', emoji: '☕', quick: true },
      { id: 'diger', name: 'Diğer', emoji: '📦' }
    ],
    transactions: [
      { id: 'a', amount: 60, cardId: 'bonus', categoryId: 'kahve', date: '2026-12-14', installments: 1 },
      { id: 'b', amount: 1200, cardId: 'bonus', categoryId: 'giyim', date: '2026-12-10', installments: 3 },
      { id: 'c', amount: 900, cardId: 'bonus', categoryId: 'kahve', date: '2026-10-01', preexisting: true }
    ],
    subscriptions: [{ id: 'spotify', name: 'Spotify', amount: 60, cardId: 'bonus', categoryId: 'abonelik', day: 1, active: true }],
    incomes: [{ amount: 5000 }],
    payments: [{ amount: 100 }]
  };
  const s = migrateState(old);
  assert.equal(s.schemaVersion, 2);
  assert.equal(s.cards, undefined);
  assert.equal(s.pools, undefined);
  assert.equal(s.incomes, undefined);
  assert.equal(s.transactions.length, 2);
  assert.equal(s.transactions[0].cardId, undefined);
  // bilinmeyen kategori "diger"e düşer, taksit sayısı nota yazılır
  assert.equal(s.transactions[1].categoryId, 'diger');
  assert.equal(s.transactions[1].note, '3 taksit');
  assert.equal(s.recurring[0].name, 'Spotify');
  assert.equal(s.recurring[0].categoryId, 'diger');
  assert.match(s.categories[0].color, /^#[0-9a-f]{6}$/i);
});

test('yedek doğrulama', () => {
  assert.throws(() => parseBackupJson('{bozuk'), /JSON/);
  assert.throws(() => parseBackupJson('{"schemaVersion":7}'), /yedeği değil/);
  const ok = parseBackupJson(JSON.stringify(createDefaultState(new Date(2026, 11, 15))));
  assert.equal(ok.recurring.length, 5);
});

test('yazıyla hızlı ekleme', () => {
  const cats = [
    { id: 'taksi', name: 'Taksi' },
    { id: 'kahve', name: 'Kahve' },
    { id: 'ulasim', name: 'Ulaşım' },
    { id: 'saglik', name: 'Sağlık' }
  ];
  assert.deepEqual(parseQuickText('taksi 200', cats), { amount: 200, categoryId: 'taksi', note: '' });
  assert.deepEqual(parseQuickText('Taksi dedi 200 tl dedim', cats), { amount: 200, categoryId: 'taksi', note: '' });
  assert.deepEqual(parseQuickText('200tl kahve latte', cats), { amount: 200, categoryId: 'kahve', note: 'latte' });
  assert.equal(parseQuickText('ULAŞIM 45,50', cats).categoryId, 'ulasim');
  assert.equal(parseQuickText('ULAŞIM 45,50', cats).amount, 45.5);
  assert.equal(parseQuickText('sağ 1.250', cats).amount, 1250);
  assert.equal(parseQuickText('eczane 90', cats).categoryId, null);
  assert.equal(parseQuickText('taksi', cats).amount, null);
});

test('son kullanılan tutarlar tekrarsız ve yeniden eskiye', () => {
  const s = {
    transactions: [
      { amount: 200, categoryId: 'taksi', date: '2026-12-01', createdAt: 1 },
      { amount: 150, categoryId: 'taksi', date: '2026-12-02', createdAt: 2 },
      { amount: 200, categoryId: 'taksi', date: '2026-12-03', createdAt: 3 },
      { amount: 60, categoryId: 'kahve', date: '2026-12-03', createdAt: 4 }
    ]
  };
  assert.deepEqual(recentAmounts(s, 'taksi'), [200, 150]);
});

test('dailyTotals: ayın her günü, sabit giderler hariç', () => {
  const s = baseState();
  const days = dailyTotals(s, '2026-12');
  assert.equal(days.length, 31);
  assert.equal(days[0].date, '2026-12-01');
  const withRec = dailyTotals(s, '2026-12', { includeRecurring: true });
  const sum = (rows) => rows.reduce((a, r) => a + r.total, 0);
  assert.ok(sum(withRec) >= sum(days));
  const manual = s.transactions.filter((t) => t.date.startsWith('2026-12')).reduce((a, t) => a + t.amount, 0);
  assert.equal(Math.round(sum(days) * 100), Math.round(manual * 100));
  assert.equal(dailyTotals(s, '2027-02').length, 28);
});
