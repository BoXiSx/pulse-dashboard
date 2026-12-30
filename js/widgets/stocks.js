// ==================== STOCK PORTFOLIO & WATCHLIST WIDGET ====================

import { store, saveState } from '../state.js';
import {
  escapeHTML,
  showToast,
  getTargetCurrencyISO,
  formatMoney,
  toYahooTicker,
  createSparklineSVG
} from '../utils.js';
import { openModal, closeAllModals } from '../ui.js';
import { syncWithGoogleSheets } from '../sheets-api.js';
import { updateWealthSummary } from './savings.js';

export function renderStocks() {
  const { state } = store;
  const listEl = document.getElementById('stocks-list');
  const badgeEl = document.getElementById('stock-mode-badge');
  const bannerEl = document.getElementById('stock-sim-banner');

  if (store.liveQuoteSource === 'sheets') {
    badgeEl.textContent = 'Google Sheet Live';
    badgeEl.className = 'px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
    bannerEl.classList.add('hidden');
  } else if (store.liveQuoteSource === 'yahoo') {
    badgeEl.textContent = `Live Market (${getTargetCurrencyISO()})`;
    badgeEl.className = 'px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
    bannerEl.classList.add('hidden');
  } else if (store.liveQuoteSource === 'finnhub') {
    badgeEl.textContent = 'Finnhub Live';
    badgeEl.className = 'px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
    bannerEl.classList.add('hidden');
  } else {
    badgeEl.textContent = 'Cached Prices';
    badgeEl.className = 'px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400';
    bannerEl.classList.toggle('hidden', state.stocks.length === 0);
  }

  updateWealthSummary();

  if (!state.stocks.length) {
    listEl.innerHTML = `
      <div class="p-8 text-center text-sm text-slate-400">
        No stocks added yet. Click <strong>Bulk Edit</strong> or <strong>+ Add Stock</strong> to enter your holdings.
      </div>
    `;
    return;
  }

  listEl.innerHTML = state.stocks.map((stk) => {
    const shares = Number(stk.shares) || 0;
    const avg = Number(stk.avgPrice) || 0;
    const cur = Number(stk.currentPrice) || avg;
    const prev = Number(stk.prevClose) || cur;
    const displayTicker = stk.symbol.includes(':') ? stk.symbol.split(':')[1] : stk.symbol;
    const dayDiffPct = prev > 0 ? ((cur - prev) / prev) * 100 : 0;
    const dayIsUp = dayDiffPct >= 0;
    const positionVal = shares * cur;
    const plPct = avg > 0 ? ((cur - avg) / avg) * 100 : 0;
    const plIsUp = plPct >= 0;
    const formattedShares = Number(shares.toFixed(4));

    return `
      <div class="px-5 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center font-bold text-xs text-indigo-600 dark:text-indigo-400 shrink-0">
            ${escapeHTML(displayTicker.slice(0, 4))}
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-bold text-sm tracking-tight">${escapeHTML(displayTicker)}</span>
              <span class="text-xs text-slate-400 tabular-nums">${formattedShares} sh • avg ${formatMoney(avg)}</span>
            </div>
            <div class="text-xs text-slate-500 dark:text-slate-400 truncate">${escapeHTML(stk.name || stk.symbol)}</div>
          </div>
        </div>

        <div class="flex items-center gap-4 shrink-0">
          ${createSparklineSVG(stk.history, dayIsUp)}

          <div class="text-right tabular-nums">
            <div class="font-bold text-sm">${formatMoney(cur)}</div>
            <div class="text-[11px] font-semibold ${dayIsUp ? 'text-emerald-500' : 'text-rose-500'}">
              ${dayIsUp ? '▲' : '▼'} ${Math.abs(dayDiffPct).toFixed(2)}%
            </div>
          </div>

          <div class="text-right tabular-nums hidden sm:block min-w-[78px]">
            <div class="font-bold text-sm">${formatMoney(positionVal)}</div>
            <div class="text-[11px] font-semibold ${plIsUp ? 'text-emerald-500' : 'text-rose-500'}">
              ${plIsUp ? '+' : ''}${plPct.toFixed(1)}% P&amp;L
            </div>
          </div>

          <div class="flex items-center gap-1">
            <button type="button" onclick="openStockModal('${stk.id}')" title="Edit Stock"
              class="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-indigo-500/10 transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
            </button>
            <button type="button" onclick="deleteStock('${stk.id}')" title="Delete Stock"
              class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function fetchYahooChart(yahooTicker) {
  const url1 = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?range=5d&interval=1d`;
  const url2 = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?range=5d&interval=1d`;
  const gateways = [
    { url: `https://api.allorigins.win/get?url=${encodeURIComponent(url1)}`, wrapped: true },
    { url: `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url1)}`, wrapped: false },
    { url: `https://corsproxy.io/?url=${encodeURIComponent(url2)}`, wrapped: false },
    { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(url2)}`, wrapped: false }
  ];

  for (const gw of gateways) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const res = await fetch(gw.url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const rawData = await res.json();
      const data = gw.wrapped ? (rawData && rawData.contents ? JSON.parse(rawData.contents) : null) : rawData;
      const result = data && data.chart && data.chart.result && data.chart.result[0];
      if (result && result.meta && typeof result.meta.regularMarketPrice === 'number') {
        return result;
      }
    } catch (err) {
      clearTimeout(timer);
    }
  }
  return null;
}

async function fetchLiveMarketQuotes(silent = false) {
  const { state } = store;
  if (!state.stocks.length) return false;
  const targetCur = getTargetCurrencyISO();
  const fxCache = { [targetCur]: 1 };

  async function getFxRate(fromCur) {
    let cur = String(fromCur || targetCur).toUpperCase();
    let divisor = 1;
    if (fromCur === 'GBp' || cur === 'GBX') {
      cur = 'GBP';
      divisor = 100;
    }
    if (cur === targetCur) return 1 / divisor;
    if (fxCache[cur]) return fxCache[cur] / divisor;

    try {
      const fxCtrl = new AbortController();
      const fxTimer = setTimeout(() => fxCtrl.abort(), 5000);
      const fxRes = await fetch(
        `https://api.frankfurter.dev/v1/latest?from=${encodeURIComponent(cur)}&to=${encodeURIComponent(targetCur)}`,
        { signal: fxCtrl.signal }
      );
      clearTimeout(fxTimer);
      if (fxRes.ok) {
        const fxJson = await fxRes.json();
        const rate = fxJson && fxJson.rates && fxJson.rates[targetCur];
        if (typeof rate === 'number' && rate > 0) {
          fxCache[cur] = rate;
          return rate / divisor;
        }
      }
    } catch (err) {}

    const fxRes = await fetchYahooChart(`${cur}${targetCur}=X`);
    if (fxRes && fxRes.meta && fxRes.meta.regularMarketPrice > 0) {
      fxCache[cur] = fxRes.meta.regularMarketPrice;
      return fxCache[cur] / divisor;
    }
    const invRes = await fetchYahooChart(`${targetCur}${cur}=X`);
    if (invRes && invRes.meta && invRes.meta.regularMarketPrice > 0) {
      fxCache[cur] = 1 / invRes.meta.regularMarketPrice;
      return fxCache[cur] / divisor;
    }
    return 1 / divisor;
  }

  let updatedCount = 0;
  await Promise.all(state.stocks.map(async (stk) => {
    const ySym = toYahooTicker(stk.symbol);
    if (!ySym) return;
    const chart = await fetchYahooChart(ySym);
    if (!chart) return;

    const meta = chart.meta;
    const fx = await getFxRate(meta.currency);
    const livePrice = Number((meta.regularMarketPrice * fx).toFixed(2));
    const rawPrev = meta.chartPreviousClose || meta.previousClose || meta.regularMarketPrice;
    const prevClose = Number((rawPrev * fx).toFixed(2));

    const closes = (chart.indicators && chart.indicators.quote && chart.indicators.quote[0] && chart.indicators.quote[0].close) || [];
    const convertedHist = closes
      .filter((v) => typeof v === 'number' && !isNaN(v))
      .map((v) => Number((v * fx).toFixed(2)));

    if (livePrice > 0) {
      stk.currentPrice = livePrice;
      stk.prevClose = prevClose > 0 ? prevClose : livePrice;
      stk.history = convertedHist.length >= 2 ? [...convertedHist.slice(-6), livePrice] : [stk.prevClose, livePrice];
      updatedCount++;
    }
  }));

  if (updatedCount > 0) {
    store.liveQuoteSource = 'yahoo';
    saveState();
    renderStocks();
    if (!silent) showToast(`Updated ${updatedCount} live prices (in ${targetCur})!`, 'success');
    return true;
  }
  return false;
}

