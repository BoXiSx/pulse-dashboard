// ==================== MAIN APPLICATION ENTRY POINT ====================

import { store, getDefaultState, saveState } from './state.js';
import {
  showToast,
  normalizeBirthDate,
  normalizeMonthDay,
  copyTextToClipboard
} from './utils.js';
import {
  applyTheme,
  applyWidgetVisibility,
  updateClockAndGreeting,
  openModal,
  closeAllModals
} from './ui.js';
import {
  setSheetsSyncCallbacks,
  copyAppsScriptCode,
  showSheetsDiag,
  syncWithGoogleSheets,
  updateDriveSyncStatusUI
} from './sheets-api.js';
import {
  renderStocks,
  refreshStocks,
  openStockModal,
  deleteStock,
  buildBulkStockRowHTML,
  openBulkStockEditor,
  addPresetStockRow,
  saveBulkStocks,
  applyImportedStocks
} from './widgets/stocks.js';
import {
  calculateSavingsBalance,
  renderSavings,
  updateSavingsModalPreview,
  openSavingsModal,
  updateSavingsTopUpPreview,
  openSavingsTopUpModal,
  deleteSavings
} from './widgets/savings.js';
import {
  renderNews,
  setNewsFilter,
  renderFeedsManageList,
  deleteFeed,
  fetchAllNews
} from './widgets/news.js';
import {
  lookupSlovakNameDay,
  setCelebrationFilter,
  renderBirthdays,
  openBirthdayModal,
  deleteBirthday
} from './widgets/birthdays.js';
import { renderTasks, toggleTask, deleteTask } from './widgets/tasks.js';
import { renderNotesAndLinks, deleteLink } from './widgets/extras.js';
import {
  parseTrading212CSV,
  parseVCardBirthdays,
  parseBulkBirthdaysText,
  exportDashboardJSON,
  importDashboardJSON
} from './importers.js';
import { initPWA } from './pwa.js';

export function renderAll() {
  updateClockAndGreeting();
  updateDriveSyncStatusUI();
  renderStocks();
  renderSavings();
  renderNews();
  renderBirthdays();
  renderTasks();
  renderNotesAndLinks();
}

// Register callbacks so sheets-api can trigger UI refreshes without circular imports
setSheetsSyncCallbacks({
  onRenderAll: renderAll,
  onRenderStocks: renderStocks
});

// Expose interactive handlers used by inline onclick/onchange attributes in rendered HTML
Object.assign(window, {
  openStockModal,
  deleteStock,
  addPresetStockRow,
  openSavingsModal,
  openSavingsTopUpModal,
  deleteSavings,
  setNewsFilter,
  deleteFeed,
  setCelebrationFilter,
  openBirthdayModal,
  deleteBirthday,
  toggleTask,
  deleteTask,
  deleteLink
});

