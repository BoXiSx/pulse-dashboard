// ==================== FRIENDS' BIRTHDAYS & NAME DAYS (MENINY) WIDGET ====================

import { store, saveState } from '../state.js';
import { escapeHTML, showToast, normalizeBirthDate, normalizeMonthDay } from '../utils.js';
import { openModal } from '../ui.js';
import { syncWithGoogleSheets } from '../sheets-api.js';

export const SK_NAME_DAYS = {
  alexandra: '01-02', sandra: '01-02', karina: '01-02', daniela: '01-03', andrea: '01-05',
  alexej: '01-09', alex: '01-09', dasa: '01-10', kristina: '01-16', kika: '01-16',
  mario: '01-19', sara: '01-19', zara: '01-19', dalibor: '01-20', sebastian: '01-20',
  milos: '01-23', timotej: '01-24', timea: '01-24', tamara: '01-26',
  tatiana: '02-01', tana: '02-01', erik: '02-02', erika: '02-02', veronika: '02-04',
  zdeno: '02-09', zdenko: '02-09', gabriela: '02-10', valentin: '02-14',
  roman: '02-23', romana: '02-23', matej: '02-24', matias: '02-24', viktor: '02-26', alexander: '02-27',
  radoslav: '03-06', radoslava: '03-06', tomas: '03-07', alan: '03-08',
  branislav: '03-10', brano: '03-10', bruno: '03-10', jozef: '03-19', gabriel: '03-24',
  marian: '03-25', miroslav: '03-29',
  ales: '04-13', dana: '04-16', rudolf: '04-17', juraj: '04-24', marek: '04-25', marko: '04-25',
  jaroslava: '04-26', jaroslav: '04-27', jarmila: '04-28', lea: '04-29', leo: '04-29',
  monika: '05-07', ingrida: '05-08', ingrid: '05-08', roland: '05-09', viktoria: '05-10',
  zofia: '05-15', sofia: '05-15', julia: '05-22', juliana: '05-22', ela: '05-24', vanesa: '05-24',
  dusan: '05-26', nela: '05-31', petronela: '05-31',
  karolina: '06-03', kevin: '06-03', lenka: '06-04', laura: '06-05', norbert: '06-06',
  robert: '06-07', roberta: '06-07', anton: '06-13', blanka: '06-16', bianka: '06-16',
  paulina: '06-22', paula: '06-22', pavla: '06-22', jan: '06-24', olivia: '06-25', tadeas: '06-25',
  adriana: '06-26', ladislav: '06-27', ladislava: '06-27', beata: '06-28',
  peter: '06-29', pavol: '06-29', petra: '06-29',
  patrik: '07-06', patricia: '07-06', nina: '07-12', kamil: '07-14', lara: '07-14',
  henrich: '07-15', kamila: '07-18', daniel: '07-21', magdalena: '07-22', olga: '07-23',
  vladimir: '07-24', jakub: '07-25', anna: '07-26', hana: '07-26', aneta: '07-26',
  bozena: '07-27', kristof: '07-28', marta: '07-29',
  dominik: '08-04', dominika: '08-04', zuzana: '08-11', darina: '08-12', darius: '08-12',
  lubomir: '08-13', marcela: '08-15', elena: '08-18', helena: '08-18', jana: '08-21',
  filip: '08-23', samuel: '08-26', samo: '08-26', silvia: '08-27', nikola: '08-29', nikoleta: '08-29',
  linda: '09-02', rebeka: '09-02', maria: '09-12', mia: '09-12', tobias: '09-13',
  ludmila: '09-16', matus: '09-21', zdenka: '09-23', edita: '09-26', vaclav: '09-28',
  michal: '09-29', michael: '09-29', michaela: '09-29',
  frantisek: '10-04', viera: '10-05', natalia: '10-06', eliska: '10-07',
  maximilian: '10-12', maxim: '10-12', max: '10-12', boris: '10-14', terezia: '10-15', tereza: '10-15',
  lukas: '10-18', sabina: '10-27', klara: '10-29', kiara: '10-29', simon: '10-30', simona: '10-30',
  denis: '11-01', denisa: '11-01', karol: '11-04', tibor: '11-10', martin: '11-11', maros: '11-11',
  stanislav: '11-13', klaudia: '11-17', alzbeta: '11-19', liliana: '11-19',
  katarina: '11-25', milan: '11-27', ondrej: '11-30', andrej: '11-30',
  barbora: '12-04', barbara: '12-04', mikulas: '12-06', nikolas: '12-06', marina: '12-08',
  lucia: '12-13', adam: '12-24', eva: '12-24', stefan: '12-26', ivana: '12-28', ivona: '12-28',
  milada: '12-29', david: '12-30', silvester: '12-31'
};

