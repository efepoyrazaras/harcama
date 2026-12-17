import { reducedMotion, spring, SPRING, EASE, springMs, project, rubberband, velocityTracker, animateFromCurrent, shake } from './motion.js';
import {
  round2,
  todayLocalISO,
  currentLocalMonth,
  addMonths,
  addDays,
  parseMonthParts,
  parseDateParts,
  monthBreakdown,
  monthEntries,
  groupByDay,
  monthlyTotals,
  categoryDelta,
  monthPace,
  totalThroughDay,
  recentAmounts,
  parseQuickText,
  parseTrAmount,
  dailyTotals
} from './logic.js';
import { uid, CATEGORY_COLORS } from './store.js';

/* ---------- Biçimlendirme ---------- */

const moneyFmt = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyFmt0 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const moneyFmt1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
// "Aralık'ta", "Nisan'da", "Eylül'de" ... Türkçe bulunma eki
const MONTH_LOC = ["Ocak'ta", "Şubat'ta", "Mart'ta", "Nisan'da", "Mayıs'ta", "Haziran'da", "Temmuz'da", "Ağustos'ta", "Eylül'de", "Ekim'de", "Kasım'da", "Aralık'ta"];
// "Kasım'a göre", "Eylül'e göre" ... yönelme eki
const MONTH_DAT = ["Ocak'a", "Şubat'a", "Mart'a", "Nisan'a", "Mayıs'a", "Haziran'a", "Temmuz'a", "Ağustos'a", "Eylül'e", "Ekim'e", "Kasım'a", "Aralık'a"];
// "Kasım'ın aynı gününe" ... tamlayan eki
const MONTH_GEN = ["Ocak'ın", "Şubat'ın", "Mart'ın", "Nisan'ın", "Mayıs'ın", "Haziran'ın", "Temmuz'un", "Ağustos'un", "Eylül'ün", "Ekim'in", "Kasım'ın", "Aralık'ın"];
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export const money = (v) => `₺${moneyFmt.format(round2(v))}`;
const money0 = (v) => `₺${moneyFmt0.format(Math.round(v))}`;
const mIdx = (month) => parseMonthParts(month).month - 1;

function moneyParts(v) {
  const [int, dec] = moneyFmt.format(round2(v)).split(',');
  return { int, dec };
}

function monthTitle(month) {
  const { year, month: m } = parseMonthParts(month);
  return { name: MONTHS[m - 1], year };
}

function dayLabel(date) {
  const today = todayLocalISO();
  if (date === today) return 'Bugün';
  if (date === addDays(today, -1)) return 'Dün';
  const { year, month, day } = parseDateParts(date);
  const wd = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  return `${day} ${MONTHS[month - 1]}, ${wd}`;
}

function shortDate(date) {
  const { month, day } = parseDateParts(date);
  return `${day} ${MONTHS_SHORT[month - 1]}`;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// iPhone/iPad Safari'de, ana ekrana eklenmeden açıldıysa
function needsInstallHint() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  let dismissed = false;
  try {
    dismissed = localStorage.getItem('harcama:kurulum-notu') === 'kapali';
  } catch {
    /* geç */
  }
  return ios && !standalone && !dismissed;
}


const ICON = {
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  up: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  down: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>',
  repeat: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
  chevron: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>'
};

/* ---------- Uygulama ---------- */

