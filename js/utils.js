// ==================== UTILITIES & FORMATTERS ====================

import { store } from './state.js';

export function escapeHTML(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const styles = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    info: 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700'
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-xl text-xs font-semibold flex items-center gap-2 transition-all duration-300 opacity-0 translate-y-2 ${styles[type] || styles.info}`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('opacity-0', 'translate-y-2');
  });

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3600);
}

export async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    // Fall back to execCommand below
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

export function getTargetCurrencyISO() {
  const map = { '$': 'USD', '€': 'EUR', '£': 'GBP', 'Kč': 'CZK' };
  return map[store.state.settings.currency] || 'EUR';
}

export function formatMoney(amount, showPlus = false) {
  const num = Number(amount) || 0;
  const sym = store.state.settings.currency || '€';
  const sign = num < 0 ? '-' : (showPlus && num > 0 ? '+' : '');
  const absFormatted = Math.abs(num).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (sym === 'Kč') return `${sign}${absFormatted} ${sym}`;
  return `${sign}${sym}${absFormatted}`;
}

export function timeAgo(isoStr) {
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function toYahooTicker(rawSymbol) {
  const sym = String(rawSymbol || '').trim().toUpperCase();
  if (!sym) return '';
  if (sym.includes(':')) {
    const [ex, ticker] = sym.split(':');
    const suffixMap = {
      ETR: '.DE', FRA: '.F', AMS: '.AS', LON: '.L',
      EPA: '.PA', BIT: '.MI', SWX: '.SW', VIE: '.VI',
      NASDAQ: '', NYSE: ''
    };
    return `${ticker}${suffixMap[ex] !== undefined ? suffixMap[ex] : ''}`;
  }
  const euBareMap = {
    VWCE: 'VWCE.DE', VUAA: 'VUAA.DE', SXR8: 'SXR8.DE',
    EUNL: 'EUNL.DE', IWDA: 'IWDA.AS', VWRL: 'VWRL.AS'
  };
  return euBareMap[sym] || sym;
}

export function createSparklineSVG(history, isPositive) {
  const pts = Array.isArray(history) && history.length >= 2 ? history : [1, 1];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const w = 68;
  const h = 24;
  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - 3 - ((v - min) / range) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const stroke = isPositive ? '#10b981' : '#f43f5e';
  return `
    <svg class="w-16 h-6 shrink-0 hidden sm:block" viewBox="0 0 ${w} ${h}" fill="none">
      <polyline points="${coords}" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `;
}

export function normalizeMonthDay(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const pad = (n) => String(n).padStart(2, '0');

  const dotMatch = s.match(/^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?(?:\s*\d{4})?$/);
  if (dotMatch) {
    const day = Number(dotMatch[1]);
    const month = Number(dotMatch[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${pad(month)}-${pad(day)}`;
  }
  const isoFull = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoFull) {
    const month = Number(isoFull[2]);
    const day = Number(isoFull[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${pad(month)}-${pad(day)}`;
  }
  const mdMatch = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (mdMatch) {
    const month = Number(mdMatch[1]);
    const day = Number(mdMatch[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${pad(month)}-${pad(day)}`;
  }
  return '';
}

export function normalizeBirthDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const sk = s.match(/^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})$/);
  if (sk) return `${sk[3]}-${pad(sk[2])}-${pad(sk[1])}`;
  return '';
}
