// ==================== CORE STATE & PERSISTENCE ====================

import { STORAGE_KEY, DEFAULT_SHEETS_URL, DEFAULT_SHEETS_PIN } from './config.js';

export function getDefaultState() {
  const now = new Date();
  const soonDate = new Date(now.getFullYear() - 28, now.getMonth(), now.getDate() + 4);
  const pad = (n) => String(n).padStart(2, '0');
  const sampleSoonISO = `${soonDate.getFullYear()}-${pad(soonDate.getMonth() + 1)}-${pad(soonDate.getDate())}`;

  return {
    settings: {
      theme: 'dark',
      username: 'Friend',
      currency: '€',
      finnhubKey: '',
      sheetsWebAppUrl: DEFAULT_SHEETS_URL,
      sheetsPin: DEFAULT_SHEETS_PIN,
      lastCloudSync: '',
      widgets: {
        stocks: true,
        news: true,
        birthdays: true,
        tasks: true,
        extras: true
      }
    },
    stocks: [
      {
        id: 'stk-vwce',
        symbol: 'ETR:VWCE',
        name: 'Vanguard FTSE All-World',
        shares: 15,
        avgPrice: 120.00,
        currentPrice: 120.00,
        prevClose: 120.00,
        history: [120, 120]
      },
      {
        id: 'stk-nvda',
        symbol: 'NASDAQ:NVDA',
        name: 'NVIDIA Corp.',
        shares: 10,
        avgPrice: 115.00,
        currentPrice: 115.00,
        prevClose: 115.00,
        history: [115, 115]
      }
    ],
    savings: [],
    feeds: [
      { id: 'fd-1', name: 'Hacker News', url: 'https://hnrss.org/frontpage' },
      { id: 'fd-2', name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
      { id: 'fd-3', name: 'BBC Tech', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' }
    ],
    cachedArticles: [
      {
        id: 'art-1',
        source: 'Hacker News',
        title: 'Click the Refresh icon above or connect Google Sheets to fetch live RSS headlines',
        link: 'https://news.ycombinator.com',
        pubDate: new Date().toISOString()
      }
    ],
    birthdays: [
      {
        id: 'bd-1',
        name: 'Alex M.',
        date: sampleSoonISO,
        nameDay: '01-09',
        tag: 'Close Friend',
        note: 'Specialty coffee beans'
      },
      {
        id: 'bd-2',
        name: 'Martin K.',
        date: '1996-09-18',
        nameDay: '11-11',
        tag: 'Friend',
        note: 'Board game or vinyl'
      }
    ],
    tasks: [
      { id: 'tsk-1', text: 'Check morning market open & news', done: false },
      { id: 'tsk-2', text: 'Connect Pulse DB Google Sheet in Drive Sync', done: false },
      { id: 'tsk-3', text: 'Add friends birthdays & meniny', done: false }
    ],
    notes: 'Welcome to Pulse!\n\nUse this scratchpad for daily thoughts, reminders, or quick lists. Everything auto-saves locally and syncs to your Google Sheet.',
    links: [
      { id: 'lnk-1', icon: '📈', title: 'Trading 212', url: 'https://www.trading212.com' },
      { id: 'lnk-2', icon: '📊', title: 'Google Sheets', url: 'https://sheets.google.com' },
      { id: 'lnk-3', icon: '📧', title: 'Gmail', url: 'https://mail.google.com' },
      { id: 'lnk-4', icon: '📅', title: 'Calendar', url: 'https://calendar.google.com' }
    ]
  };
}

export function applyUrlSheetOverrides(st) {
  try {
    const params = new URLSearchParams(window.location.search);
    const sheetFromUrl = (params.get('sheet') || '').trim();
    const pinFromUrl = (params.get('pin') || '').trim();
    if (sheetFromUrl && sheetFromUrl.includes('script.google.com/macros/s/')) {
      st.settings.sheetsWebAppUrl = sheetFromUrl;
      if (pinFromUrl) st.settings.sheetsPin = pinFromUrl;
    } else if (!st.settings.sheetsWebAppUrl && DEFAULT_SHEETS_URL) {
      st.settings.sheetsWebAppUrl = DEFAULT_SHEETS_URL;
      if (!st.settings.sheetsPin && DEFAULT_SHEETS_PIN) {
        st.settings.sheetsPin = DEFAULT_SHEETS_PIN;
      }
    }
  } catch (err) {
    // Ignore malformed query string
  }
  return st;
}

export function mergeWithDefaults(parsed) {
  const defaults = getDefaultState();
  return {
    ...defaults,
    ...parsed,
    settings: {
      ...defaults.settings,
      ...(parsed.settings || {}),
      widgets: {
        ...defaults.settings.widgets,
        ...((parsed.settings && parsed.settings.widgets) || {})
      }
    }
  };
}

export function loadState() {
  const defaults = getDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return applyUrlSheetOverrides(defaults);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return applyUrlSheetOverrides(defaults);
    return applyUrlSheetOverrides(mergeWithDefaults(parsed));
  } catch (err) {
    console.warn('Could not read localStorage, using defaults:', err);
    return applyUrlSheetOverrides(defaults);
  }
}

// Shared reactive store object so all ES modules read/mutate the same live state
export const store = {
  state: loadState(),
  activeNewsFilter: 'All',
  activeCelebrationFilter: 'all', // 'all' | 'birthday' | 'nameday'
  nameDayManuallyEdited: false,
  liveQuoteSource: 'none', // 'none' | 'sheets' | 'yahoo' | 'finnhub'
  expandedSavingsIds: new Set()
};

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store.state));
  } catch (err) {
    console.warn('Could not save state to localStorage:', err);
  }
}
