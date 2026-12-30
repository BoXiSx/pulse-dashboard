// ==================== SAVINGS ACCOUNTS & MONTH-BY-MONTH INTEREST ====================

import { store, saveState } from '../state.js';
import { escapeHTML, showToast, formatMoney, normalizeBirthDate } from '../utils.js';
import { openModal } from '../ui.js';
import { syncWithGoogleSheets } from '../sheets-api.js';

function addMonthsClamped(year, monthIndex, day, monthsToAdd) {
  const targetMonthTotal = year * 12 + monthIndex + monthsToAdd;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(day, maxDay));
}

export function calculateSavingsSchedule(acc) {
  const principal = Math.max(0, Number(acc.principal) || 0);
  const annualRate = Math.max(0, Number(acc.annualRate) || 0);
  const taxPct = Math.min(99, Math.max(0, Number(acc.taxPct) || 0));
  const compounding = acc.compounding === 'simple' ? 'simple' : 'monthly';
  const effectiveMonthlyRate = (annualRate / 100 / 12) * (1 - taxPct / 100);

  const normStart = normalizeBirthDate(acc.startDate);
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let startYear = todayMidnight.getFullYear();
  let startMonth = todayMidnight.getMonth();
  let startDay = todayMidnight.getDate();
  if (normStart) {
    const parts = normStart.split('-').map(Number);
    if (parts.length === 3 && parts[0]) {
      startYear = parts[0];
      startMonth = parts[1] - 1;
      startDay = parts[2];
    }
  }
  const startDateObj = new Date(startYear, startMonth, startDay);

  let elapsedFullMonths = 0;
  if (startDateObj <= todayMidnight) {
    elapsedFullMonths = (todayMidnight.getFullYear() - startYear) * 12 + (todayMidnight.getMonth() - startMonth);
    const annivDate = addMonthsClamped(startYear, startMonth, startDay, elapsedFullMonths);
    if (annivDate > todayMidnight) elapsedFullMonths = Math.max(0, elapsedFullMonths - 1);
  }

  const rows = [];
  let balance = principal;
  let cumulativeInterest = 0;

  for (let m = 1; m <= elapsedFullMonths; m++) {
    const d = addMonthsClamped(startYear, startMonth, startDay, m);
    const base = compounding === 'monthly' ? balance : principal;
    const monthInterest = base * effectiveMonthlyRate;
    balance += monthInterest;
    cumulativeInterest += monthInterest;
    rows.push({
      monthNum: m,
      dateLabel: d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
      interest: monthInterest,
      cumulativeInterest,
      balance,
      isProjected: false,
      isPartial: false
    });
  }

  // Partial accrued interest for the current ongoing month
  let currentBalance = balance;
  let totalInterest = cumulativeInterest;
  let partialInterest = 0;
  if (startDateObj < todayMidnight) {
    const lastCycleDate = addMonthsClamped(startYear, startMonth, startDay, elapsedFullMonths);
    const nextCycleDate = addMonthsClamped(startYear, startMonth, startDay, elapsedFullMonths + 1);
    const cycleDays = Math.max(1, Math.round((nextCycleDate - lastCycleDate) / 86400000));
    const elapsedDays = Math.max(0, Math.round((todayMidnight - lastCycleDate) / 86400000));
    if (elapsedDays > 0 && elapsedDays < cycleDays) {
      const base = compounding === 'monthly' ? balance : principal;
      partialInterest = base * effectiveMonthlyRate * (elapsedDays / cycleDays);
      currentBalance = balance + partialInterest;
      totalInterest = cumulativeInterest + partialInterest;
      rows.push({
        monthNum: elapsedFullMonths + 1,
        dateLabel: `Today (${elapsedDays}/${cycleDays}d)`,
        interest: partialInterest,
        cumulativeInterest: totalInterest,
        balance: currentBalance,
        isProjected: false,
        isPartial: true
      });
    }
  }

  // Next 6 upcoming projected months
  let projBalance = balance;
  let projCumulative = cumulativeInterest;
  const futureMonths = 6;
  for (let f = 1; f <= futureMonths; f++) {
    const m = elapsedFullMonths + f;
    const d = addMonthsClamped(startYear, startMonth, startDay, m);
    const base = compounding === 'monthly' ? projBalance : principal;
    const monthInterest = base * effectiveMonthlyRate;
    projBalance += monthInterest;
    projCumulative += monthInterest;
    rows.push({
      monthNum: m,
      dateLabel: d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
      interest: monthInterest,
      cumulativeInterest: projCumulative,
      balance: projBalance,
      isProjected: true,
      isPartial: false
    });
  }

  const currentMonthlyInterest = (compounding === 'monthly' ? currentBalance : principal) * effectiveMonthlyRate;
  const totalGainPct = principal > 0 ? (totalInterest / principal) * 100 : 0;

  return {
    principal,
    annualRate,
    taxPct,
    compounding,
    startDateObj,
    elapsedFullMonths,
    currentBalance,
    totalInterest,
    totalGainPct,
    currentMonthlyInterest,
    rows
  };
}

