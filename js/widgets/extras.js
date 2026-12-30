// ==================== QUICK NOTES & QUICK LINKS WIDGET ====================

import { store, saveState } from '../state.js';
import { escapeHTML, showToast } from '../utils.js';

export function renderNotesAndLinks() {
  const { state } = store;
  document.getElementById('scratchpad-textarea').value = state.notes || '';

  const grid = document.getElementById('links-grid');
  if (!state.links.length) {
    grid.innerHTML = `<p class="col-span-full text-xs text-slate-400 text-center py-6">No quick links added yet.</p>`;
    return;
  }

  grid.innerHTML = state.links.map((l) => `
    <div class="relative group rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-500/50 transition p-3 flex flex-col items-center justify-center text-center gap-1.5">
      <button type="button" onclick="deleteLink('${l.id}')" title="Delete Link"
        class="absolute top-1.5 right-1.5 opacity-60 sm:opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-500 transition">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
      <a href="${escapeHTML(l.url)}" target="_blank" rel="noopener noreferrer" class="w-full flex flex-col items-center gap-1.5">
        <span class="text-2xl leading-none">${escapeHTML(l.icon || '🔗')}</span>
        <span class="text-xs font-semibold truncate w-full">${escapeHTML(l.title)}</span>
      </a>
    </div>
  `).join('');
}

export function deleteLink(id) {
  store.state.links = store.state.links.filter((l) => l.id !== id);
  saveState();
  renderNotesAndLinks();
  showToast('Quick link removed.', 'info');
}
