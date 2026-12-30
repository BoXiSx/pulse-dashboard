// ==================== DATA IMPORTERS & JSON BACKUP ====================

import { store, saveState, mergeWithDefaults } from './state.js';
import { showToast, normalizeBirthDate, normalizeMonthDay } from './utils.js';
import { applyTheme, applyWidgetVisibility, closeAllModals } from './ui.js';
import { lookupSlovakNameDay } from './widgets/birthdays.js';

export function splitCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseTrading212CSV(rawText) {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];

  const header = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  const isT212Export = header.includes('action') && header.includes('ticker') && header.some((h) => h.includes('shares'));

  if (isT212Export) {
    const idxAction = header.indexOf('action');
    const idxTicker = header.indexOf('ticker');
    const idxName = header.indexOf('name');
    const idxShares = header.findIndex((h) => h.includes('no. of shares') || h === 'shares');
    const idxPrice = header.findIndex((h) => h.includes('price / share') || h === 'price');
    const idxExRate = header.findIndex((h) => h.includes('exchange rate'));
    const idxTotal = header.findIndex((h) => h.startsWith('total'));

    const holdings = {};
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCSVLine(lines[i]);
      const action = (cols[idxAction] || '').toLowerCase();
      const ticker = (cols[idxTicker] || '').trim().toUpperCase();
      if (!ticker) continue;

      const name = (cols[idxName] || ticker).trim();
      const shares = parseFloat(cols[idxShares]) || 0;
      if (shares <= 0) continue;

      const totalVal = idxTotal >= 0 ? parseFloat(cols[idxTotal]) : NaN;
      const rawPrice = parseFloat(cols[idxPrice]) || 0;
      const exRate = idxExRate >= 0 ? (parseFloat(cols[idxExRate]) || 1) : 1;
      const unitPrice = !isNaN(totalVal) && totalVal > 0 ? (totalVal / shares) : (rawPrice / (exRate || 1));

      if (!holdings[ticker]) {
        holdings[ticker] = { symbol: ticker, name, shares: 0, totalCost: 0, lastPrice: unitPrice };
      }
      const h = holdings[ticker];
      h.lastPrice = unitPrice || h.lastPrice;

      if (action.includes('buy')) {
        h.shares += shares;
        h.totalCost += shares * unitPrice;
      } else if (action.includes('sell')) {
        const avgBefore = h.shares > 0 ? h.totalCost / h.shares : 0;
        h.shares = Math.max(0, h.shares - shares);
        h.totalCost = Math.max(0, h.shares * avgBefore);
      }
    }

    return Object.values(holdings)
      .filter((h) => h.shares > 0.0001)
      .map((h, idx) => {
        const avg = h.shares > 0 ? Number((h.totalCost / h.shares).toFixed(2)) : 0;
        const cur = Number((h.lastPrice || avg).toFixed(2));
        return {
          id: `stk-t212-${Date.now()}-${idx}`,
          symbol: h.symbol,
          name: h.name,
          shares: Number(h.shares.toFixed(5)),
          avgPrice: avg,
          currentPrice: cur,
          prevClose: cur,
          history: [cur, cur]
        };
      });
  }

  const startRow = header[0] === 'ticker' || header[0] === 'symbol' ? 1 : 0;
  const parsed = [];
  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    if (cols.length < 3) continue;
    const symbol = cols[0].toUpperCase();
    const name = cols[1] || symbol;
    const shares = parseFloat(cols[2]) || 0;
    const avgPrice = parseFloat(cols[3]) || 0;
    const currentPrice = parseFloat(cols[4]) || avgPrice;
    if (!symbol || shares <= 0) continue;

    parsed.push({
      id: `stk-imp-${Date.now()}-${i}`,
      symbol,
      name,
      shares,
      avgPrice,
      currentPrice,
      prevClose: currentPrice,
      history: [currentPrice, currentPrice]
    });
  }
  return parsed;
}

export function parseVCardBirthdays(vcfText) {
  const cards = vcfText.split(/BEGIN:VCARD/i).slice(1);
  const found = [];
  cards.forEach((card, idx) => {
    const fnMatch = card.match(/^FN[^:]*:(.+)$/im);
    const bdayMatch = card.match(/^BDAY[^:]*:(.+)$/im);
    if (!fnMatch || !bdayMatch) return;

    const name = fnMatch[1].trim();
    const rawDate = bdayMatch[1].trim().replace(/T.*$/, '');
    let isoDate = '';

    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      isoDate = rawDate;
    } else if (/^\d{8}$/.test(rawDate)) {
      isoDate = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
    } else if (/^--\d{2}-?\d{2}$/.test(rawDate)) {
      const cleaned = rawDate.replace(/-/g, '');
      isoDate = `1995-${cleaned.slice(0, 2)}-${cleaned.slice(2, 4)}`;
    }

    if (name && isoDate) {
      found.push({
        id: `bd-vcf-${Date.now()}-${idx}`,
        name,
        date: isoDate,
        nameDay: lookupSlovakNameDay(name),
        tag: 'Contacts',
        note: ''
      });
    }
  });
  return found;
}

export function parseBulkBirthdaysText(rawText) {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const found = [];
  lines.forEach((line, idx) => {
    const cols = splitCSVLine(line);
    if (cols.length < 2) return;
    const name = cols[0];
    const date = normalizeBirthDate(cols[1]);

    const col2AsNameDay = normalizeMonthDay(cols[2]);
    let nameDay = '';
    let tag = 'Friend';
    let note = '';

    if (cols.length >= 5 || col2AsNameDay || cols[2] === '') {
      nameDay = col2AsNameDay || lookupSlovakNameDay(name);
      tag = cols[3] || 'Friend';
      note = cols[4] || '';
    } else {
      nameDay = lookupSlovakNameDay(name);
      tag = cols[2] || 'Friend';
      note = cols[3] || '';
    }

    if (!name || (!date && !nameDay)) return;
    found.push({
      id: `bd-imp-${Date.now()}-${idx}`,
      name,
      date,
      nameDay,
      tag,
      note
    });
  });
  return found;
}

export function exportDashboardJSON() {
  try {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulse-dashboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded! Save it in your Google Drive folder.', 'success');
  } catch (err) {
    showToast('Could not export JSON backup.', 'error');
  }
}

export function importDashboardJSON(file, onRenderAll) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || '{}'));
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
      store.state = mergeWithDefaults(parsed);
      saveState();
      applyTheme();
      applyWidgetVisibility();
      if (typeof onRenderAll === 'function') onRenderAll();
      closeAllModals();
      showToast('Dashboard backup restored!', 'success');
    } catch (err) {
      showToast('Invalid backup JSON file.', 'error');
    }
  };
  reader.readAsText(file);
}
