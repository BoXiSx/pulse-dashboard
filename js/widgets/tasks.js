// ==================== DAILY FOCUS TASKS WIDGET ====================

import { store, saveState } from '../state.js';
import { escapeHTML } from '../utils.js';

export function renderTasks() {
  const { state } = store;
  const listEl = document.getElementById('tasks-list');
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  document.getElementById('kpi-tasks-progress').textContent = `${done} / ${total}`;
  document.getElementById('kpi-tasks-bar').style.width = `${pct}%`;

  if (!total) {
    listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">All clear! Add a priority task above.</p>`;
    return;
  }

  listEl.innerHTML = state.tasks.map((t) => `
    <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/80">
      <label class="flex items-center gap-3 min-w-0 flex-1 cursor-pointer select-none">
        <input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}')"
          class="w-4 h-4 rounded accent-indigo-600 shrink-0 cursor-pointer" />
        <span class="text-sm truncate ${t.done ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}">
          ${escapeHTML(t.text)}
        </span>
      </label>
      <button type="button" onclick="deleteTask('${t.id}')" title="Remove task"
        class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition shrink-0">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    </div>
  `).join('');
}

export function toggleTask(id) {
  const task = store.state.tasks.find((t) => t.id === id);
  if (task) {
    task.done = !task.done;
    saveState();
    renderTasks();
  }
}

export function deleteTask(id) {
  store.state.tasks = store.state.tasks.filter((t) => t.id !== id);
  saveState();
  renderTasks();
}
