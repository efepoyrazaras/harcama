import { todayLocalISO } from './logic.js';
import { loadState, saveState, parseBackupJson, resetToDefaultState } from './store.js';
import { createUI } from './ui.js';

let state = loadState();
let warnedStorage = false;

function mutate(updater) {
  const draft = structuredClone(state);
  updater(draft);
  state = draft;
  if (!saveState(state) && !warnedStorage) {
    warnedStorage = true;
    ui.toast('Kayıt bu cihaza yazılamadı. Tarayıcı depolaması dolu ya da kapalı olabilir.');
  }
}

async function exportBackup() {
  const fileName = `harcama-yedek-${todayLocalISO()}.json`;
  const snapshot = { ...state, lastBackupAt: new Date().toISOString() };
  const json = JSON.stringify(snapshot, null, 2);

  try {
    if (navigator.share && typeof File !== 'undefined') {
      const file = new File([json], fileName, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Harcama yedeği' });
        mutate((d) => {
          d.lastBackupAt = snapshot.lastBackupAt;
        });
        ui.toast('Yedek kaydedildi.');
        return;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }

  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  mutate((d) => {
    d.lastBackupAt = snapshot.lastBackupAt;
  });
  ui.toast('Yedek kaydedildi.');
}

const fileInput = document.getElementById('file-import');
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    let imported;
    try {
      imported = parseBackupJson(String(reader.result || ''));
    } catch (err) {
      ui.toast(err.message || 'Yedek okunamadı.');
      return;
    }
    const ok = await ui.confirm({
      title: 'Yedek geri yüklensin mi?',
      text: `Yedekte ${imported.transactions.length} harcama var. Bu cihazdaki tüm kayıtların yerine geçecek.`,
      confirm: 'Geri yükle'
    });
    if (!ok) return;
    state = imported;
    saveState(state);
    ui.resetView();
    ui.render({ reveal: true });
    ui.toast('Yedek geri yüklendi.');
  };
  reader.onerror = () => ui.toast('Dosya okunamadı.');
  reader.readAsText(file);
});

const ui = createUI({
  getState: () => state,
  mutate,
  onExport: exportBackup,
  onImportClick: () => fileInput.click(),
  onReset: () => {
    state = resetToDefaultState();
    ui.resetView();
    ui.render({ reveal: true });
    ui.toast('Tüm kayıtlar silindi.');
  }
});

ui.render({ reveal: true });

// Gün değişince (uygulama arka planda açık kaldıysa) "Bugün" etiketleri tazelensin
let lastDay = todayLocalISO();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todayLocalISO() !== lastDay) {
    lastDay = todayLocalISO();
    ui.render();
  }
});

navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