function initDashboard() {
  initPWA();
  applyTheme();
  applyWidgetVisibility();
  renderAll();

  setInterval(updateClockAndGreeting, 15000);

  // Theme toggle
  document.getElementById('btn-toggle-theme').addEventListener('click', () => {
    store.state.settings.theme = store.state.settings.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
  });

  // Settings modal & save
  document.getElementById('btn-open-settings').addEventListener('click', () => {
    const { settings } = store.state;
    document.getElementById('setting-username').value = settings.username || '';
    document.getElementById('setting-currency').value = settings.currency || '€';
    document.getElementById('setting-finnhub').value = settings.finnhubKey || '';
    const w = settings.widgets || {};
    document.getElementById('toggle-widget-stocks').checked = w.stocks !== false;
    document.getElementById('toggle-widget-news').checked = w.news !== false;
    document.getElementById('toggle-widget-birthdays').checked = w.birthdays !== false;
    document.getElementById('toggle-widget-tasks').checked = w.tasks !== false;
    document.getElementById('toggle-widget-extras').checked = w.extras !== false;
    openModal('modal-settings');
  });

  document.getElementById('form-settings').addEventListener('submit', (e) => {
    e.preventDefault();
    const { settings } = store.state;
    const prevCurrency = settings.currency;
    settings.username = document.getElementById('setting-username').value.trim();
    settings.currency = document.getElementById('setting-currency').value;
    settings.finnhubKey = document.getElementById('setting-finnhub').value.trim();
    settings.widgets = {
      stocks: document.getElementById('toggle-widget-stocks').checked,
      news: document.getElementById('toggle-widget-news').checked,
      birthdays: document.getElementById('toggle-widget-birthdays').checked,
      tasks: document.getElementById('toggle-widget-tasks').checked,
      extras: document.getElementById('toggle-widget-extras').checked
    };
    saveState();
    applyWidgetVisibility();
    updateClockAndGreeting();
    renderStocks();
    renderSavings();
    closeAllModals();
    showToast('Settings saved!', 'success');
    if (prevCurrency !== settings.currency) {
      refreshStocks(true);
    }
  });

  // Two-tap safe "Start Empty"
  let clearDemoArmed = false;
  let clearDemoTimer = null;
  document.getElementById('btn-clear-demo').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (!clearDemoArmed) {
      clearDemoArmed = true;
      btn.textContent = 'Click again to clear all';
      clearDemoTimer = setTimeout(() => {
        clearDemoArmed = false;
        btn.textContent = 'Start Empty';
      }, 4000);
      return;
    }
    clearTimeout(clearDemoTimer);
    clearDemoArmed = false;
    btn.textContent = 'Start Empty';
    store.state.stocks = [];
    store.state.savings = [];
    store.state.birthdays = [];
    store.state.tasks = [];
    store.state.notes = '';
    store.state.cachedArticles = [];
    store.liveQuoteSource = 'none';
    saveState();
    renderAll();
    closeAllModals();
    showToast('Cleared template data! Ready for your real info.', 'success');
  });

  // Two-tap safe "Reset Demo"
  let resetDemoArmed = false;
  let resetDemoTimer = null;
  document.getElementById('btn-reset-demo').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (!resetDemoArmed) {
      resetDemoArmed = true;
      btn.textContent = 'Click again to reset';
      resetDemoTimer = setTimeout(() => {
        resetDemoArmed = false;
        btn.textContent = 'Reset Demo';
      }, 4000);
      return;
    }
    clearTimeout(resetDemoTimer);
    resetDemoArmed = false;
    btn.textContent = 'Reset Demo';
    store.state = getDefaultState();
    store.liveQuoteSource = 'none';
    saveState();
    applyTheme();
    applyWidgetVisibility();
    renderAll();
    closeAllModals();
    showToast('Demo data restored.', 'info');
  });

  // Drive Sync Modal triggers
  const openSyncModal = (expandGuide = false) => {
    document.getElementById('input-sheets-url').value = store.state.settings.sheetsWebAppUrl || '';
    document.getElementById('input-sheets-pin').value = store.state.settings.sheetsPin || '';
    updateDriveSyncStatusUI();
    showSheetsDiag('');
    const guideEl = document.getElementById('details-sheets-guide');
    if (guideEl && expandGuide) guideEl.open = true;
    openModal('modal-sync');
  };

  document.getElementById('btn-open-sync').addEventListener('click', () => openSyncModal(false));
  document.getElementById('btn-banner-connect-sheets').addEventListener('click', () => openSyncModal(true));
  document.getElementById('btn-copy-apps-script').addEventListener('click', copyAppsScriptCode);
  document.getElementById('btn-sheets-pull').addEventListener('click', () => syncWithGoogleSheets('pull', true));
  document.getElementById('btn-sheets-push').addEventListener('click', () => syncWithGoogleSheets('push', true));

  document.getElementById('btn-copy-autoconnect').addEventListener('click', async () => {
    const sheetUrl = (document.getElementById('input-sheets-url').value || store.state.settings.sheetsWebAppUrl || '').trim();
    const pin = (document.getElementById('input-sheets-pin').value || store.state.settings.sheetsPin || '').trim();
    if (!sheetUrl) {
      showToast('Paste your Google Sheets Web App URL first.', 'error');
      return;
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams({ sheet: sheetUrl });
    if (pin) params.set('pin', pin);
    const fullLink = `${base}?${params.toString()}`;
    const ok = await copyTextToClipboard(fullLink);
    showToast(ok ? 'Auto-connect link copied! Bookmark it on PC & Android.' : 'Copy failed.', ok ? 'success' : 'error');
  });

  document.getElementById('btn-export-json').addEventListener('click', exportDashboardJSON);
  document.getElementById('input-import-json').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      importDashboardJSON(e.target.files[0], renderAll);
      e.target.value = '';
    }
  });

  // Stocks actions
  document.getElementById('btn-refresh-stocks').addEventListener('click', () => refreshStocks(false));
  document.getElementById('btn-add-stock').addEventListener('click', () => openStockModal());
  document.getElementById('btn-import-t212').addEventListener('click', openBulkStockEditor);
  document.getElementById('btn-add-bulk-row').addEventListener('click', () => {
    const container = document.getElementById('bulk-stocks-rows');
    container.insertAdjacentHTML('beforeend', buildBulkStockRowHTML());
  });
  document.getElementById('btn-save-bulk-stocks').addEventListener('click', saveBulkStocks);

  document.getElementById('input-t212-csv').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyImportedStocks(parseTrading212CSV(String(reader.result || '')));
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-confirm-t212-paste').addEventListener('click', () => {
    const text = document.getElementById('textarea-t212-paste').value;
    applyImportedStocks(parseTrading212CSV(text));
  });

  document.getElementById('form-stock').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('stock-edit-id').value;
    const symbol = document.getElementById('stock-symbol').value.trim().toUpperCase();
    const rawName = document.getElementById('stock-name').value.trim();
    const shares = parseFloat(document.getElementById('stock-shares').value) || 0;
    const avgPrice = parseFloat(document.getElementById('stock-avg').value) || 0;
    const rawPriceInput = document.getElementById('stock-price').value.trim();
    const manualPrice = rawPriceInput !== '' ? parseFloat(rawPriceInput) : NaN;
    if (!symbol) return;

    const cleanLabel = symbol.includes(':') ? symbol.split(':')[1] : symbol;
    if (editId) {
      const stk = store.state.stocks.find((s) => s.id === editId);
      if (stk) {
        stk.symbol = symbol;
        stk.name = rawName || cleanLabel;
        stk.shares = shares;
        stk.avgPrice = avgPrice;
        if (!isNaN(manualPrice) && manualPrice > 0) {
          stk.currentPrice = manualPrice;
          stk.history = [...(stk.history || []).slice(-6), manualPrice];
        }
      }
    } else {
      const initPrice = !isNaN(manualPrice) && manualPrice > 0 ? manualPrice : avgPrice;
      store.state.stocks.push({
        id: `stk-${Date.now()}`,
        symbol,
        name: rawName || cleanLabel,
        shares,
        avgPrice,
        currentPrice: initPrice,
        prevClose: initPrice,
        history: [initPrice, initPrice]
      });
    }
    saveState();
    renderStocks();
    closeAllModals();
    showToast(`Saved ${symbol}!`, 'success');
    if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
      syncWithGoogleSheets('push', false);
    } else if (isNaN(manualPrice)) {
      refreshStocks(true);
    }
  });

  // Savings accounts actions
  document.getElementById('btn-add-savings').addEventListener('click', () => openSavingsModal());
  ['savings-principal', 'savings-rate', 'savings-date', 'savings-compounding', 'savings-tax'].forEach((fieldId) => {
    const el = document.getElementById(fieldId);
    if (el) {
      el.addEventListener('input', updateSavingsModalPreview);
      el.addEventListener('change', updateSavingsModalPreview);
    }
  });

  document.getElementById('form-savings').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('savings-edit-id').value;
    const name = document.getElementById('savings-name').value.trim();
    const principal = parseFloat(document.getElementById('savings-principal').value) || 0;
    const startDate = normalizeBirthDate(document.getElementById('savings-date').value);
    const annualRate = parseFloat(document.getElementById('savings-rate').value) || 0;
    const compounding = document.getElementById('savings-compounding').value === 'simple' ? 'simple' : 'monthly';
    const taxPct = parseFloat(document.getElementById('savings-tax').value) || 0;
    if (!name || !startDate) return;

    if (!Array.isArray(store.state.savings)) store.state.savings = [];
    if (editId) {
      const acc = store.state.savings.find((a) => a.id === editId);
      if (acc) {
        acc.name = name;
        acc.principal = principal;
        acc.startDate = startDate;
        acc.annualRate = annualRate;
        acc.compounding = compounding;
        acc.taxPct = taxPct;
      }
    } else {
      const newId = `sav-${Date.now()}`;
      store.state.savings.push({ id: newId, name, principal, startDate, annualRate, compounding, taxPct });
    }

    saveState();
    renderSavings();
    closeAllModals();
    showToast(`Saved ${name}!`, 'success');
    if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
      syncWithGoogleSheets('push', false);
    }
  });

  // Savings Top Up / Withdraw actions
  ['topup-type', 'topup-amount', 'topup-date', 'topup-include-partial'].forEach((fieldId) => {
    const el = document.getElementById(fieldId);
    if (el) {
      el.addEventListener('input', updateSavingsTopUpPreview);
      el.addEventListener('change', updateSavingsTopUpPreview);
    }
  });

  document.getElementById('form-savings-topup').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('topup-savings-id').value;
    const acc = (store.state.savings || []).find((a) => a.id === id);
    if (!acc) return;

    const type = document.getElementById('topup-type').value;
    const rawAmt = Math.max(0, parseFloat(document.getElementById('topup-amount').value) || 0);
    if (rawAmt <= 0) {
      showToast('Enter an amount greater than 0.', 'error');
      return;
    }

    const dateStr = normalizeBirthDate(document.getElementById('topup-date').value);
    if (!dateStr) return;

    const includePartial = document.getElementById('topup-include-partial').checked;
    const calc = calculateSavingsBalance(acc, dateStr);
    const baseBefore = calc.currentBalance + (includePartial ? calc.partialInterest : 0);
    const delta = type === 'withdraw' ? -rawAmt : rawAmt;
    const newBalance = Math.max(0, Number((baseBefore + delta).toFixed(2)));

    acc.principal = newBalance;
    acc.startDate = dateStr;

    saveState();
    renderSavings();
    closeAllModals();
    showToast(
      type === 'withdraw'
        ? `Updated ${acc.name} after withdrawal!`
        : `Added money to ${acc.name} — monthly interest now grows on the new balance!`,
      'success'
    );
    if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
      syncWithGoogleSheets('push', false);
    }
  });

  // News actions
  document.getElementById('btn-refresh-news').addEventListener('click', () => fetchAllNews(false));
  document.getElementById('btn-manage-feeds').addEventListener('click', () => {
    renderFeedsManageList();
    openModal('modal-feeds');
  });

  document.getElementById('form-add-feed').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('feed-name').value.trim();
    const url = document.getElementById('feed-url').value.trim();
    if (!name || !url) return;
    store.state.feeds.push({ id: `fd-${Date.now()}`, name, url });
    saveState();
    document.getElementById('form-add-feed').reset();
    renderFeedsManageList();
    renderNews();
    showToast(`Added ${name} to watched sites!`, 'success');
    if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
      syncWithGoogleSheets('push', false);
    } else {
      fetchAllNews(true);
    }
  });

  // Birthdays & Name Days actions
  document.getElementById('btn-add-birthday').addEventListener('click', () => openBirthdayModal());
  document.getElementById('btn-import-birthdays').addEventListener('click', () => {
    document.getElementById('textarea-birthdays-paste').value = '';
    openModal('modal-import-birthdays');
  });

  document.getElementById('bday-nameday').addEventListener('input', () => {
    store.nameDayManuallyEdited = true;
    const hintEl = document.getElementById('bday-nameday-hint');
    if (hintEl) hintEl.classList.add('hidden');
  });

  document.getElementById('bday-name').addEventListener('input', (e) => {
    if (store.nameDayManuallyEdited) return;
    const match = lookupSlovakNameDay(e.target.value);
    const ndInput = document.getElementById('bday-nameday');
    const hintEl = document.getElementById('bday-nameday-hint');
    if (match) {
      const [mm, dd] = match.split('-');
      ndInput.value = `${dd}.${mm}.`;
      if (hintEl) {
        hintEl.textContent = `✨ Auto-filled Slovak meniny: ${dd}.${mm}. (you can edit or clear it)`;
        hintEl.classList.remove('hidden');
      }
    } else {
      ndInput.value = '';
      if (hintEl) hintEl.classList.add('hidden');
    }
  });

  document.getElementById('input-birthdays-vcf').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const found = parseVCardBirthdays(String(reader.result || ''));
      e.target.value = '';
      if (!found.length) {
        showToast('No birthdays found inside that .vcf contacts file.', 'error');
        return;
      }
      store.state.birthdays = [...store.state.birthdays, ...found];
      saveState();
      renderBirthdays();
      closeAllModals();
      showToast(`Imported ${found.length} friends from Contacts!`, 'success');
      if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
        syncWithGoogleSheets('push', false);
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-confirm-birthdays-paste').addEventListener('click', () => {
    const found = parseBulkBirthdaysText(document.getElementById('textarea-birthdays-paste').value);
    if (!found.length) {
      showToast('No valid lines found. Format: Name, BirthDate, NameDay, Circle, Gift', 'error');
      return;
    }
    store.state.birthdays = [...store.state.birthdays, ...found];
    saveState();
    renderBirthdays();
    closeAllModals();
    showToast(`Imported ${found.length} friends!`, 'success');
    if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
      syncWithGoogleSheets('push', false);
    }
  });

  document.getElementById('form-birthday').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('bday-edit-id').value;
    const name = document.getElementById('bday-name').value.trim();
    const date = normalizeBirthDate(document.getElementById('bday-date').value);
    const rawNameDay = document.getElementById('bday-nameday').value.trim();
    const nameDay = normalizeMonthDay(rawNameDay);
    const tag = document.getElementById('bday-tag').value.trim();
    const note = document.getElementById('bday-note').value.trim();

    if (!name) return;
    if (rawNameDay && !nameDay) {
      showToast('Please enter Name Day as DD.MM. (e.g. 25.07.) or MM-DD.', 'error');
      return;
    }
    if (!date && !nameDay) {
      showToast('Please enter at least a Birth Date or a Name Day.', 'error');
      return;
    }

    if (editId) {
      const item = store.state.birthdays.find((b) => b.id === editId);
      if (item) {
        item.name = name;
        item.date = date;
        item.nameDay = nameDay;
        item.tag = tag;
        item.note = note;
      }
    } else {
      store.state.birthdays.push({ id: `bd-${Date.now()}`, name, date, nameDay, tag, note });
    }
    saveState();
    renderBirthdays();
    closeAllModals();
    showToast(`Saved ${name}!`, 'success');
    if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
      syncWithGoogleSheets('push', false);
    }
  });

  // Tasks actions
  document.getElementById('form-add-task').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('input-new-task');
    const text = input.value.trim();
    if (!text) return;
    store.state.tasks.unshift({ id: `tsk-${Date.now()}`, text, done: false });
    input.value = '';
    saveState();
    renderTasks();
  });

  document.getElementById('btn-clear-completed').addEventListener('click', () => {
    store.state.tasks = store.state.tasks.filter((t) => !t.done);
    saveState();
    renderTasks();
  });

  // Notes & Links tab switcher
  const tabNotes = document.getElementById('tab-notes');
  const tabLinks = document.getElementById('tab-links');
  const panelNotes = document.getElementById('panel-notes');
  const panelLinks = document.getElementById('panel-links');
  const btnAddLink = document.getElementById('btn-add-link');

  tabNotes.addEventListener('click', () => {
    panelNotes.classList.remove('hidden');
    panelLinks.classList.add('hidden');
    btnAddLink.classList.add('hidden');
    tabNotes.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm';
    tabLinks.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200';
  });

  tabLinks.addEventListener('click', () => {
    panelNotes.classList.add('hidden');
    panelLinks.classList.remove('hidden');
    btnAddLink.classList.remove('hidden');
    tabLinks.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm';
    tabNotes.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200';
  });

  // Scratchpad auto-save
  let notesDebounce = null;
  document.getElementById('scratchpad-textarea').addEventListener('input', (e) => {
    store.state.notes = e.target.value;
    clearTimeout(notesDebounce);
    notesDebounce = setTimeout(() => {
      saveState();
      const ind = document.getElementById('notes-save-indicator');
      if (ind) {
        ind.classList.remove('opacity-0');
        setTimeout(() => ind.classList.add('opacity-0'), 1400);
      }
    }, 400);
  });

  // Quick Links modal & form
  btnAddLink.addEventListener('click', () => {
    document.getElementById('form-add-link').reset();
    document.getElementById('link-icon').value = '🔗';
    openModal('modal-link');
  });

  document.getElementById('form-add-link').addEventListener('submit', (e) => {
    e.preventDefault();
    const icon = document.getElementById('link-icon').value.trim() || '🔗';
    const title = document.getElementById('link-title').value.trim();
    const url = document.getElementById('link-url').value.trim();
    if (!title || !url) return;
    store.state.links.push({ id: `lnk-${Date.now()}`, icon, title, url });
    saveState();
    renderNotesAndLinks();
    closeAllModals();
    showToast(`Added ${title} link!`, 'success');
  });

  // Close modal controls
  document.querySelectorAll('.btn-close-modal').forEach((btn) => {
    btn.addEventListener('click', closeAllModals);
  });
  document.getElementById('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeAllModals();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
  });

  // Auto-pull live quotes & RSS silently on startup
  if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('pull', false);
  } else {
    refreshStocks(true);
    fetchAllNews(true);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDashboard);
} else {
  initDashboard();
}
