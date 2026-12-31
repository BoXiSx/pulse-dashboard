// ==================== DAILY NEWS FEED WIDGET ====================

import { store, saveState } from '../state.js';
import { escapeHTML, showToast, timeAgo } from '../utils.js';
import { syncWithGoogleSheets, scheduleSheetsPush } from '../sheets-api.js';

export function renderNews() {
  const { state } = store;
  const filterBar = document.getElementById('news-filter-bar');
  const listEl = document.getElementById('news-list');

  const sources = ['All', ...state.feeds.map((f) => f.name)];
  if (!sources.includes(store.activeNewsFilter)) store.activeNewsFilter = 'All';

  filterBar.innerHTML = sources.map((src) => {
    const isActive = store.activeNewsFilter === src;
    const safeJsSrc = escapeHTML(src.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
    return `
      <button type="button" onclick="setNewsFilter('${safeJsSrc}')"
        class="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
          isActive
            ? 'bg-cyan-600 text-white shadow-sm'
            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
        }">
        ${escapeHTML(src)}
      </button>
    `;
  }).join('');

  const articles = (state.cachedArticles || []).filter(
    (a) => store.activeNewsFilter === 'All' || a.source === store.activeNewsFilter
  );
  document.getElementById('kpi-news-count').textContent = `${(state.cachedArticles || []).length} articles`;
  document.getElementById('kpi-news-sources').textContent = `${state.feeds.length} sites watched`;

  if (!articles.length) {
    listEl.innerHTML = `
      <div class="p-8 text-center text-sm text-slate-400">
        No headlines yet. Click the refresh icon or add your favorite RSS sites via <strong>Sites</strong>.
      </div>
    `;
    return;
  }

  listEl.innerHTML = articles.map((art) => {
    const hasImage = Boolean((art.image || '').trim());
    const rawSummary = (art.summary || '').trim();
    const showSummary = Boolean(rawSummary && rawSummary.toLowerCase() !== (art.title || '').trim().toLowerCase());

    const thumbHTML = hasImage ? `
      <div class="w-24 h-20 sm:w-36 sm:h-24 rounded-xl overflow-hidden bg-slate-200/70 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-700/60 shrink-0">
        <img src="${escapeHTML(art.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"
          onerror="this.parentElement.remove()"
          class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
      </div>
    ` : '';

    const summaryHTML = showSummary ? `
      <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2 mt-1">
        ${escapeHTML(rawSummary)}
      </p>
    ` : '';

    return `
      <a href="${escapeHTML(art.link)}" target="_blank" rel="noopener noreferrer"
        class="flex items-start gap-3.5 sm:gap-4 px-4 sm:px-5 py-3.5 sm:py-4 hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition group">
        ${thumbHTML}
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              ${escapeHTML(art.source)}
            </span>
            <span class="text-[11px] text-slate-400 tabular-nums shrink-0">${escapeHTML(timeAgo(art.pubDate))}</span>
          </div>
          <h3 class="text-sm sm:text-[15px] font-bold text-slate-800 dark:text-slate-100 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition leading-snug line-clamp-2">
            ${escapeHTML(art.title)}
          </h3>
          ${summaryHTML}
        </div>
      </a>
    `;
  }).join('');
}

export function setNewsFilter(source) {
  store.activeNewsFilter = source;
  renderNews();
}

export function renderFeedsManageList() {
  const container = document.getElementById('feeds-manage-list');
  if (!store.state.feeds.length) {
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">No news sites watched yet.</p>`;
    return;
  }
  container.innerHTML = store.state.feeds.map((f) => `
    <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
      <div class="min-w-0">
        <div class="text-xs font-bold truncate">${escapeHTML(f.name)}</div>
        <div class="text-[11px] text-slate-400 truncate">${escapeHTML(f.url)}</div>
      </div>
      <button type="button" onclick="deleteFeed('${f.id}')" title="Remove Site"
        class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 shrink-0 transition">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    </div>
  `).join('');
}

export function deleteFeed(id) {
  const removed = store.state.feeds.find((f) => f.id === id);
  store.state.feeds = store.state.feeds.filter((f) => f.id !== id);
  if (removed) {
    store.state.cachedArticles = (store.state.cachedArticles || []).filter((a) => a.source !== removed.name);
  }
  saveState();
  renderFeedsManageList();
  renderNews();
  showToast('Site removed.', 'info');
  scheduleSheetsPush();
}

export async function fetchAllNews(silent = false) {
  const { state } = store;
  const icon = document.getElementById('icon-refresh-news');
  if (icon) icon.classList.add('animate-spin');

  try {
    if ((state.settings.sheetsWebAppUrl || '').trim()) {
      await syncWithGoogleSheets('pull', !silent);
      return;
    }

    if (!state.feeds.length) {
      renderNews();
      return;
    }

    const fetched = [];
    await Promise.all(state.feeds.map(async (feed) => {
      try {
        const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.status === 'ok' && Array.isArray(data.items)) {
          data.items.slice(0, 6).forEach((item, idx) => {
            const rawDesc = String(item.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            const imgFromDesc = String(item.description || '').match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
            const image = item.thumbnail || (item.enclosure && item.enclosure.link) || (imgFromDesc ? imgFromDesc[1] : '');
            fetched.push({
              id: `${feed.id}-${idx}`,
              source: feed.name,
              title: (item.title || 'Untitled').replace(/<[^>]*>/g, '').trim(),
              summary: rawDesc.length > 220 ? `${rawDesc.slice(0, 217).trim()}...` : rawDesc,
              image,
              link: item.link || feed.url,
              pubDate: item.pubDate || new Date().toISOString()
            });
          });
        }
      } catch (err) {}
    }));

    if (fetched.length > 0) {
      fetched.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
      state.cachedArticles = fetched;
      saveState();
      renderNews();
      if (!silent) showToast(`Fetched ${fetched.length} fresh headlines!`, 'success');
    } else if (!silent) {
      showToast('Could not fetch RSS feeds here — connect Google Sheets for CORS-free news!', 'info');
    }
  } finally {
    setTimeout(() => {
      if (icon) icon.classList.remove('animate-spin');
    }, 450);
  }
}