export function lookupSlovakNameDay(fullName) {
  const firstWord = String(fullName || '').trim().split(/\s+/)[0] || '';
  const clean = firstWord.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  return SK_NAME_DAYS[clean] || '';
}

export function getBirthdayMetrics(dateStr) {
  const norm = normalizeBirthDate(dateStr);
  const parts = norm.split('-').map(Number);
  if (parts.length !== 3 || !parts[0]) return null;

  const [birthYear, birthMonth, birthDay] = parts;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let nextBday = new Date(now.getFullYear(), birthMonth - 1, birthDay);
  if (nextBday < todayMidnight) {
    nextBday = new Date(now.getFullYear() + 1, birthMonth - 1, birthDay);
  }

  const daysUntil = Math.round((nextBday - todayMidnight) / (1000 * 60 * 60 * 24));
  const turningAge = nextBday.getFullYear() - birthYear;
  const formattedDate = nextBday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return { daysUntil, turningAge, formattedDate };
}

export function getNameDayMetrics(mmdd) {
  const norm = normalizeMonthDay(mmdd);
  if (!norm) return null;
  const [month, day] = norm.split('-').map(Number);
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  let nextEvent = new Date(now.getFullYear(), month - 1, day);
  if (nextEvent < todayMidnight) {
    nextEvent = new Date(now.getFullYear() + 1, month - 1, day);
  }

  const daysUntil = Math.round((nextEvent - todayMidnight) / (1000 * 60 * 60 * 24));
  const formattedDate = nextEvent.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return { daysUntil, formattedDate };
}

export function setCelebrationFilter(filter) {
  store.activeCelebrationFilter = filter;
  renderBirthdays();
}

