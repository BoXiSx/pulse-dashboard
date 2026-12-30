// ==================== THEME, HEADER & MODAL UI HELPERS ====================

import { store } from './state.js';

export function applyTheme() {
  const isDark = store.state.settings.theme !== 'light';
  document.documentElement.classList.toggle('dark', isDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0b1120' : '#f8fafc');
}

export function applyWidgetVisibility() {
  const w = store.state.settings.widgets || {};
  const toggleEl = (id, visible) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden', visible === false);
  };
  toggleEl('widget-stocks', w.stocks);
  toggleEl('widget-news', w.news);
  toggleEl('widget-birthdays', w.birthdays);
  toggleEl('widget-tasks', w.tasks);
  toggleEl('widget-extras', w.extras);
}

export function updateClockAndGreeting() {
  const now = new Date();
  const clockEl = document.getElementById('live-clock');
  const greetEl = document.getElementById('header-greeting');
  if (clockEl) {
    clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (greetEl) {
    const hr = now.getHours();
    const salutation = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const name = (store.state.settings.username || '').trim();
    const dateStr = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    greetEl.textContent = name ? `${salutation}, ${name} • ${dateStr}` : `${salutation} • ${dateStr}`;
  }
}

export function openModal(modalId) {
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop) return;
  document.querySelectorAll('.modal-card').forEach((el) => el.classList.add('hidden'));
  const target = document.getElementById(modalId);
  if (!target) return;
  backdrop.classList.remove('hidden');
  backdrop.classList.add('flex');
  target.classList.remove('hidden');
}

export function closeAllModals() {
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) {
    backdrop.classList.add('hidden');
    backdrop.classList.remove('flex');
  }
  document.querySelectorAll('.modal-card').forEach((el) => el.classList.add('hidden'));
}