export function updateWealthSummary() {
  const { state } = store;
  let stocksValue = 0;
  let stocksCost = 0;
  let stocksPrevValue = 0;

  (state.stocks || []).forEach((s) => {
    const shares = Number(s.shares) || 0;
    const avg = Number(s.avgPrice) || 0;
    const cur = Number(s.currentPrice) || avg;
    const prev = Number(s.prevClose) || cur;
    stocksValue += shares * cur;
    stocksCost += shares * avg;
    stocksPrevValue += shares * prev;
  });

  let savingsValue = 0;
  let savingsInterest = 0;
  (state.savings || []).forEach((acc) => {
    const calc = calculateSavingsSchedule(acc);
    savingsValue += calc.currentBalance;
    savingsInterest += calc.totalInterest;
  });

  const hasSavings = (state.savings || []).length > 0;
  const combinedTotal = stocksValue + savingsValue;
  const stocksDayChange = stocksValue - stocksPrevValue;
  const stocksDayPct = stocksPrevValue > 0 ? (stocksDayChange / stocksPrevValue) * 100 : 0;
  const stocksPL = stocksValue - stocksCost;
  const stocksPLPct = stocksCost > 0 ? (stocksPL / stocksCost) * 100 : 0;

  const labelEl = document.getElementById('kpi-portfolio-label');
  const valEl = document.getElementById('kpi-portfolio-value');
  const changeEl = document.getElementById('kpi-portfolio-change');
  const splitEl = document.getElementById('kpi-portfolio-split');

  if (labelEl) labelEl.textContent = hasSavings ? 'Total Net Worth' : 'Portfolio Value';
  if (valEl) valEl.textContent = formatMoney(hasSavings ? combinedTotal : stocksValue);

  const dayUp = stocksDayChange >= 0;
  if (changeEl) {
    changeEl.textContent = `${formatMoney(stocksDayChange, true)} (${dayUp ? '+' : ''}${stocksDayPct.toFixed(2)}%) stocks today`;
    changeEl.className = `text-xs font-medium mt-1 tabular-nums ${dayUp ? 'text-emerald-500' : 'text-rose-500'}`;
  }

  if (splitEl) {
    if (hasSavings) {
      splitEl.classList.remove('hidden');
      splitEl.textContent = `Stocks ${formatMoney(stocksValue)} • Savings ${formatMoney(savingsValue)}`;
    } else {
      splitEl.classList.add('hidden');
    }
  }

  const costEl = document.getElementById('stocks-total-cost');
  if (costEl) costEl.textContent = formatMoney(stocksCost);

  const plEl = document.getElementById('stocks-total-pl');
  const plUp = stocksPL >= 0;
  if (plEl) {
    plEl.textContent = `${formatMoney(stocksPL, true)} (${plUp ? '+' : ''}${stocksPLPct.toFixed(2)}%)`;
    plEl.className = `font-semibold tabular-nums ${plUp ? 'text-emerald-500' : 'text-rose-500'}`;
  }

  const badgeEl = document.getElementById('savings-subtotal-badge');
  const footerSavingsRow = document.getElementById('footer-savings-row');
  if (hasSavings) {
    if (badgeEl) {
      badgeEl.classList.remove('hidden');
      badgeEl.textContent = `${formatMoney(savingsValue)} (${formatMoney(savingsInterest, true)})`;
    }
    if (footerSavingsRow) {
      footerSavingsRow.classList.remove('hidden');
      document.getElementById('footer-savings-total').textContent = formatMoney(savingsValue);
      document.getElementById('footer-savings-interest').textContent = `(${formatMoney(savingsInterest, true)} interest)`;
      document.getElementById('footer-combined-total').textContent = formatMoney(combinedTotal);
    }
  } else {
    if (badgeEl) badgeEl.classList.add('hidden');
    if (footerSavingsRow) footerSavingsRow.classList.add('hidden');
  }
}