export function renderBirthdays() {
  const listEl = document.getElementById('birthdays-list');
  const filterBar = document.getElementById('celebration-filter-bar');

  const allEvents = [];
  (store.state.birthdays || []).forEach((person) => {
    const bMetrics = person.date ? getBirthdayMetrics(person.date) : null;
    if (bMetrics) {
      allEvents.push({
        eventType: 'birthday',
        personId: person.id,
        name: person.name,
        tag: person.tag,
        note: person.note,
        daysUntil: bMetrics.daysUntil,
        formattedDate: bMetrics.formattedDate,
        subLabel: `${bMetrics.formattedDate} • Turns ${bMetrics.turningAge}`
      });
    }
    const ndMetrics = person.nameDay ? getNameDayMetrics(person.nameDay) : null;
    if (ndMetrics) {
      allEvents.push({
        eventType: 'nameday',
        personId: person.id,
        name: person.name,
        tag: person.tag,
        note: person.note,
        daysUntil: ndMetrics.daysUntil,
        formattedDate: ndMetrics.formattedDate,
        subLabel: `${ndMetrics.formattedDate} • Meniny`
      });
    }
  });

  allEvents.sort((a, b) => a.daysUntil - b.daysUntil);

  if (filterBar) {
    const bCount = allEvents.filter((e) => e.eventType === 'birthday').length;
    const nCount = allEvents.filter((e) => e.eventType === 'nameday').length;
    const tabs = [
      { id: 'all', label: `All (${allEvents.length})` },
      { id: 'birthday', label: `🎂 Birthdays (${bCount})` },
      { id: 'nameday', label: `💐 Name Days (${nCount})` }
    ];
    filterBar.innerHTML = tabs.map((t) => {
      const active = store.activeCelebrationFilter === t.id;
      return `
        <button type="button" onclick="setCelebrationFilter('${t.id}')"
          class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${
            active
              ? 'bg-pink-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }">
          ${t.label}
        </button>
      `;
    }).join('');
  }

  if (allEvents.length > 0) {
    const next = allEvents[0];
    const icon = next.eventType === 'nameday' ? '💐' : '🎂';
    const kind = next.eventType === 'nameday' ? 'Meniny' : 'Birthday';
    document.getElementById('kpi-next-bday-name').textContent = next.name;
    const label = next.daysUntil === 0
      ? `${icon} ${kind} TODAY!`
      : next.daysUntil === 1
        ? `${icon} ${kind} tomorrow (${next.formattedDate})`
        : `${icon} ${kind} in ${next.daysUntil}d (${next.formattedDate})`;
    document.getElementById('kpi-next-bday-countdown').textContent = label;
  } else {
    document.getElementById('kpi-next-bday-name').textContent = '--';
    document.getElementById('kpi-next-bday-countdown').textContent = 'Add friends to track';
  }

  const visibleEvents = allEvents.filter(
    (ev) => store.activeCelebrationFilter === 'all' || ev.eventType === store.activeCelebrationFilter
  );

  if (!visibleEvents.length) {
    listEl.innerHTML = `<div class="py-6 text-center text-sm text-slate-400">No upcoming events here yet. Tap <strong>Add</strong> or edit your <strong>Pulse DB</strong> Google Sheet!</div>`;
    return;
  }

  listEl.innerHTML = visibleEvents.map((ev) => {
    const isToday = ev.daysUntil === 0;
    const isSoon = ev.daysUntil <= 7;
    const isNameDay = ev.eventType === 'nameday';

    const badgeStyle = isToday
      ? 'bg-gradient-to-r from-pink-500 to-amber-500 text-white shadow-sm'
      : isSoon
        ? (isNameDay ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400' : 'bg-pink-500/15 text-pink-600 dark:text-pink-400')
        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

    const typePill = isNameDay
      ? '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-violet-500/15 text-violet-600 dark:text-violet-400">💐 Meniny</span>'
      : '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-pink-500/15 text-pink-600 dark:text-pink-400">🎂 B-Day</span>';

    const countdownText = isToday
      ? (isNameDay ? '💐 TODAY!' : '🎂 TODAY!')
      : ev.daysUntil === 1 ? 'Tomorrow' : `${ev.daysUntil}d left`;

    return `
      <div class="p-3.5 rounded-2xl border transition flex items-start justify-between gap-3 ${
        isToday
          ? 'bg-pink-500/5 border-pink-500/40'
          : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800/80 hover:border-pink-500/30'
      }">
        <div class="min-w-0 space-y-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-sm truncate">${escapeHTML(ev.name)}</span>
            ${typePill}
            <span class="text-[11px] font-medium text-slate-400">${escapeHTML(ev.subLabel)}</span>
          </div>
          ${ev.note ? `<p class="text-xs text-slate-500 dark:text-slate-400 truncate">🎁 ${escapeHTML(ev.note)}</p>` : ''}
          ${ev.tag ? `<span class="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400">${escapeHTML(ev.tag)}</span>` : ''}
        </div>
        <div class="flex flex-col items-end gap-1.5 shrink-0">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${badgeStyle}">
            ${countdownText}
          </span>
          <div class="flex items-center gap-1">
            <button type="button" onclick="openBirthdayModal('${ev.personId}')" title="Edit Friend"
              class="p-1 rounded-lg text-slate-400 hover:text-indigo-500 transition">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
            </button>
            <button type="button" onclick="deleteBirthday('${ev.personId}')" title="Delete Friend"
              class="p-1 rounded-lg text-slate-400 hover:text-rose-500 transition">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

export function openBirthdayModal(editId = null) {
  const titleEl = document.getElementById('modal-bday-title');
  const hintEl = document.getElementById('bday-nameday-hint');
  document.getElementById('bday-edit-id').value = editId || '';
  if (hintEl) {
    hintEl.classList.add('hidden');
    hintEl.textContent = '';
  }
  if (editId) {
    const b = store.state.birthdays.find((item) => item.id === editId);
    if (!b) return;
    titleEl.textContent = 'Edit Friend';
    document.getElementById('bday-name').value = b.name || '';
    document.getElementById('bday-date').value = normalizeBirthDate(b.date);
    document.getElementById('bday-nameday').value = b.nameDay || '';
    document.getElementById('bday-tag').value = b.tag || '';
    document.getElementById('bday-note').value = b.note || '';
    store.nameDayManuallyEdited = Boolean(b.nameDay);
  } else {
    titleEl.textContent = 'Add Friend';
    document.getElementById('form-birthday').reset();
    store.nameDayManuallyEdited = false;
  }
  openModal('modal-birthday');
}

export function deleteBirthday(id) {
  store.state.birthdays = store.state.birthdays.filter((b) => b.id !== id);
  saveState();
  renderBirthdays();
  showToast('Friend removed.', 'info');
  if ((store.state.settings.sheetsWebAppUrl || '').trim()) {
    syncWithGoogleSheets('push', false);
  }
}