export function createUI(store) {
  const { getState, mutate, replaceState, onExport, onImportClick, onReset } = store;

  const viewEl = document.getElementById('view');
  const monthLabelEl = document.getElementById('month-label');
  const monthSwitchEl = document.getElementById('month-switch');
  const topTitleEl = document.getElementById('topbar-title');
  const topTitleH1 = topTitleEl.querySelector('h1');
  const backBtn = document.getElementById('btn-back');
  const settingsBtn = document.getElementById('btn-settings');
  const fabEl = document.getElementById('btn-add');
  const inkEl = document.getElementById('tabs-ink');
  const sheetEl = document.getElementById('sheet');
  const modalEl = document.getElementById('modal');
  const toastEl = document.getElementById('toast');

  const ui = {
    tab: 'hizli',
    month: currentLocalMonth(),
    filter: '',
    flashId: null,
    prevTab: 'ozet',
    day: null // Bu ay takviminde seçili gün (YYYY-MM-DD)
  };
  // Hızlı ekle taslağı: seçili kategori, yazılan tutar, gün
  const qa = { categoryId: null, amount: '', day: 'bugun', hint: '' };
  let heroShown = { month: null, value: 0 };
  let heroRaf = null;

  const catMap = () => new Map(getState().categories.map((c) => [c.id, c]));
  const catOf = (id) => catMap().get(id) || { id, name: 'Diğer', color: '#9aa1ab' };

  /* ----- Geçişler ----- */

  // Görünüm geçişi sırasında satır kaydırma (FLIP) çalışmasın: ekranı geçiş zaten taşıyor
  let inViewTransition = false;
  function withTransition(kind, update) {
    const run = () => {
      inViewTransition = true;
      try {
        update();
      } finally {
        inViewTransition = false;
      }
    };
    if (!document.startViewTransition) {
      run();
      return;
    }
    const root = document.documentElement;
    root.dataset.vt = kind;
    const t = document.startViewTransition(run);
    t.finished.finally(() => {
      if (root.dataset.vt === kind) delete root.dataset.vt;
    });
  }

  function go(patch, kind = 'swap') {
    const update = () => {
      Object.assign(ui, patch);
      render({ reveal: kind !== 'swap' || patch.tab !== undefined });
      if (patch.tab !== undefined) window.scrollTo(0, 0);
    };
    // Sekmeler ve aylar ekran görüntüsüyle (View Transition) geçmez: görüntü geçişi sürerken tarayıcı
    // dokunuşları yutar, art arda basışlar kaybolur. İçerik anında değişir, yenisi yönüyle birlikte belirir;
    // araya giren her dokunuş girişi baştan başlatır.
    if (kind === 'tab' || kind === 'next' || kind === 'prev') {
      update();
      const dir = kind === 'next' ? 1 : kind === 'prev' ? -1 : 0;
      enterView(dir);
      if (dir) enterMonthLabel(dir);
      return;
    }
    withTransition(kind, update);
  }

  let viewEnter = null;
  function enterView(dir = 0) {
    viewEnter?.cancel();
    const rm = reducedMotion();
    // translate (transform değil) kaydırma jestinin satır içi transform'uyla çakışmaz
    const from = dir ? `${dir * 48}px 0` : '0 8px';
    viewEnter = viewEl.animate(
      rm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: from }, { opacity: 1, translate: '0 0' }],
      rm ? { duration: 160, easing: EASE.out } : { duration: springMs(SPRING.default.response), easing: EASE.spring }
    );
    viewEnter.finished.then(() => (viewEnter = null), () => {});
  }

  // Ay adı, ayın geldiği yönden (ileri: aşağıdan, geri: yukarıdan) belirir
  function enterMonthLabel(dir) {
    monthLabelEl.getAnimations().forEach((a) => a.cancel());
    const rm = reducedMotion();
    monthLabelEl.animate(
      rm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateY(${dir > 0 ? 14 : -14}px)` }, { opacity: 1, transform: 'none' }],
      rm ? { duration: 160, easing: EASE.out } : { duration: springMs(SPRING.default.response), easing: EASE.spring }
    );
  }

  function shiftMonth(delta) {
    go({ month: addMonths(ui.month, delta), filter: ui.tab === 'hareketler' ? ui.filter : '' }, delta > 0 ? 'next' : 'prev');
  }

  /* ----- Ana çizim ----- */

  /* Liste değişince satırlar yeni yerlerine sıçramadan kayar (FLIP: önce ölç, çiz, farkı geri sar). */
  const FLIP_SEL = '.entry, .cat-row, .day-head, .block-title, .set-row, .delta, .empty';
  let lastFlipKey = '';
  const flipKeyOf = (el) => `${el.className.split(' ')[0]}:${el.dataset.entry || el.dataset.id || el.dataset.cat || el.textContent.trim().slice(0, 40)}`;

  function measureFlip() {
    const map = new Map();
    const vh = window.innerHeight;
    viewEl.querySelectorAll(FLIP_SEL).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      // Kayan bir satır yeniden ölçülürse o anki (ekrandaki) konumu alınır: yarıda kesilen kayma devam eder
      map.set(flipKeyOf(el), r.top);
    });
    return map;
  }

  function playFlip(before) {
    const vh = window.innerHeight;
    viewEl.querySelectorAll(FLIP_SEL).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      const top = before.get(flipKeyOf(el));
      if (top === undefined) {
        if (!el.classList.contains('is-new')) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE.out, delay: 60, fill: 'backwards' });
        return;
      }
      const dy = top - r.top;
      if (Math.abs(dy) < 1) return;
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: springMs(SPRING.default.response), easing: EASE.spring });
    });
  }

  function render({ reveal = false } = {}) {
    const state = getState();
    const flipKey = `${ui.tab}|${ui.month}`;
    const flipBefore = !reveal && !inViewTransition && flipKey === lastFlipKey && !reducedMotion() ? measureFlip() : null;
    lastFlipKey = flipKey;
    const isSettings = ui.tab === 'ayarlar';
    const isQuick = ui.tab === 'hizli';

    monthSwitchEl.hidden = isSettings || isQuick;
    topTitleEl.hidden = !(isSettings || isQuick);
    topTitleH1.textContent = isQuick ? 'Hızlı ekle' : 'Ayarlar';
    backBtn.hidden = !isSettings;
    settingsBtn.hidden = isSettings;
    fabEl.classList.toggle('is-away', isSettings || isQuick);
    document.body.dataset.tab = ui.tab;

    const { name, year } = monthTitle(ui.month);
    const isNow = ui.month === currentLocalMonth();
    monthLabelEl.innerHTML = `<span class="ml-name">${name}</span> <span class="ml-year">${year}</span>${
      isNow ? '' : '<span class="ml-back">bu aya dön</span>'
    }`;
    monthLabelEl.setAttribute('aria-label', `${name} ${year}${isNow ? '' : ', bu aya dönmek için dokun'}`);
    monthLabelEl.disabled = isNow;

    document.querySelectorAll('.tab').forEach((btn, i) => {
      const on = btn.dataset.tab === ui.tab;
      btn.classList.toggle('is-on', on);
      if (on) {
        btn.setAttribute('aria-current', 'page');
        inkEl.style.setProperty('--i', i);
      } else btn.removeAttribute('aria-current');
    });
    inkEl.classList.toggle('is-hidden', isSettings);

    viewEl.classList.toggle('reveal', reveal && !reducedMotion());
    if (ui.tab === 'ozet') viewEl.innerHTML = viewOzet(state);
    else if (ui.tab === 'hareketler') viewEl.innerHTML = viewHareketler(state);
    else if (ui.tab === 'rapor') viewEl.innerHTML = viewRapor(state);
    else if (ui.tab === 'hizli') viewEl.innerHTML = viewHizli(state);
    else viewEl.innerHTML = viewAyarlar(state);

    afterRender();
    if (flipBefore) playFlip(flipBefore);
  }

  function afterRender() {
    const heroEl = viewEl.querySelector('[data-hero]');
    if (heroEl) {
      const target = Number(heroEl.dataset.hero);
      // Sayaç yarıdaysa ekranda görünen değerden devam et
      const from = heroShown.month === ui.month ? heroShown.display ?? heroShown.value : target;
      heroShown = { month: ui.month, value: target, display: from };
      countUp(heroEl, from, target);
    }
    if (ui.flashId) {
      const row = viewEl.querySelector(`[data-entry="${CSS.escape(ui.flashId)}"]`);
      row?.classList.add('is-new');
      ui.flashId = null;
    }
    // Açılış animasyonları bitince (süre tahmini değil, gerçek bitiş) sınıfı kaldır: yarıda kesilmezler
    if (viewEl.classList.contains('reveal')) {
      const token = (afterRender.token = {});
      const settle = () => {
        if (afterRender.token !== token) return;
        const running = (viewEl.getAnimations?.({ subtree: true }) || []).filter((a) => a.playState !== 'finished');
        if (!running.length) viewEl.classList.remove('reveal');
        else Promise.allSettled(running.map((a) => a.finished)).then(settle);
      };
      // Animasyonlar ancak ilk çizimden sonra oluşur (görünüm geçişi içinde de)
      requestAnimationFrame(() => requestAnimationFrame(settle));
    }
  }

  function setHero(el, v) {
    heroShown.display = v;
    const { int, dec } = moneyParts(v);
    el.innerHTML = `<span class="cur">₺</span>${int}<span class="dec">,${dec}</span>`;
    el.setAttribute('aria-label', money(Number(el.dataset.hero)));
  }

  function countUp(el, from, to) {
    cancelAnimationFrame(heroRaf);
    if (from === to || reducedMotion()) {
      setHero(el, to);
      return;
    }
    const start = performance.now();
    const dur = 520;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - t, 4);
      setHero(el, t >= 1 ? to : from + (to - from) * e);
      if (t < 1) heroRaf = requestAnimationFrame(tick);
    };
    setHero(el, from);
    heroRaf = requestAnimationFrame(tick);
  }

  /* ----- Ortak parçalar ----- */

  function entryRow(e, { showDate = false } = {}) {
    const c = catOf(e.categoryId);
    const title = e.note || c.name;
    const sub = [e.note ? c.name : '', showDate ? shortDate(e.date) : ''].filter(Boolean).join(', ');
    const action = e.recurring ? `data-action="edit-recurring" data-id="${esc(e.recurringId)}"` : `data-action="edit-entry" data-id="${esc(e.id)}"`;
    return `
      <li>
        <button type="button" class="entry" ${action} data-entry="${esc(e.id)}" style="--c:${c.color}">
          <span class="entry-mark" aria-hidden="true"></span>
          <span class="entry-text">
            <span class="entry-title">${esc(title)}</span>
            ${sub || e.recurring ? `<span class="entry-sub">${e.recurring ? `<span class="tag">${ICON.repeat}Sabit</span>` : ''}${esc(sub)}</span>` : ''}
          </span>
          <span class="entry-amt num">${money(e.amount)}</span>
        </button>
      </li>`;
  }

  /* ----- Gün gün takvim ----- */

  // Hücrede ₺ olmadan kısa tutar: 450, 1.250, 12,5b
  function shortAmount(v) {
    if (v >= 10000) return `${moneyFmt1.format(v / 1000)}b`;
    return moneyFmt0.format(Math.round(v));
  }

  function calendarDay(state, month) {
    if (ui.day && ui.day.startsWith(month)) return ui.day;
    return month === currentLocalMonth() ? todayLocalISO() : null;
  }

  function dayDetail(state, date) {
    if (!date) return '<p class="cal-empty muted">Ne harcadığını görmek için bir güne dokun.</p>';
    const items = monthEntries(state, date.slice(0, 7)).filter((e) => e.date === date);
    const total = items.reduce((s, e) => round2(s + e.amount), 0);
    return `
      <div class="cal-detail-head">
        <h3>${dayLabel(date)}</h3>
        <span class="num">${money(total)}</span>
      </div>
      ${
        items.length
          ? `<ul class="entry-list">${items.map((e) => entryRow(e)).join('')}</ul>`
          : `<p class="cal-empty muted">${date > todayLocalISO() ? 'Bu gün henüz gelmedi.' : 'Bu gün harcama yok.'}</p>`
      }`;
  }

  function viewCalendar(state, month) {
    const days = dailyTotals(state, month);
    const today = todayLocalISO();
    const isFutureMonth = month > currentLocalMonth();
    if (isFutureMonth) return '';
    const max = Math.max(0, ...days.map((d) => d.total));
    const { year, month: m } = parseMonthParts(month);
    const lead = (new Date(year, m - 1, 1).getDay() + 6) % 7; // Pazartesi başlar
    const selected = calendarDay(state, month);

    const spent = days.filter((d) => d.total > 0);
    const top = spent.reduce((a, d) => (!a || d.total > a.total ? d : a), null);
    const hasRec = (state.recurring || []).some((r) => r.active !== false);

    const cells = days
      .map((d, i) => {
        const future = d.date > today;
        // Karekök ölçek: tek büyük gün diğerlerini görünmez yapmasın
        const level = max > 0 ? Math.sqrt(d.total / max) : 0;
        const cls = ['cal-day', d.total > 0 ? 'has' : '', d.date === today ? 'is-today' : '', future ? 'is-future' : '', d.date === selected ? 'is-on' : '']
          .filter(Boolean)
          .join(' ');
        const label = `${d.day} ${MONTHS[m - 1]}: ${d.total > 0 ? money(d.total) : future ? 'henüz gelmedi' : 'harcama yok'}`;
        return `<button type="button" class="${cls}" data-action="pick-day" data-date="${d.date}" style="--lv:${level.toFixed(3)};--i:${i}" aria-pressed="${d.date === selected}" aria-label="${esc(label)}"${future ? ' disabled' : ''}>
            <span class="cal-n">${d.day}</span>
            ${d.total > 0 ? `<span class="cal-amt num">${shortAmount(d.total)}</span>` : ''}
          </button>`;
      })
      .join('');

    const note = [
      top ? `En çok ${top.day} ${MONTH_LOC[m - 1]}, ${money0(top.total)}.` : '',
      spent.length ? `${spent.length} günde harcama var.` : '',
      hasRec ? 'Sabit giderler hariç.' : ''
    ]
      .filter(Boolean)
      .join(' ');

    return `
      <section class="block cal-block">
        <h2 class="block-title">Gün gün</h2>
        ${note ? `<p class="small muted cal-note">${note}</p>` : ''}
        <div class="cal-week" aria-hidden="true"><span>Pt</span><span>Sa</span><span>Ça</span><span>Pe</span><span>Cu</span><span>Ct</span><span>Pz</span></div>
        <div class="cal-grid" role="group" aria-label="${MONTHS[m - 1]} günleri">
          ${lead ? `<span class="cal-pad" style="grid-column:span ${lead}"></span>` : ''}
          ${cells}
        </div>
        <div class="cal-detail" aria-live="polite">${dayDetail(state, selected)}</div>
      </section>`;
  }

  /* ===== Bu ay ===== */

  function viewOzet(state) {
    const month = ui.month;
    const b = monthBreakdown(state, month);
    const pace = monthPace(month, b.total);
    const isNow = month === currentLocalMonth();
    const prev = addMonths(month, -1);
    const isFuture = month > currentLocalMonth();

    // Karşılaştırma cümlesi
    let compare = '';
    if (!isFuture) {
      const prevRef = isNow ? totalThroughDay(state, prev, pace.elapsed) : monthBreakdown(state, prev).total;
      const diff = round2(b.total - prevRef);
      const who = isNow ? `${MONTH_GEN[mIdx(prev)]} aynı gününe` : MONTH_DAT[mIdx(prev)];
      if (prevRef > 0 && Math.abs(diff) >= 1) {
        compare = `<p class="hero-compare ${diff > 0 ? 'is-more' : 'is-less'}">
          <span class="arrow">${diff > 0 ? ICON.up : ICON.down}</span>
          ${who} göre ${money0(Math.abs(diff))} ${diff > 0 ? 'fazla' : 'az'}
        </p>`;
      }
    }

    // Bütçe
    const budget = state.budget;
    const over = budget && b.total > budget;
    const fillRatio = budget ? Math.min(1, b.total / budget) : 1;
    let budgetLine = '';
    if (budget) {
      const left = round2(budget - b.total);
      const daysLeft = isNow ? pace.daysInMonth - pace.elapsed + 1 : 0;
      budgetLine = over
        ? `<p class="budget-line is-over">Bütçeyi ${money0(-left)} aştın</p>`
        : `<p class="budget-line">${money0(budget)} bütçeden ${money0(left)} kaldı${
            isNow && daysLeft > 0 ? `, günde ${money0(left / daysLeft)} harcayabilirsin` : ''
          }</p>`;
    }

    const segs = b.categories
      .map((r) => {
        const c = catOf(r.categoryId);
        return `<span class="seg" style="--c:${c.color};flex-grow:${r.amount}"></span>`;
      })
      .join('');

    const band = `
      <div class="band ${b.total === 0 ? 'is-empty' : ''} ${over ? 'is-over' : ''}" aria-hidden="true">
        <div class="band-fill" style="--fill:${fillRatio}">${segs}</div>
      </div>`;

    const catRows = b.categories
      .map((r, i) => {
        const c = catOf(r.categoryId);
        const pct = Math.round(r.share * 100);
        return `
          <li style="--i:${i}">
            <button type="button" class="cat-row" data-action="filter" data-cat="${esc(c.id)}" style="--c:${c.color};--w:${(r.amount / b.categories[0].amount).toFixed(4)}">
              <span class="cat-dot" aria-hidden="true"></span>
              <span class="cat-name">${esc(c.name)}<span class="cat-count">${r.count} kayıt</span></span>
              <span class="cat-pct num">%${pct || '<1'}</span>
              <span class="cat-amt num">${money(r.amount)}</span>
              <span class="cat-bar" aria-hidden="true"><span></span></span>
            </button>
          </li>`;
      })
      .join('');

    const quick = state.categories
      .filter((c) => c.quick)
      .map((c) => `<button type="button" class="chip" data-action="quick" data-cat="${esc(c.id)}" style="--c:${c.color}"><span class="chip-dot" aria-hidden="true"></span>${esc(c.name)}</button>`)
      .join('');

    const recent = b.entries.filter((e) => !e.recurring).slice(0, 4);

    const backupNudge =
      state.transactions.length >= 5 && (!state.lastBackupAt || Date.now() - new Date(state.lastBackupAt).getTime() > 14 * 864e5)
        ? `<div class="nudge"><p>${state.lastBackupAt ? 'Son yedeğin iki haftadan eski.' : 'Kayıtların yalnızca bu cihazda duruyor.'}</p><button type="button" class="link" data-action="export">Yedek al</button></div>`
        : '';

    const heroLabel = isFuture
      ? `${MONTH_LOC[mIdx(month)]} şimdiden görünen`
      : `${MONTH_LOC[mIdx(month)]} harcadığın`;

    return `
      <section class="hero">
        <p class="hero-label">${heroLabel}</p>
        <p class="hero-amount num" data-hero="${b.total}"></p>
        ${compare}
        ${band}
        ${budgetLine}
        ${
          !isFuture && b.total > 0
            ? `<p class="hero-meta">${isNow ? `Ayın ${pace.elapsed}. günü, günde ortalama ${money0(pace.daily)}` : `Günde ortalama ${money0(pace.daily)}`}${
                b.recurringTotal > 0 ? `. ${money0(b.recurringTotal)} sabit giderlerden.` : ''
              }</p>`
            : ''
        }
      </section>

      ${quick ? `<section class="quick" aria-label="Hızlı ekle"><div class="chip-row">${quick}</div></section>` : ''}

      ${backupNudge}

      ${viewCalendar(state, month)}

      <section class="block">
        <h2 class="block-title">Neye harcadın</h2>
        ${
          catRows
            ? `<ul class="cat-list">${catRows}</ul>`
            : `<div class="empty"><p>${isNow ? 'Bu ay henüz bir şey eklemedin.' : 'Bu ayda kayıt yok.'}</p><p class="muted">Sağ alttaki artıyla ya da yukarıdaki kategorilerden birine dokunarak ekleyebilirsin.</p></div>`
        }
      </section>

      ${
        recent.length
          ? `<section class="block">
              <div class="block-head">
                <h2 class="block-title">Son eklenenler</h2>
                <button type="button" class="link" data-action="tab" data-tab="hareketler">Hepsi (${b.count})</button>
              </div>
              <ul class="entry-list">${recent.map((e) => entryRow(e, { showDate: true })).join('')}</ul>
            </section>`
          : ''
      }
    `;
  }

  /* ===== Hareketler ===== */

  function viewHareketler(state) {
    const b = monthBreakdown(state, ui.month);
    const filtered = ui.filter ? b.entries.filter((e) => e.categoryId === ui.filter) : b.entries;
    const groups = groupByDay(filtered);
    const filterTotal = filtered.reduce((s, e) => round2(s + e.amount), 0);

    const chips = [
      `<button type="button" class="chip ${ui.filter ? '' : 'is-on'}" data-action="filter-set" data-cat="" aria-pressed="${!ui.filter}">Hepsi</button>`,
      ...b.categories.map((r) => {
        const c = catOf(r.categoryId);
        const on = ui.filter === c.id;
        return `<button type="button" class="chip ${on ? 'is-on' : ''}" data-action="filter-set" data-cat="${esc(c.id)}" aria-pressed="${on}" style="--c:${c.color}"><span class="chip-dot" aria-hidden="true"></span>${esc(c.name)}</button>`;
      })
    ].join('');

    const list = groups
      .map(
        (g) => `
        <section class="day">
          <h3 class="day-head"><span>${dayLabel(g.date)}</span><span class="num">${money(g.total)}</span></h3>
          <ul class="entry-list">${g.items.map((e) => entryRow(e)).join('')}</ul>
        </section>`
      )
      .join('');

    const fc = ui.filter ? catOf(ui.filter) : null;
    return `
      <div class="list-head">
        <p class="list-sum"><span class="num">${money(filterTotal)}</span> ${fc ? `${esc(fc.name)} için` : 'toplam'}, ${filtered.length} kayıt</p>
        ${b.categories.length > 1 || ui.filter ? `<div class="chip-row scroll">${chips}</div>` : ''}
      </div>
      ${
        list ||
        `<div class="empty"><p>${MONTH_LOC[mIdx(ui.month)]} kayıt yok.</p><p class="muted">Eklediğin her harcama burada gün gün listelenir.</p></div>`
      }
    `;
  }

  /* ===== Karşılaştır ===== */

  function viewRapor(state) {
    const rows = monthlyTotals(state, ui.month, 6);
    const max = Math.max(1, ...rows.map((r) => r.total));
    const nonZero = rows.filter((r) => r.total > 0);
    const avg = nonZero.length ? nonZero.reduce((s, r) => s + r.total, 0) / nonZero.length : 0;
    const budget = state.budget;

    const cols = rows
      .map((r, i) => {
        const sel = r.month === ui.month;
        return `
          <button type="button" class="col ${sel ? 'is-sel' : ''}" data-action="pick-month" data-month="${r.month}" style="--h:${r.total / max};--i:${i}" aria-label="${monthTitle(r.month).name}: ${money(r.total)}">
            <span class="col-val num">${r.total ? money0(r.total) : '—'}</span>
            <span class="col-bar"><span></span></span>
            <span class="col-label">${MONTHS_SHORT[mIdx(r.month)]}</span>
          </button>`;
      })
      .join('');

    const isNow = ui.month === currentLocalMonth();
    const todayDay = parseDateParts(todayLocalISO()).day;
    const deltas = categoryDelta(state, ui.month, isNow ? todayDay : null).filter((d) => Math.abs(d.diff) >= 1);
    const prevIdx = mIdx(addMonths(ui.month, -1));
    const deltaTitle = isNow
      ? `İlk ${todayDay} gün, ${MONTH_GEN[prevIdx]} ilk ${todayDay} günüyle`
      : `${MONTH_DAT[prevIdx]} göre değişen`;
    const deltaRows = deltas
      .map((d) => {
        const c = catOf(d.categoryId);
        const more = d.diff > 0;
        return `
          <li class="delta" style="--c:${c.color}">
            <span class="cat-dot" aria-hidden="true"></span>
            <span class="delta-name">${esc(c.name)}<span class="delta-from num">${money0(d.previous)} → ${money0(d.current)}</span></span>
            <span class="delta-diff num ${more ? 'is-more' : 'is-less'}">${more ? ICON.up : ICON.down}${money0(Math.abs(d.diff))}</span>
          </li>`;
      })
      .join('');

    const top = monthEntries(state, ui.month)
      .slice()
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return `
      <section class="block">
        <h2 class="block-title">Son altı ay</h2>
        <div class="chart" style="--avg:${avg / max}">
          ${avg > 0 ? `<span class="avg-line" aria-hidden="true"><span>ort. ${money0(avg)}</span></span>` : ''}
          ${budget && budget <= max ? `<span class="budget-mark" style="--b:${budget / max}" aria-hidden="true"></span>` : ''}
          ${cols}
        </div>
        <p class="muted small">Bir aya dokunarak o ayı aç.</p>
      </section>

      <section class="block">
        <h2 class="block-title">${deltaTitle}</h2>
        ${deltaRows ? `<ul class="delta-list">${deltaRows}</ul>` : `<div class="empty"><p class="muted">İki ay arasında karşılaştırılacak fark yok.</p></div>`}
      </section>

      ${
        top.length
          ? `<section class="block">
              <h2 class="block-title">${MONTH_LOC[mIdx(ui.month)]} en büyük kalemler</h2>
              <ul class="entry-list">${top.map((e) => entryRow(e, { showDate: true })).join('')}</ul>
            </section>`
          : ''
      }
    `;
  }

  /* ===== Ayarlar ===== */

  function viewAyarlar(state) {
    const cats = state.categories
      .map(
        (c) => `
        <li>
          <button type="button" class="set-row" data-action="edit-cat" data-id="${esc(c.id)}" style="--c:${c.color}">
            <span class="cat-dot" aria-hidden="true"></span>
            <span class="set-main">${esc(c.name)}${c.quick ? '<span class="tag">Hızlı</span>' : ''}</span>
            ${ICON.chevron}
          </button>
        </li>`
      )
      .join('');

    const recs = state.recurring
      .map((r) => {
        const c = catOf(r.categoryId);
        const until = r.endMonth ? `, ${MONTHS_SHORT[mIdx(r.endMonth)]} ${parseMonthParts(r.endMonth).year} sonuna kadar` : '';
        return `
        <li>
          <button type="button" class="set-row ${r.active ? '' : 'is-off'}" data-action="edit-recurring" data-id="${esc(r.id)}" style="--c:${c.color}">
            <span class="cat-dot" aria-hidden="true"></span>
            <span class="set-main">${esc(r.name)}<span class="set-sub">Her ayın ${r.day}. günü${until}${r.active ? '' : ', durduruldu'}</span></span>
            <span class="num set-amt">${money(r.amount)}</span>
          </button>
        </li>`;
      })
      .join('');
    const recTotal = state.recurring
      .filter((r) => r.active && (!r.endMonth || r.endMonth >= currentLocalMonth()))
      .reduce((s, r) => round2(s + r.amount), 0);

    const backupInfo = state.lastBackupAt
      ? `Son yedek ${shortDate(state.lastBackupAt.slice(0, 10))} tarihinde alındı.`
      : 'Henüz yedek almadın.';

    return `
      <section class="block">
        <h2 class="block-title">Aylık bütçe</h2>
        <form class="budget-form" data-form="budget">
          <label class="field-inline">
            <span class="cur">₺</span>
            <input type="text" inputmode="decimal" name="budget" placeholder="Bütçe yok" value="${state.budget ? moneyFmt.format(state.budget) : ''}" aria-label="Aylık bütçe tutarı" autocomplete="off">
          </label>
          <button type="submit" class="btn btn-quiet">Kaydet</button>
        </form>
        <p class="muted small">Girersen ana ekrandaki şerit bütçeye göre dolar. Boş bırakırsan bütçe kapanır.</p>
      </section>

      <section class="block">
        <div class="block-head">
          <h2 class="block-title">Sabit giderler</h2>
          <button type="button" class="link" data-action="new-recurring">Yeni ekle</button>
        </div>
        <p class="muted small">Her ay kendiliğinden harcamalarına eklenir. Şu an aylık ${money(recTotal)}.</p>
        ${recs ? `<ul class="set-list">${recs}</ul>` : ''}
      </section>

      <section class="block">
        <div class="block-head">
          <h2 class="block-title">Kategoriler</h2>
          <button type="button" class="link" data-action="new-cat">Yeni ekle</button>
        </div>
        <p class="muted small">"Hızlı" işaretliler ana ekranda tek dokunuşla açılır.</p>
        <ul class="set-list">${cats}</ul>
      </section>

      <section class="block">
        <h2 class="block-title">Yedek</h2>
        <p class="muted small">Kayıtların hiçbir sunucuya gönderilmez, yalnızca bu telefonda durur. Telefonu değiştirir ya da uygulamayı silersen kaybolmasın diye ara sıra yedeği Dosyalar'a kaydet. ${backupInfo}</p>
        <div class="btn-pair">
          <button type="button" class="btn btn-quiet" data-action="export">Yedeği kaydet</button>
          <button type="button" class="btn btn-quiet" data-action="import">Yedekten geri yükle</button>
        </div>
      </section>

      <section class="block danger-zone">
        <button type="button" class="link link-danger" data-action="reset">Tüm kayıtları sil</button>
      </section>
    `;
  }

  /* ===== Hızlı ekle ===== */

  function qaDisplay(raw) {
    if (!raw) return { int: '0', dec: '' };
    const [i, d] = raw.split(',');
    const int = moneyFmt0.format(Number(i || 0));
    return { int, dec: d !== undefined ? `,${d}` : '' };
  }

  function viewHizli(state) {
    const today = todayLocalISO();
    const todays = state.transactions
      .filter((t) => t.date === today)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const todayTotal = todays.reduce((s, t) => round2(s + t.amount), 0);
    const cat = qa.categoryId ? catOf(qa.categoryId) : null;

    const textForm = `
      <form class="qa-text" data-form="qtext" autocomplete="off">
        <label class="qa-text-field">
          <span class="sr-only">Yazarak ekle</span>
          <input name="q" type="text" placeholder="taksi 200" enterkeyhint="send" autocapitalize="off" spellcheck="false">
        </label>
        <button type="submit" class="btn btn-quiet">Ekle</button>
      </form>
      <p class="qa-hint ${qa.hint ? 'is-on' : ''}" role="status">${esc(qa.hint || 'Kategori ve tutarı yazıp gönder, ya da aşağıdan seç.')}</p>`;

    let body;
    if (!cat) {
      const tiles = [...state.categories]
        .sort((a, b) => Number(b.quick) - Number(a.quick))
        .map(
          (c, i) => `
          <button type="button" class="qa-tile" data-action="qa-cat" data-cat="${esc(c.id)}" style="--c:${c.color};--i:${i}">
            <span class="qa-tile-mark" aria-hidden="true"></span>
            <span>${esc(c.name)}</span>
          </button>`
        )
        .join('');
      body = `
        <section class="qa-step" aria-label="Kategori seç">
          <h2 class="block-title">${qa.amount ? `${money(parseTrAmount(qa.amount))} neye gitti?` : 'Neye harcadın?'}</h2>
          <div class="qa-grid">${tiles}</div>
        </section>`;
    } else {
      const { int, dec } = qaDisplay(qa.amount);
      const recents = recentAmounts(state, cat.id, 4)
        .map((a) => `<button type="button" class="chip" data-action="qa-preset" data-amount="${a}">${Number.isInteger(a) ? money0(a) : money(a)}</button>`)
        .join('');
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'sil']
        .map((k) =>
          k === 'sil'
            ? `<button type="button" class="key key-fn" data-key="sil" aria-label="Son rakamı sil"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12z"/><path d="M17 9.5l-5 5M12 9.5l5 5"/></svg></button>`
            : `<button type="button" class="key ${k === ',' ? 'key-fn' : ''}" data-key="${k}">${k}</button>`
        )
        .join('');
      body = `
        <section class="qa-step qa-pad" style="--c:${cat.color}" aria-label="Tutar gir">
          <div class="qa-display">
            <button type="button" class="qa-cat" data-action="qa-back" aria-label="${esc(cat.name)}, kategoriyi değiştir">
              <span class="chip-dot" aria-hidden="true"></span>${esc(cat.name)}<span class="qa-change">değiştir</span>
            </button>
            <p class="qa-amount num ${qa.amount ? '' : 'is-empty'}" aria-live="polite"><span class="cur">₺</span><span data-qa-int>${int}</span><span class="dec" data-qa-dec>${dec}</span></p>
          </div>
          ${recents ? `<div class="chip-row scroll qa-recent" aria-label="Son kullandığın tutarlar">${recents}</div>` : ''}
          <div class="keypad">${keys}</div>
          <div class="qa-foot">
            <div class="seg-toggle" role="group" aria-label="Gün">
              <button type="button" class="${qa.day === 'bugun' ? 'is-on' : ''}" data-action="qa-day" data-day="bugun" aria-pressed="${qa.day === 'bugun'}">Bugün</button>
              <button type="button" class="${qa.day === 'dun' ? 'is-on' : ''}" data-action="qa-day" data-day="dun" aria-pressed="${qa.day === 'dun'}">Dün</button>
            </div>
            <button type="button" class="btn btn-primary qa-add" data-action="qa-add" ${qa.amount ? '' : 'disabled'}>Ekle</button>
          </div>
        </section>`;
    }

    const installHint = needsInstallHint()
      ? `<div class="install-hint" role="note">
          <p><strong>Uygulama gibi kullanmak için:</strong> alttaki Paylaş düğmesine dokun, sonra <strong>Ana Ekrana Ekle</strong>'yi seç.</p>
          <p class="muted small">Kayıtlarını ana ekrandaki uygulamaya gir. iPhone, Safari'deki sayfayla uygulamanın verilerini ayrı tutar.</p>
          <button type="button" class="link" data-action="hide-install">Anladım</button>
        </div>`
      : '';

    return `
      ${installHint}
      ${textForm}
      ${body}
      <section class="block">
        <div class="block-head">
          <h2 class="block-title">Bugün</h2>
          <span class="num muted">${todays.length ? money(todayTotal) : ''}</span>
        </div>
        ${
          todays.length
            ? `<ul class="entry-list">${todays.map((e) => entryRow(e)).join('')}</ul>`
            : '<p class="muted small">Bugün henüz bir şey eklemedin.</p>'
        }
      </section>`;
  }

  function qaRefreshAmount() {
    const intEl = viewEl.querySelector('[data-qa-int]');
    if (!intEl) return;
    const { int, dec } = qaDisplay(qa.amount);
    intEl.textContent = int;
    viewEl.querySelector('[data-qa-dec]').textContent = dec;
    viewEl.querySelector('.qa-amount').classList.toggle('is-empty', !qa.amount);
    viewEl.querySelector('.qa-add').disabled = !qa.amount;
  }

  function qaPress(k) {
    let a = qa.amount;
    if (k === 'sil') a = a.slice(0, -1);
    else if (k === ',') {
      if (!a.includes(',')) a = (a || '0') + ',';
    } else {
      const [i, d] = a.split(',');
      if (d !== undefined && d.length >= 2) return;
      if (d === undefined && (i || '').replace(/^0+/, '').length >= 7) return;
      a = a === '0' ? k : a + k;
    }
    qa.amount = a;
    qaRefreshAmount();
    const amt = viewEl.querySelector('.qa-amount');
    if (!reducedMotion()) amt?.animate?.([{ transform: 'scale(1.035)' }, { transform: 'none' }], { duration: springMs(SPRING.quick.response), easing: EASE.spring });
  }

  function qaKey(key) {
    if (/^\d$/.test(key)) qaPress(key);
    else if (key === ',' || key === '.') qaPress(',');
    else if (key === 'Backspace') qaPress('sil');
    else if (key === 'Enter') qaAdd();
    else if (key === 'Escape') qaBack();
    else return false;
    return true;
  }

  function qaSwap(update) {
    withTransition('qa', () => {
      update();
      render();
    });
  }

  function qaBack() {
    qaSwap(() => {
      qa.categoryId = null;
      qa.hint = '';
    });
  }

  function addQuick(amount, categoryId, note = '') {
    const today = todayLocalISO();
    const date = qa.day === 'dun' ? addDays(today, -1) : today;
    const id = uid('tx');
    mutate((s) => {
      s.transactions.push({ id, amount, categoryId, date, note, createdAt: Date.now() });
      s.lastCategoryId = categoryId;
    });
    const c = catOf(categoryId);
    ui.flashId = id;
    qaSwap(() => {
      qa.categoryId = null;
      qa.amount = '';
      qa.hint = '';
      qa.day = 'bugun';
    });
    toast(`${c.name} ${money(amount)} eklendi${date !== today ? ' (dün)' : ''}.`, {
      label: 'Geri al',
      run: () => {
        mutate((s) => {
          s.transactions = s.transactions.filter((t) => t.id !== id);
        });
        render();
      }
    });
  }

  function qaAdd() {
    const amount = parseTrAmount(qa.amount);
    if (!(amount > 0) || !qa.categoryId) return;
    addQuick(amount, qa.categoryId);
  }

  viewEl.addEventListener('click', (ev) => {
    if (ui.tab !== 'hizli') return;
    const key = ev.target.closest('[data-key]');
    if (key) {
      qaPress(key.dataset.key);
      return;
    }
    const el = ev.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'qa-cat':
        qaSwap(() => {
          qa.categoryId = el.dataset.cat;
          qa.hint = '';
        });
        break;
      case 'qa-back':
        qaBack();
        break;
      case 'qa-preset':
        qa.amount = moneyFmt.format(Number(el.dataset.amount)).replace(/\./g, '').replace(/,00$/, '');
        qaRefreshAmount();
        break;
      case 'qa-day':
        qa.day = el.dataset.day;
        viewEl.querySelectorAll('[data-action="qa-day"]').forEach((b) => {
          const on = b.dataset.day === qa.day;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
        });
        break;
      case 'qa-add':
        qaAdd();
        break;
      case 'hide-install':
        try {
          localStorage.setItem('harcama:kurulum-notu', 'kapali');
        } catch {
          /* geç */
        }
        el.closest('.install-hint')?.remove();
        break;
    }
  });

  viewEl.addEventListener('submit', (ev) => {
    const form = ev.target.closest('[data-form="qtext"]');
    if (!form) return;
    ev.preventDefault();
    const text = form.q.value;
    const { amount, categoryId, note } = parseQuickText(text, getState().categories);
    if (amount && categoryId) {
      form.q.value = '';
      addQuick(amount, categoryId, note);
      return;
    }
    if (categoryId) {
      qaSwap(() => {
        qa.categoryId = categoryId;
        qa.hint = 'Tutarı gir.';
      });
      return;
    }
    if (amount) {
      qaSwap(() => {
        qa.amount = String(amount).replace('.', ',');
        qa.categoryId = null;
        qa.hint = `${money(amount)} için kategoriyi seç.`;
      });
      return;
    }
    qa.hint = text.trim() ? `"${text.trim()}" anlaşılamadı. Örnek: taksi 200` : 'Örnek: taksi 200';
    const hint = viewEl.querySelector('.qa-hint');
    hint.textContent = qa.hint;
    hint.classList.add('is-on');
    shake(form);
  });

  function pickDay(date) {
    if (ui.day === date) return;
    ui.day = date;
    viewEl.querySelectorAll('.cal-day').forEach((b) => {
      const on = b.dataset.date === ui.day;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const box = viewEl.querySelector('.cal-detail');
    if (!box) return;
    box.innerHTML = dayDetail(getState(), ui.day);
    if (!reducedMotion()) {
      box.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: springMs(SPRING.default.response), easing: EASE.spring });
    }
  }

  /* ---------- Olaylar ---------- */

  viewEl.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || !viewEl.contains(el)) return;
    const { action, id, cat } = el.dataset;
    switch (action) {
      case 'quick':
        openEntrySheet({ categoryId: cat });
        break;
      case 'filter':
        go({ tab: 'hareketler', filter: cat }, 'tab');
        break;
      case 'filter-set':
        ui.filter = cat;
        render();
        break;
      case 'pick-day':
        pickDay(el.dataset.date);
        break;
      case 'tab':
        go({ tab: el.dataset.tab, filter: '' }, 'tab');
        break;
      case 'edit-entry': {
        const tx = getState().transactions.find((t) => t.id === id);
        if (tx) openEntrySheet({ tx });
        break;
      }
      case 'edit-recurring': {
        const r = getState().recurring.find((x) => x.id === id);
        if (r) openRecurringModal(r);
        break;
      }
      case 'new-recurring':
        openRecurringModal(null);
        break;
      case 'pick-month':
        if (el.dataset.month !== ui.month) go({ month: el.dataset.month }, el.dataset.month > ui.month ? 'next' : 'prev');
        break;
      case 'edit-cat':
        openCategoryModal(getState().categories.find((c) => c.id === id));
        break;
      case 'new-cat':
        openCategoryModal(null);
        break;
      case 'export':
        onExport().then(() => render());
        break;
      case 'import':
        onImportClick();
        break;
      case 'reset':
        confirmModal({
          title: 'Tüm kayıtlar silinsin mi?',
          text: 'Harcamalar, sabit giderler, kategoriler ve bütçe silinir, uygulama ilk haline döner. Önce yedek almadıysan bu geri alınamaz.',
          confirm: 'Hepsini sil',
          danger: true
        }).then((ok) => ok && onReset());
        break;
    }
  });

  viewEl.addEventListener('submit', (ev) => {
    const form = ev.target.closest('[data-form="budget"]');
    if (!form) return;
    ev.preventDefault();
    const raw = form.budget.value.trim();
    const val = raw ? parseTrAmount(raw) : null;
    if (raw && !(val > 0)) {
      toast('Bütçe için sıfırdan büyük bir tutar yaz.');
      form.budget.focus();
      return;
    }
    mutate((s) => {
      s.budget = val;
    });
    toast(val ? `Aylık bütçe ${money0(val)} oldu.` : 'Bütçe kapatıldı.');
    render();
  });

  /* Yatay kaydırarak ay değiştir: içerik parmağı 1:1 izler, bırakınca hızını koruyarak oturur */
  (() => {
    const vt = velocityTracker();
    let sx = 0;
    let sy = 0;
    let lockDx = 0;
    let base = 0;
    let x = 0;
    let active = false;
    let axis = null;
    let committing = false;
    let anim = null;
    const width = () => viewEl.clientWidth || window.innerWidth;
    const setX = (v) => {
      x = v;
      if (Math.abs(v) < 0.5) {
        viewEl.style.transform = '';
        viewEl.style.opacity = '';
        return;
      }
      viewEl.style.transform = `translate3d(${v}px, 0, 0)`;
      // Büyük yüzey kayarken yarı saydamlaşır
      viewEl.style.opacity = String(Math.max(0, 1 - Math.abs(v) / (width() * 0.9)));
    };
    const settle = (velocity = 0) => {
      anim?.stop();
      anim = spring({ from: x, to: 0, velocity, ...SPRING.default, onUpdate: setX });
    };
    const blocked = (e) => ui.tab === 'ayarlar' || ui.tab === 'hizli' || e.touches.length !== 1 || e.target.closest('.scroll, .chip-row');

    function commit(delta, velocity) {
      committing = true;
      const w = width();
      anim?.stop();
      // Giden ekran parmağın hızıyla devam eder; yeni ay karşı kenardan aynı yönde gelir
      anim = spring({
        from: x,
        to: -delta * w,
        velocity,
        ...SPRING.quick,
        precision: w * 0.25,
        onUpdate: setX,
        onComplete: () => {
          const v = velocity * 0.5; // gelen ekran, giden ekranın yönünde ve yavaşlamış olarak devralır
          Object.assign(ui, { month: addMonths(ui.month, delta), filter: ui.tab === 'hareketler' ? ui.filter : '' });
          render();
          enterMonthLabel(delta);
          setX(delta * w * 0.4);
          committing = false;
          anim = spring({ from: x, to: 0, velocity: Math.max(-2000, Math.min(2000, v)), ...SPRING.default, onUpdate: setX });
        }
      });
    }

    viewEl.addEventListener(
      'touchstart',
      (e) => {
        if (committing || blocked(e)) return;
        anim?.stop(); // gelen ekranı yarıda yakala, o anki konumundan sürmeye devam et
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        base = x;
        axis = null;
        active = true;
        vt.reset();
      },
      { passive: true }
    );
    viewEl.addEventListener(
      'touchmove',
      (e) => {
        if (!active) return;
        const dx = e.touches[0].clientX - sx;
        const dy = e.touches[0].clientY - sy;
        if (!axis) {
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
          axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          lockDx = dx;
          if (axis === 'y') {
            active = false;
            if (x) settle();
            return;
          }
          viewEnter?.finish(); // sekme girişi sürüyorsa saydamlığı parmağa bırak
        }
        if (reducedMotion()) return;
        setX(base + dx - lockDx);
        vt.add(x);
      },
      { passive: true }
    );
    const end = (e) => {
      if (!active) return;
      active = false;
      if (axis !== 'x') {
        if (x) settle();
        return;
      }
      if (reducedMotion()) {
        const dx = e.changedTouches[0].clientX - sx;
        if (e.type === 'touchend' && Math.abs(dx) > 70) shiftMonth(dx < 0 ? 1 : -1);
        return;
      }
      const v = vt.get();
      const projected = x + project(v);
      if (e.type === 'touchend' && Math.abs(projected) > width() * 0.35) commit(projected < 0 ? 1 : -1, v);
      else settle(v);
    };
    viewEl.addEventListener('touchend', end, { passive: true });
    viewEl.addEventListener('touchcancel', end, { passive: true });
  })();

  /* ---------- Dialog yardımcıları ---------- */

  const isWide = () => window.matchMedia('(min-width: 600px)').matches;
  // iOS Safari :active stilini ancak bir touchstart dinleyicisi varsa uygular (sekmeler, FAB, üst bar)
  document.addEventListener('touchstart', () => {}, { passive: true });

  // Modal, ona dokunulan noktadan büyür ve oraya küçülerek kapanır
  let lastPress = { x: 0, y: 0, t: 0 };
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.target.closest('dialog')) lastPress = { x: e.clientX, y: e.clientY, t: performance.now() };
    },
    { capture: true, passive: true }
  );

  // Alt sayfanın dikey konumu (px). Spring her zaman bu değerden başlar.
  let sheetPos = 0;
  let sheetSpring = null;
  const setSheetPos = (y) => {
    sheetPos = y;
    sheetEl.style.transform = Math.abs(y) < 0.5 ? '' : `translate3d(0, ${y}px, 0)`;
  };
  function sheetTo(to, { velocity = 0, cfg = SPRING.default, onComplete } = {}) {
    sheetSpring?.stop();
    sheetSpring = spring({ from: sheetPos, to, velocity, ...cfg, onUpdate: setSheetPos, onComplete });
  }
  // Telefonda alt sayfa fiziksel bir yüzey: spring ile sürülür. Geniş ekranda ve azaltılmış harekette solar.
  const sheetIsPhysical = (dlg) => dlg === sheetEl && !isWide() && !reducedMotion();

  function restingFrom(dlg) {
    if (reducedMotion()) return { opacity: 0, transform: 'none' };
    return dlg === modalEl ? { opacity: 0, transform: 'scale(0.96)' } : { opacity: 0, transform: 'translateY(24px)' };
  }

  function openDialog(dlg) {
    const reopening = dlg.classList.contains('is-closing');
    dlg.classList.remove('is-closing');
    if (!dlg.open) dlg.showModal();
    if (sheetIsPhysical(dlg)) {
      if (!reopening) setSheetPos(sheetEl.offsetHeight);
      sheetTo(0);
      return;
    }
    if (!reopening) {
      // Dokunulan nokta yakın zamandaysa büyüme oradan başlar
      const r = dlg.getBoundingClientRect();
      const fresh = performance.now() - lastPress.t < 800;
      dlg.style.transformOrigin = fresh && dlg === modalEl ? `${lastPress.x - r.left}px ${lastPress.y - r.top}px` : '';
    }
    animateFromCurrent(dlg, { opacity: 1, transform: 'none' }, { from: reopening ? undefined : restingFrom(dlg) });
  }

  function closeDialog(dlg, { velocity = 0 } = {}) {
    if (!dlg.open || dlg.classList.contains('is-closing')) return;
    dlg.classList.add('is-closing');
    const done = () => {
      if (!dlg.classList.contains('is-closing')) return; // kapanırken yeniden açıldı
      dlg.classList.remove('is-closing');
      dlg.close();
      dlg.getAnimations().forEach((a) => a.cancel());
      if (dlg === sheetEl) setSheetPos(0);
    };
    if (sheetIsPhysical(dlg)) {
      sheetTo(sheetEl.offsetHeight + 24, { velocity, cfg: SPRING.quick, onComplete: done });
      return;
    }
    const anim = animateFromCurrent(dlg, restingFrom(dlg), { duration: 200, easing: EASE.out });
    anim.finished.then(done, () => {});
  }

  for (const dlg of [sheetEl, modalEl]) {
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeDialog(dlg);
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) closeDialog(dlg);
      if (e.target.closest('[data-close]')) closeDialog(dlg);
    });
  }

  // Alt sayfayı tutamaçtan ya da başlığından aşağı çekerek kapat. Parmağı 1:1 izler, fiske de kapatır.
  (() => {
    const vt = velocityTracker();
    let startY = 0;
    let base = 0;
    let dragging = false;
    sheetEl.addEventListener('pointerdown', (e) => {
      if (isWide() || e.button > 0) return;
      if (!e.target.closest('.sheet-grab, .sheet-head') || e.target.closest('button, input, a, select')) return;
      // Kapanmakta olan sayfayı yakala: o anki konumundan parmağa geçer
      if (sheetEl.classList.contains('is-closing')) sheetEl.classList.remove('is-closing');
      sheetSpring?.stop();
      dragging = true;
      startY = e.clientY;
      base = sheetPos;
      vt.reset();
      vt.add(sheetPos);
      sheetEl.classList.add('is-dragging');
      sheetEl.setPointerCapture?.(e.pointerId);
    });
    sheetEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const raw = base + e.clientY - startY;
      // Yukarı doğru gidecek yer yok: esneyerek direnir
      setSheetPos(raw >= 0 ? raw : rubberband(raw, sheetEl.offsetHeight));
      vt.add(sheetPos);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      sheetEl.classList.remove('is-dragging');
      const v = vt.get();
      const h = sheetEl.offsetHeight;
      if (e.type === 'pointerup' && sheetPos + project(v) > h * 0.5) closeDialog(sheetEl, { velocity: v });
      else sheetTo(0, { velocity: v });
    };
    sheetEl.addEventListener('pointerup', end);
    sheetEl.addEventListener('pointercancel', end);
  })();

  /* ---------- Toast ---------- */

  let toastT = null;
  function toast(msg, action) {
    clearTimeout(toastT);
    toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="toast-action">${esc(action.label)}</button>` : ''}`;
    const wasHidden = toastEl.hidden;
    toastEl.hidden = false;
    // Kaybolurken yeni bildirim gelirse o anki halinden geri gelir; titremez
    animateFromCurrent(toastEl, { opacity: 1, transform: 'none' }, {
      from: wasHidden ? { opacity: 0, transform: reducedMotion() ? 'none' : 'translateY(14px) scale(0.96)' } : undefined
    });
    if (action) {
      toastEl.querySelector('.toast-action').addEventListener('click', () => {
        hide();
        action.run();
      }, { once: true });
    }
    function hide() {
      clearTimeout(toastT);
      const anim = animateFromCurrent(toastEl, { opacity: 0, transform: reducedMotion() ? 'none' : 'translateY(8px)' }, { duration: 200, easing: EASE.out });
      anim.finished.then(() => {
        toastEl.hidden = true;
        anim.cancel();
      }, () => {});
    }
    toastT = setTimeout(hide, action ? 5000 : 2600);
  }

  /* ---------- Harcama ekle / düzenle ---------- */

  function openEntrySheet({ tx = null, categoryId = null } = {}) {
    const state = getState();
    const editing = Boolean(tx);
    const today = todayLocalISO();
    const yesterday = addDays(today, -1);
    // Başka bir aya bakıyorsan yeni kayıt o ayın bugününe/son gününe düşmesin diye: bugün varsayılan
    const draft = {
      amount: tx ? moneyFmt.format(tx.amount) : '',
      categoryId: tx?.categoryId || categoryId || state.lastCategoryId || state.categories[0]?.id,
      date: tx?.date || today,
      note: tx?.note || ''
    };

    const catChips = state.categories
      .map(
        (c) => `<button type="button" class="pick ${c.id === draft.categoryId ? 'is-on' : ''}" data-cat="${esc(c.id)}" aria-pressed="${c.id === draft.categoryId}" style="--c:${c.color}"><span class="chip-dot" aria-hidden="true"></span>${esc(c.name)}</button>`
      )
      .join('');

    const isOther = draft.date !== today && draft.date !== yesterday;

    sheetEl.innerHTML = `
      <form class="sheet-body" novalidate>
        <div class="sheet-grab" aria-hidden="true"><span></span></div>
        <div class="sheet-head">
          <h2 id="sheet-title">${editing ? 'Harcamayı düzenle' : 'Yeni harcama'}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Kapat">${ICON.close}</button>
        </div>

        <label class="amount-field">
          <span class="cur" aria-hidden="true">₺</span>
          <input name="amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(draft.amount)}" aria-label="Tutar" required>
        </label>
        <p class="field-error" id="amount-error" hidden>Sıfırdan büyük bir tutar yaz.</p>

        <fieldset class="field">
          <legend>Kategori</legend>
          <div class="pick-grid" data-group="cat">${catChips}</div>
        </fieldset>

        <fieldset class="field">
          <legend>Ne zaman</legend>
          <div class="pick-row" data-group="date">
            <button type="button" class="pick ${draft.date === today ? 'is-on' : ''}" data-date="${today}">Bugün</button>
            <button type="button" class="pick ${draft.date === yesterday ? 'is-on' : ''}" data-date="${yesterday}">Dün</button>
            <label class="pick pick-date ${isOther ? 'is-on' : ''}">
              <span class="pick-date-text">${isOther ? shortDate(draft.date) : 'Başka gün'}</span>
              <input type="date" name="date" value="${draft.date}" max="${addDays(today, 366)}" aria-label="Tarih seç">
            </label>
          </div>
        </fieldset>

        <label class="field">
          <span class="legend">Not <span class="muted">(isteğe bağlı)</span></span>
          <input class="input" name="note" type="text" maxlength="80" placeholder="Örn. öğle yemeği" value="${esc(draft.note)}" autocomplete="off" enterkeyhint="done">
        </label>

        <div class="sheet-actions">
          ${editing ? '<button type="button" class="btn btn-danger-quiet" data-delete>Sil</button>' : ''}
          <button type="submit" class="btn btn-primary">${editing ? 'Değişiklikleri kaydet' : 'Ekle'}</button>
        </div>
      </form>`;

    const form = sheetEl.querySelector('form');
    const amountInput = form.amount;
    const errEl = form.querySelector('#amount-error');
    const dateText = form.querySelector('.pick-date-text');

    form.querySelector('[data-group="cat"]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      draft.categoryId = b.dataset.cat;
      form.querySelectorAll('[data-group="cat"] .pick').forEach((p) => {
        const on = p === b;
        p.classList.toggle('is-on', on);
        p.setAttribute('aria-pressed', String(on));
      });
    });

    const setDate = (d) => {
      draft.date = d;
      const other = d !== today && d !== yesterday;
      form.querySelectorAll('[data-group="date"] .pick').forEach((p) => {
        p.classList.toggle('is-on', p.dataset.date ? p.dataset.date === d : other);
      });
      dateText.textContent = other ? shortDate(d) : 'Başka gün';
      form.date.value = d;
    };
    form.querySelector('[data-group="date"]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-date]');
      if (b) setDate(b.dataset.date);
    });
    form.date.addEventListener('change', () => {
      if (form.date.value) setDate(form.date.value);
    });

    amountInput.addEventListener('input', () => {
      errEl.hidden = true;
      amountInput.removeAttribute('aria-invalid');
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseTrAmount(amountInput.value);
      if (!(amount > 0)) {
        errEl.hidden = false;
        amountInput.setAttribute('aria-invalid', 'true');
        amountInput.setAttribute('aria-describedby', 'amount-error');
        amountInput.focus();
        shake(form.querySelector('.amount-field'));
        return;
      }
      const note = form.note.value.trim();
      let savedId;
      mutate((s) => {
        if (editing) {
          const t = s.transactions.find((x) => x.id === tx.id);
          if (t) Object.assign(t, { amount, categoryId: draft.categoryId, date: draft.date, note });
          savedId = tx.id;
        } else {
          savedId = uid('tx');
          s.transactions.push({ id: savedId, amount, categoryId: draft.categoryId, date: draft.date, note, createdAt: Date.now() });
        }
        s.lastCategoryId = draft.categoryId;
      });
      closeDialog(sheetEl);
      const entryMonth = draft.date.slice(0, 7);
      const c = catOf(draft.categoryId);
      ui.flashId = savedId;
      if (entryMonth !== ui.month) {
        // Alt sayfa kapanmadan geçiş başlarsa ekran görüntüsüne yarım sayfa girer
        const dir = entryMonth > ui.month ? 'next' : 'prev';
        setTimeout(() => go({ month: entryMonth }, dir), reducedMotion() ? 0 : 240);
      } else {
        render();
      }
      toast(editing ? 'Değişiklikler kaydedildi.' : `${money(amount)} ${c.name} eklendi.`);
    });

    form.querySelector('[data-delete]')?.addEventListener('click', () => {
      const removed = getState().transactions.find((x) => x.id === tx.id);
      const index = getState().transactions.findIndex((x) => x.id === tx.id);
      mutate((s) => {
        s.transactions = s.transactions.filter((x) => x.id !== tx.id);
      });
      closeDialog(sheetEl);
      render();
      toast('Harcama silindi.', {
        label: 'Geri al',
        run: () => {
          mutate((s) => {
            s.transactions.splice(Math.max(0, index), 0, removed);
          });
          ui.flashId = removed.id;
          render();
        }
      });
    });

    openDialog(sheetEl);
    if (!editing) {
      // Klavye açılışı animasyonla çakışmasın
      requestAnimationFrame(() => amountInput.focus({ preventScroll: true }));
    }
  }

  /* ---------- Modal: onay ---------- */

  function confirmModal({ title, text, confirm, danger = false }) {
    return new Promise((resolve) => {
      modalEl.innerHTML = `
        <div class="modal-body">
          <h2>${esc(title)}</h2>
          <p class="muted">${esc(text)}</p>
          <div class="modal-actions">
            <button type="button" class="btn btn-quiet" data-no>Vazgeç</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(confirm)}</button>
          </div>
        </div>`;
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        closeDialog(modalEl);
        resolve(v);
      };
      modalEl.querySelector('[data-yes]').addEventListener('click', () => finish(true));
      modalEl.querySelector('[data-no]').addEventListener('click', () => finish(false));
      modalEl.addEventListener('close', () => finish(false), { once: true });
      openDialog(modalEl);
      modalEl.querySelector('[data-no]').focus();
    });
  }

  /* ---------- Modal: kategori ---------- */

  function openCategoryModal(cat) {
    const editing = Boolean(cat);
    const used = new Set(getState().categories.map((c) => c.color));
    let color = cat?.color || CATEGORY_COLORS.find((c) => !used.has(c)) || CATEGORY_COLORS[0];
    const swatches = CATEGORY_COLORS.map(
      (c) => `<button type="button" class="swatch ${c === color ? 'is-on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Renk ${c}" aria-pressed="${c === color}"></button>`
    ).join('');

    modalEl.innerHTML = `
      <form class="modal-body" novalidate>
        <h2>${editing ? 'Kategoriyi düzenle' : 'Yeni kategori'}</h2>
        <label class="field">
          <span class="legend">Ad</span>
          <input class="input" name="name" type="text" maxlength="40" value="${esc(cat?.name || '')}" required autocomplete="off">
        </label>
        <fieldset class="field">
          <legend>Renk</legend>
          <div class="swatches">${swatches}</div>
        </fieldset>
        <label class="toggle">
          <input type="checkbox" name="quick" ${cat?.quick ? 'checked' : ''}>
          <span class="toggle-ui" aria-hidden="true"></span>
          <span>Ana ekranda hızlı ekle olarak göster</span>
        </label>
        <div class="modal-actions">
          ${editing && cat.id !== 'diger' ? '<button type="button" class="btn btn-danger-quiet" data-delete>Sil</button>' : ''}
          <button type="button" class="btn btn-quiet" data-close>Vazgeç</button>
          <button type="submit" class="btn btn-primary">Kaydet</button>
        </div>
      </form>`;

    const form = modalEl.querySelector('form');
    form.querySelector('.swatches').addEventListener('click', (e) => {
      const b = e.target.closest('[data-color]');
      if (!b) return;
      color = b.dataset.color;
      form.querySelectorAll('.swatch').forEach((s) => {
        s.classList.toggle('is-on', s === b);
        s.setAttribute('aria-pressed', String(s === b));
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      if (!name) {
        form.name.focus();
        form.name.setAttribute('aria-invalid', 'true');
        return;
      }
      mutate((s) => {
        if (editing) {
          const c = s.categories.find((x) => x.id === cat.id);
          Object.assign(c, { name, color, quick: form.quick.checked });
        } else {
          s.categories.push({ id: uid('cat'), name, color, quick: form.quick.checked });
        }
      });
      closeDialog(modalEl);
      render();
      toast(editing ? 'Kategori güncellendi.' : `${name} eklendi.`);
    });

    form.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const count = getState().transactions.filter((t) => t.categoryId === cat.id).length +
        getState().recurring.filter((r) => r.categoryId === cat.id).length;
      const ok = await confirmModal({
        title: `${cat.name} silinsin mi?`,
        text: count ? `Bu kategorideki ${count} kayıt "Diğer" kategorisine taşınacak.` : 'Bu kategoride kayıt yok.',
        confirm: 'Kategoriyi sil',
        danger: true
      });
      if (!ok) return;
      mutate((s) => {
        s.categories = s.categories.filter((c) => c.id !== cat.id);
        s.transactions.forEach((t) => t.categoryId === cat.id && (t.categoryId = 'diger'));
        s.recurring.forEach((r) => r.categoryId === cat.id && (r.categoryId = 'diger'));
        if (s.lastCategoryId === cat.id) s.lastCategoryId = 'diger';
      });
      if (ui.filter === cat.id) ui.filter = '';
      render();
      toast('Kategori silindi.');
    });

    openDialog(modalEl);
    if (!editing) form.name.focus();
  }

  /* ---------- Modal: sabit gider ---------- */

  function openRecurringModal(rec) {
    const editing = Boolean(rec);
    const state = getState();
    const opts = state.categories
      .map((c) => `<option value="${esc(c.id)}" ${c.id === (rec?.categoryId || 'abonelik') ? 'selected' : ''}>${esc(c.name)}</option>`)
      .join('');

    modalEl.innerHTML = `
      <form class="modal-body" novalidate>
        <h2>${editing ? esc(rec.name) : 'Yeni sabit gider'}</h2>
        <p class="muted small">Her ay seçtiğin günde harcamalarına kendiliğinden eklenir.</p>
        <label class="field">
          <span class="legend">Ad</span>
          <input class="input" name="name" type="text" maxlength="40" value="${esc(rec?.name || '')}" placeholder="Örn. Kira, Netflix" required autocomplete="off">
        </label>
        <div class="field-pair">
          <label class="field">
            <span class="legend">Aylık tutar</span>
            <input class="input num" name="amount" type="text" inputmode="decimal" value="${rec ? moneyFmt.format(rec.amount) : ''}" placeholder="0,00" required autocomplete="off">
          </label>
          <label class="field">
            <span class="legend">Ayın kaçı</span>
            <input class="input num" name="day" type="number" min="1" max="31" value="${rec?.day || 1}" required>
          </label>
        </div>
        <label class="field">
          <span class="legend">Kategori</span>
          <select class="input" name="categoryId">${opts}</select>
        </label>
        <div class="field-pair">
          <label class="field">
            <span class="legend">Başlangıç</span>
            <input class="input" name="startMonth" type="month" value="${rec?.startMonth || currentLocalMonth()}">
          </label>
          <label class="field">
            <span class="legend">Bitiş <span class="muted">(boşsa süresiz)</span></span>
            <input class="input" name="endMonth" type="month" value="${rec?.endMonth || ''}">
          </label>
        </div>
        ${
          editing
            ? `<label class="toggle">
                <input type="checkbox" name="active" ${rec.active ? 'checked' : ''}>
                <span class="toggle-ui" aria-hidden="true"></span>
                <span>Devam ediyor</span>
              </label>`
            : ''
        }
        <p class="field-error" hidden></p>
        <div class="modal-actions">
          ${editing ? '<button type="button" class="btn btn-danger-quiet" data-delete>Sil</button>' : ''}
          <button type="button" class="btn btn-quiet" data-close>Vazgeç</button>
          <button type="submit" class="btn btn-primary">Kaydet</button>
        </div>
      </form>`;

    const form = modalEl.querySelector('form');
    const err = form.querySelector('.field-error');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      const amount = parseTrAmount(form.amount.value);
      const day = Math.trunc(Number(form.day.value));
      const startMonth = form.startMonth.value || null;
      const endMonth = form.endMonth.value || null;
      let msg = '';
      if (!name) msg = 'Bir ad yaz.';
      else if (!(amount > 0)) msg = 'Sıfırdan büyük bir tutar yaz.';
      else if (!(day >= 1 && day <= 31)) msg = 'Gün 1 ile 31 arasında olmalı.';
      else if (startMonth && endMonth && endMonth < startMonth) msg = 'Bitiş ayı başlangıçtan önce olamaz.';
      if (msg) {
        err.textContent = msg;
        err.hidden = false;
        return;
      }
      const data = {
        name,
        amount,
        day,
        categoryId: form.categoryId.value,
        startMonth,
        endMonth,
        active: editing ? form.active.checked : true
      };
      mutate((s) => {
        if (editing) Object.assign(s.recurring.find((r) => r.id === rec.id), data);
        else s.recurring.push({ id: uid('rec'), ...data });
      });
      closeDialog(modalEl);
      render();
      toast(editing ? `${name} güncellendi.` : `${name} her ay eklenecek.`);
    });

    form.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const ok = await confirmModal({
        title: `${rec.name} silinsin mi?`,
        text: 'Geçmiş aylar da dahil, bu sabit gider hiçbir ayda görünmez. Yalnızca bundan sonrasını durdurmak istiyorsan "Devam ediyor" anahtarını kapat ya da bir bitiş ayı seç.',
        confirm: 'Sil',
        danger: true
      });
      if (!ok) return;
      mutate((s) => {
        s.recurring = s.recurring.filter((r) => r.id !== rec.id);
      });
      render();
      toast('Sabit gider silindi.');
    });

    openDialog(modalEl);
  }

  /* ---------- Üst çubuk, sekmeler, FAB ---------- */

  document.getElementById('btn-prev-month').addEventListener('click', () => shiftMonth(-1));
  document.getElementById('btn-next-month').addEventListener('click', () => shiftMonth(1));
  monthLabelEl.addEventListener('click', () => {
    const now = currentLocalMonth();
    if (ui.month !== now) go({ month: now }, now > ui.month ? 'next' : 'prev');
  });
  settingsBtn.addEventListener('click', () => go({ prevTab: ui.tab, tab: 'ayarlar' }, 'push'));
  document.getElementById('btn-back').addEventListener('click', () => go({ tab: ui.prevTab || 'ozet' }, 'pop'));
  fabEl.addEventListener('click', () => openEntrySheet());

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tab;
      if (next === ui.tab) {
        window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
        return;
      }
      // Ayarlar'dan bir sekmeye dönmek, Ayarlar'a girdiği yolun tersidir
      go({ tab: next, filter: next === 'hareketler' ? ui.filter : '' }, ui.tab === 'ayarlar' ? 'pop' : 'tab');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (sheetEl.open || modalEl.open || e.target.closest?.('input, textarea, select')) return;
    if (ui.tab === 'ayarlar') return;
    if (ui.tab === 'hizli') {
      if (qa.categoryId && qaKey(e.key)) e.preventDefault();
      return;
    }
    if (e.key === 'ArrowLeft') shiftMonth(-1);
    else if (e.key === 'ArrowRight') shiftMonth(1);
    else if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openEntrySheet();
    }
  });

  return {
    render,
    toast,
    confirm: confirmModal,
    resetView() {
      Object.assign(ui, { tab: 'hizli', month: currentLocalMonth(), filter: '' });
      heroShown = { month: null, value: 0 };
    }
  };
}