export function renderSavings() {
  const listEl = document.getElementById('savings-list');
  if (!listEl) return;

  updateWealthSummary();

  const accounts = store.state.savings || [];
  if (!accounts.length) {
    listEl.innerHTML = `
      <div class="px-5 py-4 text-center text-xs text-slate-400">
        No savings accounts yet. Click <strong>+ Add Savings</strong> to track a fixed-rate savings account month by month.
      </div>
    `;
    return;
  }

  listEl.innerHTML = accounts.map((acc) => {
    const calc = calculateSavingsSchedule(acc);
    const isExpanded = store.expandedSavingsIds.has(acc.id);
    const startLabel = calc.startDateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const taxTag = calc.taxPct > 0 ? ` • ${calc.taxPct}% tax` : '';

    const breakdownHTML = isExpanded ? `
      <div class="mt-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <div class="px-3.5 py-2 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span>Month-by-Month Growth (${calc.compounding === 'monthly' ? 'Compounded' : 'Simple'})</span>
          <span class="text-emerald-600 dark:text-emerald-400">~${formatMoney(calc.currentMonthlyInterest, true)}/mo</span>
        </div>
        <div class="max-h-56 overflow-y-auto">
          <table class="w-full text-left text-xs tabular-nums">
            <thead class="sticky top-0 bg-slate-100/95 dark:bg-slate-800/95 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th class="px-3.5 py-1.5 font-semibold">Month</th>
                <th class="px-3 py-1.5 font-semibold text-right">+ Interest</th>
                <th class="px-3 py-1.5 font-semibold text-right hidden sm:table-cell">Total Interest</th>
                <th class="px-3.5 py-1.5 font-semibold text-right">Balance</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/60 dark:divide-slate-800/70">
              <tr class="text-slate-500 dark:text-slate-400">
                <td class="px-3.5 py-1.5">Deposit (${escapeHTML(startLabel)})</td>
                <td class="px-3 py-1.5 text-right">—</td>
                <td class="px-3 py-1.5 text-right hidden sm:table-cell">${formatMoney(0)}</td>
                <td class="px-3.5 py-1.5 text-right font-semibold text-slate-700 dark:text-slate-200">${formatMoney(calc.principal)}</td>
              </tr>
              ${calc.rows.map((r) => `
                <tr class="${r.isProjected ? 'opacity-65 bg-slate-100/40 dark:bg-slate-900/30' : (r.isPartial ? 'bg-emerald-500/5 font-medium' : '')}">
                  <td class="px-3.5 py-1.5 whitespace-nowrap">
                    <span class="font-medium text-slate-700 dark:text-slate-200">${r.isPartial ? escapeHTML(r.dateLabel) : `Mo ${r.monthNum} • ${escapeHTML(r.dateLabel)}`}</span>
                    ${r.isProjected ? '<span class="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-500/15 text-indigo-500">Est.</span>' : ''}
                  </td>
                  <td class="px-3 py-1.5 text-right font-semibold text-emerald-500">${formatMoney(r.interest, true)}</td>
                  <td class="px-3 py-1.5 text-right text-slate-500 dark:text-slate-400 hidden sm:table-cell">${formatMoney(r.cumulativeInterest, true)}</td>
                  <td class="px-3.5 py-1.5 text-right font-bold text-slate-800 dark:text-slate-100">${formatMoney(r.balance)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : '';

    return `
      <div class="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center font-bold text-xs text-emerald-600 dark:text-emerald-400 shrink-0">
              ${calc.annualRate.toFixed(1)}%
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-bold text-sm tracking-tight truncate">${escapeHTML(acc.name)}</span>
                <span class="text-xs text-slate-400 tabular-nums">dep. ${formatMoney(calc.principal)}</span>
              </div>
              <div class="text-xs text-slate-500 dark:text-slate-400 truncate">
                Since ${escapeHTML(startLabel)} • ${calc.annualRate}% p.a.${escapeHTML(taxTag)} • ~${formatMoney(calc.currentMonthlyInterest, true)}/mo
              </div>
            </div>
          </div>

          <div class="flex items-center gap-3 sm:gap-4 shrink-0">
            <div class="text-right tabular-nums">
              <div class="font-bold text-sm">${formatMoney(calc.currentBalance)}</div>
              <div class="text-[11px] font-semibold text-emerald-500">
                ${formatMoney(calc.totalInterest, true)} (+${calc.totalGainPct.toFixed(2)}%)
              </div>
            </div>

            <div class="flex items-center gap-1">
              <button type="button" onclick="toggleSavingsBreakdown('${acc.id}')" title="Month-by-Month Growth Breakdown"
                class="px-2 py-1.5 rounded-lg text-[11px] font-semibold transition flex items-center gap-1 ${
                  isExpanded
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-500'
                }">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
                <span class="hidden sm:inline">${isExpanded ? 'Hide' : 'Monthly'}</span>
              </button>
              <button type="button" onclick="openSavingsModal('${acc.id}')" title="Edit Savings Account"
                class="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-indigo-500/10 transition">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
              </button>
              <button type="button" onclick="deleteSavings('${acc.id}')" title="Delete Savings Account"
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              </button>
            </div>
          </div>
        </div>
        ${breakdownHTML}
      </div>
    `;
  }).join('');
}

export function toggleSavingsBreakdown(id) {
  if (store.expandedSavingsIds.has(id)) {
    store.expandedSavingsIds.delete(id);
  } else {
    store.expandedSavingsIds.add(id);
  }
  renderSavings();
}

export function updateSavingsModalPreview() {
  const box = document.getElementById('savings-modal-preview');
  if (!box) return;
  const principal = parseFloat(document.getElementById('savings-principal').value) || 0;
  const annualRate = parseFloat(document.getElementById('savings-rate').value) || 0;
  const startDate = document.getElementById('savings-date').value;
  const compounding = document.getElementById('savings-compounding').value;
  const taxPct = parseFloat(document.getElementById('savings-tax').value) || 0;

  if (principal <= 0) {
    box.innerHTML = 'Enter deposited amount &amp; interest rate to preview monthly growth.';
    return;
  }

  const calc = calculateSavingsSchedule({ principal, annualRate, startDate, compounding, taxPct });
  const effMonthlyRate = (annualRate / 100 / 12) * (1 - Math.min(99, Math.max(0, taxPct)) / 100);
  const after12m = compounding === 'monthly'
    ? principal * Math.pow(1 + effMonthlyRate, 12)
    : principal * (1 + effMonthlyRate * 12);
  const yearGain = after12m - principal;

  box.innerHTML = `
    <div class="flex justify-between"><span>Current Balance Today:</span><strong>${formatMoney(calc.currentBalance)} (${formatMoney(calc.totalInterest, true)})</strong></div>
    <div class="flex justify-between"><span>Est. Monthly Interest:</span><strong>${formatMoney(calc.currentMonthlyInterest, true)} / month</strong></div>
    <div class="flex justify-between"><span>12-Month Growth from Deposit:</span><strong>${formatMoney(after12m)} (${formatMoney(yearGain, true)})</strong></div>
  `;
}

export function openSavingsModal(editId = null) {
  const titleEl = document.getElementById('modal-savings-title');
  document.getElementById('savings-edit-id').value = editId || '';

  if (editId) {
    const acc = (store.state.savings || []).find((a) => a.id === editId);
    if (!acc) return;
    titleEl.textContent = `Edit ${acc.name}`;
    document.getElementById('savings-name').value = acc.name || '';
    document.getElementById('savings-principal').value = acc.principal;
    document.getElementById('savings-date').value = normalizeBirthDate(acc.startDate);
    document.getElementById('savings-rate').value = acc.annualRate;
    document.getElementById('savings-compounding').value = acc.compounding === 'simple' ? 'simple' : 'monthly';
    document.getElementById('savings-tax').value = acc.taxPct || '';
  } else {
    titleEl.textContent = 'Add Savings Account';
    document.getElementById('form-savings').reset();
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    document.getElementById('savings-date').value = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    document.getElementById('savings-compounding').value = 'monthly';
  }
  updateSavingsModalPreview();
  openModal('modal-savings');
}

export function deleteSavings(id) {
  store.state.savings = (store.state.savings || []).filter((a) => a.id !== id);
  store.expandedSavingsIds.delete(id);
  saveState();
  renderSavings();
  showToast('Savings account removed.', 'info');
  if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('push', false);
  }
}
