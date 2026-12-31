// ==================== SAVINGS ACCOUNTS (SINGLE-ROW MONTHLY AUTO-GROWTH) ====================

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

function getTodayISO() {
  const today = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

export function calculateSavingsBalance(acc, asOfDateStr = '') {
  const principal = Math.max(0, Number(acc.principal) || 0);
  const annualRate = Math.max(0, Number(acc.annualRate) || 0);
  const taxPct = Math.min(99, Math.max(0, Number(acc.taxPct) || 0));
  const compounding = acc.compounding === 'simple' ? 'simple' : 'monthly';
  const effectiveMonthlyRate = (annualRate / 100 / 12) * (1 - taxPct / 100);

  const normAsOf = normalizeBirthDate(asOfDateStr);
  const now = new Date();
  let refDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (normAsOf) {
    const p = normAsOf.split('-').map(Number);
    if (p.length === 3 && p[0]) refDate = new Date(p[0], p[1] - 1, p[2]);
  }

  const normStart = normalizeBirthDate(acc.startDate);
  let startYear = refDate.getFullYear();
  let startMonth = refDate.getMonth();
  let startDay = refDate.getDate();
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
  if (startDateObj <= refDate) {
    elapsedFullMonths = (refDate.getFullYear() - startYear) * 12 + (refDate.getMonth() - startMonth);
    const annivDate = addMonthsClamped(startYear, startMonth, startDay, elapsedFullMonths);
    if (annivDate > refDate) elapsedFullMonths = Math.max(0, elapsedFullMonths - 1);
  }

  // Apply interest after each completed month
  let balance = principal;
  let totalInterest = 0;
  for (let m = 1; m <= elapsedFullMonths; m++) {
    const base = compounding === 'monthly' ? balance : principal;
    const monthInterest = base * effectiveMonthlyRate;
    balance += monthInterest;
    totalInterest += monthInterest;
  }

  const lastCycleDate = addMonthsClamped(startYear, startMonth, startDay, elapsedFullMonths);
  const nextCreditDate = addMonthsClamped(startYear, startMonth, startDay, elapsedFullMonths + 1);

  // Pro-rated mid-month accrued interest (available during mid-month top-ups/withdrawals)
  let partialInterest = 0;
  if (startDateObj < refDate) {
    const cycleDays = Math.max(1, Math.round((nextCreditDate - lastCycleDate) / 86400000));
    const elapsedDays = Math.max(0, Math.round((refDate - lastCycleDate) / 86400000));
    if (elapsedDays > 0 && elapsedDays < cycleDays) {
      const base = compounding === 'monthly' ? balance : principal;
      partialInterest = base * effectiveMonthlyRate * (elapsedDays / cycleDays);
    }
  }

  const currentMonthlyInterest = (compounding === 'monthly' ? balance : principal) * effectiveMonthlyRate;
  const totalGainPct = principal > 0 ? (totalInterest / principal) * 100 : 0;

  return {
    principal,
    annualRate,
    taxPct,
    compounding,
    startDateObj,
    elapsedFullMonths,
    currentBalance: balance,
    totalInterest,
    partialInterest,
    totalGainPct,
    currentMonthlyInterest,
    nextCreditDate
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
    const calc = calculateSavingsBalance(acc);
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
        No savings accounts yet. Click <strong>+ Add Savings</strong> to track a fixed-rate savings account that updates automatically each month.
      </div>
    `;
    return;
  }

  listEl.innerHTML = accounts.map((acc) => {
    const calc = calculateSavingsBalance(acc);
    const startLabel = calc.startDateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const nextLabel = calc.nextCreditDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const taxTag = calc.taxPct > 0 ? ` • ${calc.taxPct}% tax` : '';

    return `
      <div class="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center font-bold text-xs text-emerald-600 dark:text-emerald-400 shrink-0">
            ${calc.annualRate.toFixed(1)}%
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-bold text-sm tracking-tight truncate">${escapeHTML(acc.name)}</span>
              <span class="text-xs text-slate-400 tabular-nums">base ${formatMoney(calc.principal)}</span>
            </div>
            <div class="text-xs text-slate-500 dark:text-slate-400 truncate">
              Since ${escapeHTML(startLabel)} • ${calc.annualRate}% p.a.${escapeHTML(taxTag)} • +${formatMoney(calc.currentMonthlyInterest)}/mo (next ${escapeHTML(nextLabel)})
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
            <button type="button" onclick="openSavingsTopUpModal('${acc.id}')" title="Add or Withdraw Money"
              class="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition flex items-center gap-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
              <span class="hidden sm:inline">Top Up</span>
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
    `;
  }).join('');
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
    box.innerHTML = 'Enter amount &amp; interest rate to preview monthly growth.';
    return;
  }

  const calc = calculateSavingsBalance({ principal, annualRate, startDate, compounding, taxPct });
  const effMonthlyRate = (annualRate / 100 / 12) * (1 - Math.min(99, Math.max(0, taxPct)) / 100);
  const after12m = compounding === 'monthly'
    ? principal * Math.pow(1 + effMonthlyRate, 12)
    : principal * (1 + effMonthlyRate * 12);
  const yearGain = after12m - principal;
  const nextLabel = calc.nextCreditDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  box.innerHTML = `
    <div class="flex justify-between"><span>Current Balance (${calc.elapsedFullMonths} mo):</span><strong>${formatMoney(calc.currentBalance)} (${formatMoney(calc.totalInterest, true)})</strong></div>
    <div class="flex justify-between"><span>Next Auto-Update (${escapeHTML(nextLabel)}):</span><strong>${formatMoney(calc.currentMonthlyInterest, true)} / month</strong></div>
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
    document.getElementById('savings-date').value = getTodayISO();
    document.getElementById('savings-compounding').value = 'monthly';
  }
  updateSavingsModalPreview();
  openModal('modal-savings');
}

export function updateSavingsTopUpPreview() {
  const id = document.getElementById('topup-savings-id').value;
  const box = document.getElementById('topup-preview');
  const acc = (store.state.savings || []).find((a) => a.id === id);
  if (!box || !acc) return;

  const type = document.getElementById('topup-type').value;
  const rawAmt = Math.max(0, parseFloat(document.getElementById('topup-amount').value) || 0);
  const delta = type === 'withdraw' ? -rawAmt : rawAmt;
  const dateStr = document.getElementById('topup-date').value || getTodayISO();
  const includePartial = document.getElementById('topup-include-partial').checked;

  const calc = calculateSavingsBalance(acc, dateStr);
  const baseBefore = calc.currentBalance + (includePartial ? calc.partialInterest : 0);
  const newBalance = Math.max(0, Number((baseBefore + delta).toFixed(2)));
  const effMonthlyRate = (calc.annualRate / 100 / 12) * (1 - calc.taxPct / 100);
  const newMonthlyInterest = newBalance * effMonthlyRate;

  const partialRow = calc.partialInterest > 0.005
    ? `<div class="flex justify-between"><span>Mid-month accrued interest:</span><strong>${includePartial ? formatMoney(calc.partialInterest, true) : formatMoney(0)}</strong></div>`
    : '';

  box.innerHTML = `
    <div class="flex justify-between"><span>Current Balance:</span><strong>${formatMoney(calc.currentBalance)}</strong></div>
    ${partialRow}
    <div class="flex justify-between"><span>${type === 'withdraw' ? 'Withdrawal' : 'Additional Deposit'}:</span><strong>${formatMoney(delta, true)}</strong></div>
    <div class="pt-1 mt-1 border-t border-emerald-500/20 flex justify-between text-emerald-800 dark:text-emerald-200">
      <span>New Balance (starts ${escapeHTML(dateStr)}):</span><strong>${formatMoney(newBalance)}</strong>
    </div>
    <div class="flex justify-between text-[11px] opacity-85">
      <span>New Monthly Auto-Interest:</span><span>~${formatMoney(newMonthlyInterest, true)} / month</span>
    </div>
  `;
}

export function openSavingsTopUpModal(id) {
  const acc = (store.state.savings || []).find((a) => a.id === id);
  if (!acc) return;

  document.getElementById('topup-savings-id').value = acc.id;
  document.getElementById('modal-topup-title').textContent = `Add / Withdraw — ${acc.name}`;
  document.getElementById('topup-type').value = 'deposit';
  document.getElementById('topup-amount').value = '';
  document.getElementById('topup-date').value = getTodayISO();
  document.getElementById('topup-include-partial').checked = true;

  const calc = calculateSavingsBalance(acc, getTodayISO());
  const partialWrap = document.getElementById('topup-partial-wrap');
  if (partialWrap) {
    partialWrap.classList.toggle('hidden', calc.partialInterest <= 0.005);
  }

  updateSavingsTopUpPreview();
  openModal('modal-savings-topup');
  setTimeout(() => {
    const input = document.getElementById('topup-amount');
    if (input) input.focus();
  }, 60);
}

export function deleteSavings(id) {
  store.state.savings = (store.state.savings || []).filter((a) => a.id !== id);
  saveState();
  renderSavings();
  showToast('Savings account removed.', 'info');
  if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('push', false);
  }
}