export async function refreshStocks(silent = false) {
  const { state } = store;
  const icon = document.getElementById('icon-refresh-stocks');
  if (icon) icon.classList.add('animate-spin');

  try {
    if ((state.settings.sheetsWebAppUrl || '').trim()) {
      await syncWithGoogleSheets('pull', !silent);
      return;
    }

    const yahooOk = await fetchLiveMarketQuotes(silent);
    if (yahooOk) return;

    const apiKey = (state.settings.finnhubKey || '').trim();
    if (apiKey) {
      let updatedCount = 0;
      await Promise.all(state.stocks.map(async (stk) => {
        try {
          const cleanSymbol = stk.symbol.includes(':') ? stk.symbol.split(':')[1] : stk.symbol;
          const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(cleanSymbol)}&token=${encodeURIComponent(apiKey)}`);
          if (!res.ok) return;
          const data = await res.json();
          if (data && data.c > 0) {
            stk.currentPrice = Number(data.c);
            stk.prevClose = Number(data.pc) || stk.prevClose;
            stk.history = [...(stk.history || []).slice(-6), stk.currentPrice];
            updatedCount++;
          }
        } catch (e) {}
      }));
      if (updatedCount > 0) {
        store.liveQuoteSource = 'finnhub';
        saveState();
        renderStocks();
        if (!silent) showToast(`Updated ${updatedCount} live quotes via Finnhub!`, 'success');
        return;
      }
    }

    if (!silent) {
      showToast('Live market feed unreachable here. Connect Google Sheets in Drive Sync for guaranteed live prices.', 'error');
    }
    renderStocks();
  } finally {
    setTimeout(() => {
      if (icon) icon.classList.remove('animate-spin');
    }, 450);
  }
}

export function openStockModal(editId = null) {
  const titleEl = document.getElementById('modal-stock-title');
  document.getElementById('stock-edit-id').value = editId || '';

  if (editId) {
    const stk = store.state.stocks.find((s) => s.id === editId);
    if (!stk) return;
    titleEl.textContent = `Edit ${stk.symbol}`;
    document.getElementById('stock-symbol').value = stk.symbol;
    document.getElementById('stock-name').value = stk.name;
    document.getElementById('stock-shares').value = stk.shares;
    document.getElementById('stock-avg').value = stk.avgPrice;
    document.getElementById('stock-price').value = stk.currentPrice;
  } else {
    titleEl.textContent = 'Add Stock Position';
    document.getElementById('form-stock').reset();
  }
  openModal('modal-stock');
}

export function deleteStock(id) {
  store.state.stocks = store.state.stocks.filter((s) => s.id !== id);
  saveState();
  renderStocks();
  showToast('Position removed.', 'info');
  if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('push', false);
  }
}

export function buildBulkStockRowHTML(stock = {}) {
  const sym = escapeHTML(stock.symbol || '');
  const name = escapeHTML(stock.name || '');
  const shares = stock.shares !== undefined && stock.shares !== '' ? stock.shares : '';
  const avg = stock.avgPrice !== undefined && stock.avgPrice !== '' ? stock.avgPrice : '';
  const existingId = escapeHTML(stock.id || '');
  return `
    <div class="bulk-stock-row grid grid-cols-12 gap-2 items-center p-2 sm:p-1 rounded-xl bg-slate-50 sm:bg-transparent dark:bg-slate-900/50 sm:dark:bg-transparent border border-slate-200/70 sm:border-0 dark:border-slate-800" data-existing-id="${existingId}">
      <input type="text" data-field="symbol" value="${sym}" placeholder="ETR:VWCE"
        class="col-span-5 sm:col-span-3 uppercase px-2.5 py-2 rounded-xl text-xs font-semibold bg-white sm:bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none" />
      <input type="text" data-field="name" value="${name}" placeholder="Name (optional)"
        class="col-span-6 sm:col-span-4 px-2.5 py-2 rounded-xl text-xs bg-white sm:bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none" />
      <button type="button" onclick="this.closest('.bulk-stock-row').remove()" title="Remove row"
        class="col-span-1 sm:order-last p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
      <input type="number" step="any" min="0" data-field="shares" value="${shares}" placeholder="Shares"
        class="col-span-6 sm:col-span-2 px-2.5 py-2 rounded-xl text-xs bg-white sm:bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none" />
      <input type="number" step="any" min="0" data-field="avgPrice" value="${avg}" placeholder="Avg Buy"
        class="col-span-6 sm:col-span-2 px-2.5 py-2 rounded-xl text-xs bg-white sm:bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none" />
    </div>
  `;
}

export function openBulkStockEditor() {
  const container = document.getElementById('bulk-stocks-rows');
  const rows = store.state.stocks.length ? store.state.stocks : [{}, {}, {}];
  container.innerHTML = rows.map(buildBulkStockRowHTML).join('');
  document.getElementById('textarea-t212-paste').value = '';
  openModal('modal-import-t212');
}

export function addPresetStockRow(symbol, name) {
  const container = document.getElementById('bulk-stocks-rows');
  const emptyRow = Array.from(container.querySelectorAll('.bulk-stock-row')).find(
    (r) => !r.querySelector('[data-field="symbol"]').value.trim()
  );
  if (emptyRow) {
    emptyRow.querySelector('[data-field="symbol"]').value = symbol;
    emptyRow.querySelector('[data-field="name"]').value = name;
    emptyRow.querySelector('[data-field="shares"]').focus();
  } else {
    container.insertAdjacentHTML('beforeend', buildBulkStockRowHTML({ symbol, name }));
    const lastRow = container.lastElementChild;
    if (lastRow) lastRow.querySelector('[data-field="shares"]').focus();
  }
}

export function saveBulkStocks() {
  const { state } = store;
  const rows = Array.from(document.querySelectorAll('#bulk-stocks-rows .bulk-stock-row'));
  const updated = [];

  rows.forEach((row, idx) => {
    const symbol = row.querySelector('[data-field="symbol"]').value.trim().toUpperCase();
    const rawName = row.querySelector('[data-field="name"]').value.trim();
    const shares = parseFloat(row.querySelector('[data-field="shares"]').value) || 0;
    const avgPrice = parseFloat(row.querySelector('[data-field="avgPrice"]').value) || 0;
    const existingId = row.dataset.existingId;
    if (!symbol) return;

    const prev = state.stocks.find((s) => (existingId && s.id === existingId) || s.symbol.toUpperCase() === symbol);
    const cleanLabel = symbol.includes(':') ? symbol.split(':')[1] : symbol;
    const curPrice = prev && prev.currentPrice > 0 ? prev.currentPrice : avgPrice;
    const prevClose = prev && prev.prevClose > 0 ? prev.prevClose : curPrice;

    updated.push({
      id: (prev && prev.id) || `stk-${Date.now()}-${idx}`,
      symbol,
      name: rawName || cleanLabel,
      shares,
      avgPrice,
      currentPrice: curPrice,
      prevClose,
      history: (prev && Array.isArray(prev.history) && prev.history.length >= 2) ? prev.history : [prevClose, curPrice]
    });
  });

  state.stocks = updated;
  saveState();
  renderStocks();
  closeAllModals();
  showToast(`Saved ${updated.length} holdings!`, 'success');

  if ((state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('push', true);
  } else {
    refreshStocks(false);
  }
}

export function applyImportedStocks(imported) {
  const { state } = store;
  if (!imported.length) {
    showToast('No valid stock positions found in that file/list.', 'error');
    return;
  }
  const replaceAll = document.getElementById('checkbox-t212-replace').checked;
  if (replaceAll) {
    state.stocks = imported;
  } else {
    imported.forEach((item) => {
      const existing = state.stocks.find((s) => s.symbol.toUpperCase() === item.symbol.toUpperCase());
      if (existing) {
        existing.shares = item.shares;
        existing.avgPrice = item.avgPrice;
        if (item.currentPrice > 0) existing.currentPrice = item.currentPrice;
      } else {
        state.stocks.push(item);
      }
    });
  }
  saveState();
  renderStocks();
  closeAllModals();
  showToast(`Imported ${imported.length} positions!`, 'success');
  if ((state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('push', true);
  } else {
    refreshStocks(false);
  }
}
