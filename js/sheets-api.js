// ==================== GOOGLE SHEETS LIVE DATABASE BACKEND (v4 CONTRACT) ====================

import { store, saveState } from './state.js';
import { escapeHTML, showToast, getTargetCurrencyISO, copyTextToClipboard } from './utils.js';

let onRenderAllCallback = () => {};
let onRenderStocksCallback = () => {};

export function setSheetsSyncCallbacks({ onRenderAll, onRenderStocks }) {
  if (typeof onRenderAll === 'function') onRenderAllCallback = onRenderAll;
  if (typeof onRenderStocks === 'function') onRenderStocksCallback = onRenderStocks;
}

export const APPS_SCRIPT_TEMPLATE = [
  '/**',
  ' * Pulse Personal Dashboard — Google Sheets Backend (Code.gs v4)',
  ' * Lives in your Google Drive. Provides:',
  ' * 1) Real Database tabs: Stocks, Savings, Birthdays (with Meniny), Feeds, Tasks, AppData',
  ' * 2) Locale-proof Live US & EU ETF prices (Yahoo Finance + ECB FX on Google servers)',
  ' * 3) Optional Trading 212 API auto-sync (add T212_API_KEY & T212_API_SECRET in Script Properties)',
  ' * 4) CORS-free Live RSS News & JSONP support for Preview/local HTML',
  ' */',
  'const SCRIPT_PIN = ""; // Optional: set a secret PIN to match your dashboard',
  '',
  'function makeOutput_(obj, callback) {',
  '  const json = JSON.stringify(obj);',
  '  if (callback && /^[a-zA-Z0-9_.$]+$/.test(callback)) {',
  '    return ContentService.createTextOutput(callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);',
  '  }',
  '  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);',
  '}',
  '',
  'function setupSheets_() {',
  '  const ss = SpreadsheetApp.getActiveSpreadsheet();',
  '  function ensure(name, headers) {',
  '    let sheet = ss.getSheetByName(name);',
  '    if (!sheet) {',
  '      sheet = ss.insertSheet(name);',
  '      sheet.appendRow(headers);',
  '      sheet.setFrozenRows(1);',
  '    }',
  '    return sheet;',
  '  }',
  '  return {',
  '    stocks: ensure("Stocks", ["Ticker", "Name", "Shares", "AvgPrice", "LivePrice", "PrevClose"]),',
  '    savings: ensure("Savings", ["Name", "Principal", "StartDate_YYYY_MM_DD", "AnnualRatePct", "Compounding", "TaxPct"]),',
  '    birthdays: ensure("Birthdays", ["Name", "BirthDate_YYYY_MM_DD", "NameDay_MM_DD", "Tag", "GiftNote"]),',
  '    feeds: ensure("Feeds", ["SiteName", "RSS_URL"]),',
  '    tasks: ensure("Tasks", ["Task", "Done"]),',
  '    meta: ensure("AppData", ["Key", "ValueJSON"])',
  '  };',
  '}',
  '',
  'function formatNameDayCell_(val) {',
  '  if (!val) return "";',
  '  if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "MM-dd");',
  '  const s = String(val).trim();',
  '  const dot = s.match(/^(\\d{1,2})\\s*\\.\\s*(\\d{1,2})\\s*\\.?(?:\\s*\\d{4})?$/);',
  '  if (dot) return ("0" + dot[2]).slice(-2) + "-" + ("0" + dot[1]).slice(-2);',
  '  const iso = s.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);',
  '  if (iso) return ("0" + iso[2]).slice(-2) + "-" + ("0" + iso[3]).slice(-2);',
  '  const md = s.match(/^(\\d{1,2})[-/](\\d{1,2})$/);',
  '  if (md) return ("0" + md[1]).slice(-2) + "-" + ("0" + md[2]).slice(-2);',
  '  return "";',
  '}',
  '',
  'function formatBirthDateCell_(val) {',
  '  if (!val) return "";',
  '  if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");',
  '  const s = String(val).trim();',
  '  const sk = s.match(/^(\\d{1,2})\\s*\\.\\s*(\\d{1,2})\\s*\\.\\s*(\\d{4})$/);',
  '  if (sk) return sk[3] + "-" + ("0" + sk[2]).slice(-2) + "-" + ("0" + sk[1]).slice(-2);',
  '  return s;',
  '}',
  '',
  'function checkPin_(e) {',
  '  if (!SCRIPT_PIN) return true;',
  '  return (e && e.parameter && e.parameter.pin) === SCRIPT_PIN;',
  '}',
  '',
  'function toYahooSymbol_(rawSym) {',
  '  const sym = String(rawSym || "").trim().toUpperCase();',
  '  if (!sym) return "";',
  '  if (sym.indexOf(":") !== -1) {',
  '    const parts = sym.split(":");',
  '    const ex = parts[0];',
  '    const tk = parts[1];',
  '    const suffixMap = { ETR: ".DE", FRA: ".F", AMS: ".AS", LON: ".L", EPA: ".PA", BIT: ".MI", SWX: ".SW", VIE: ".VI", NASDAQ: "", NYSE: "" };',
  '    return tk + (suffixMap[ex] !== undefined ? suffixMap[ex] : "");',
  '  }',
  '  const euBare = { VWCE: "VWCE.DE", VUAA: "VUAA.DE", SXR8: "SXR8.DE", EUNL: "EUNL.DE", IWDA: "IWDA.AS", VWRL: "VWRL.AS" };',
  '  return euBare[sym] || sym;',
  '}',
  '',
  'function fetchYahooChartServer_(yahooSym) {',
  '  const urls = [',
  '    "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(yahooSym) + "?range=5d&interval=1d",',
  '    "https://query2.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(yahooSym) + "?range=5d&interval=1d"',
  '  ];',
  '  for (let i = 0; i < urls.length; i++) {',
  '    try {',
  '      const res = UrlFetchApp.fetch(urls[i], {',
  '        muteHttpExceptions: true,',
  '        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }',
  '      });',
  '      if (res.getResponseCode() !== 200) continue;',
  '      const data = JSON.parse(res.getContentText());',
  '      const result = data && data.chart && data.chart.result && data.chart.result[0];',
  '      if (result && result.meta && typeof result.meta.regularMarketPrice === "number") return result;',
  '    } catch (err) {}',
  '  }',
  '  return null;',
  '}',
  '',
  'function getFxRateServer_(fromCur, targetCur, fxCache) {',
  '  let cur = String(fromCur || targetCur).toUpperCase();',
  '  let divisor = 1;',
  '  if (fromCur === "GBp" || cur === "GBX") { cur = "GBP"; divisor = 100; }',
  '  if (cur === targetCur) return 1 / divisor;',
  '  if (fxCache[cur]) return fxCache[cur] / divisor;',
  '  try {',
  '    const res = UrlFetchApp.fetch("https://api.frankfurter.dev/v1/latest?from=" + encodeURIComponent(cur) + "&to=" + encodeURIComponent(targetCur), { muteHttpExceptions: true });',
  '    if (res.getResponseCode() === 200) {',
  '      const j = JSON.parse(res.getContentText());',
  '      if (j && j.rates && typeof j.rates[targetCur] === "number" && j.rates[targetCur] > 0) {',
  '        fxCache[cur] = j.rates[targetCur];',
  '        return fxCache[cur] / divisor;',
  '      }',
  '    }',
  '  } catch (err) {}',
  '  const fxChart = fetchYahooChartServer_(cur + targetCur + "=X");',
  '  if (fxChart && fxChart.meta && fxChart.meta.regularMarketPrice > 0) {',
  '    fxCache[cur] = fxChart.meta.regularMarketPrice;',
  '    return fxCache[cur] / divisor;',
  '  }',
  '  return 1 / divisor;',
  '}',
  '',
  'function refreshLivePricesServer_(stocksSheet, targetCur) {',
  '  const cur = String(targetCur || "EUR").toUpperCase();',
  '  const fxCache = {};',
  '  fxCache[cur] = 1;',
  '  const allRows = stocksSheet.getDataRange().getValues();',
  '  const stocks = [];',
  '  for (let i = 1; i < allRows.length; i++) {',
  '    const r = allRows[i];',
  '    if (!r[0]) continue;',
  '    const sym = String(r[0]).trim().toUpperCase();',
  '    const name = String(r[1] || sym);',
  '    const shares = Number(r[2]) || 0;',
  '    const avg = Number(r[3]) || 0;',
  '    let live = Number(r[4]) > 0 ? Number(r[4]) : avg;',
  '    let prev = Number(r[5]) > 0 ? Number(r[5]) : live;',
  '    let history = [prev, live];',
  '    const ySym = toYahooSymbol_(sym);',
  '    const chart = ySym ? fetchYahooChartServer_(ySym) : null;',
  '    if (chart) {',
  '      const fx = getFxRateServer_(chart.meta.currency, cur, fxCache);',
  '      const pLive = Number((chart.meta.regularMarketPrice * fx).toFixed(2));',
  '      const rawPrev = chart.meta.chartPreviousClose || chart.meta.previousClose || chart.meta.regularMarketPrice;',
  '      const pPrev = Number((rawPrev * fx).toFixed(2));',
  '      const closes = (chart.indicators && chart.indicators.quote && chart.indicators.quote[0] && chart.indicators.quote[0].close) || [];',
  '      const histPts = closes.filter(v => typeof v === "number" && !isNaN(v)).map(v => Number((v * fx).toFixed(2)));',
  '      if (pLive > 0) {',
  '        live = pLive;',
  '        prev = pPrev > 0 ? pPrev : pLive;',
  '        history = histPts.length >= 2 ? histPts.slice(-6).concat([live]) : [prev, live];',
  '        stocksSheet.getRange(i + 1, 5, 1, 2).setValues([[live, prev]]);',
  '      }',
  '    }',
  '    stocks.push({ id: "gs-stk-" + (i - 1), symbol: sym, name, shares, avgPrice: avg, currentPrice: live, prevClose: prev, history });',
  '  }',
  '  return stocks;',
  '}',
  '',
  'function syncTrading212IfConfigured_(stocksSheet) {',
  '  const props = PropertiesService.getScriptProperties();',
  '  const apiKey = props.getProperty("T212_API_KEY");',
  '  if (!apiKey) return false;',
  '  const apiSecret = props.getProperty("T212_API_SECRET") || "";',
  '  try {',
  '    const authHeader = apiSecret ? ("Basic " + Utilities.base64Encode(apiKey + ":" + apiSecret)) : apiKey;',
  '    const res = UrlFetchApp.fetch("https://live.trading212.com/api/v0/equity/portfolio", {',
  '      headers: { Authorization: authHeader },',
  '      muteHttpExceptions: true',
  '    });',
  '    if (res.getResponseCode() !== 200) return false;',
  '    const positions = JSON.parse(res.getContentText());',
  '    if (!Array.isArray(positions) || !positions.length) return false;',
  '    stocksSheet.clearContents();',
  '    stocksSheet.appendRow(["Ticker", "Name", "Shares", "AvgPrice", "LivePrice", "PrevClose"]);',
  '    positions.forEach(p => {',
  '      const cleanSym = String(p.ticker || "").replace(/_(US|UK|DE|NL|FR|EQ).*$/i, "");',
  '      stocksSheet.appendRow([cleanSym, cleanSym, Number(p.quantity) || 0, Number(p.averagePrice) || 0, Number(p.currentPrice) || 0, Number(p.currentPrice) || 0]);',
  '    });',
  '    return true;',
  '  } catch (err) {',
  '    return false;',
  '  }',
  '}',
  '',
  'function decodeResponseText_(res) {',
  '  const headers = res.getAllHeaders ? res.getAllHeaders() : res.getHeaders();',
  '  let ct = "";',
  '  Object.keys(headers || {}).forEach(k => {',
  '    if (String(k).toLowerCase() === "content-type") ct = String(headers[k] || "");',
  '  });',
  '  let charset = "";',
  '  const ctMatch = ct.match(/charset\\s*=\\s*["\']?([^"\';\\s]+)/i);',
  '  if (ctMatch) charset = ctMatch[1].trim();',
  '  if (!charset) {',
  '    const headAscii = res.getContentText("ISO-8859-1").slice(0, 300);',
  '    const xmlMatch = headAscii.match(/encoding\\s*=\\s*["\']([^"\']+)["\']/i);',
  '    if (xmlMatch) charset = xmlMatch[1].trim();',
  '  }',
  '  charset = charset || "UTF-8";',
  '  let text = "";',
  '  try {',
  '    text = res.getContentText(charset);',
  '  } catch (e) {',
  '    text = res.getContentText("UTF-8");',
  '  }',
  '  return text.replace(/(<\\?xml[^>]*encoding\\s*=\\s*["\'])[^"\']+(["\'])/i, "$1UTF-8$2");',
  '}',
  '',
  'function writeSheetRows_(sheet, rows) {',
  '  sheet.clearContents();',
  '  if (rows && rows.length && rows[0].length) {',
  '    sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);',
  '  }',
  '}',
  '',
  'function cleanSnippet_(raw) {',
  '  if (!raw) return "";',
  '  const s = String(raw)',
  '    .replace(/<[^>]*>/g, " ")',
  '    .replace(/&nbsp;/gi, " ")',
  '    .replace(/&amp;/gi, "&")',
  '    .replace(/&quot;/gi, "\\"")',
  '    .replace(/&#39;|&apos;/gi, "\'")',
  '    .replace(/&lt;/gi, "<")',
  '    .replace(/&gt;/gi, ">")',
  '    .replace(/&#(\\d+);/g, (_, n) => String.fromCharCode(Number(n)))',
  '    .replace(/\\s+/g, " ")',
  '    .trim();',
  '  return s.length > 220 ? (s.slice(0, 217).trim() + "...") : s;',
  '}',
  '',
  'function normalizeImageUrl_(rawUrl, baseUrl) {',
  '  let u = String(rawUrl || "").trim().replace(/&amp;/gi, "&");',
  '  if (!u) return "";',
  '  if (u.indexOf("//") === 0) u = "https:" + u;',
  '  else if (u.indexOf("/") === 0 && baseUrl) {',
  '    const originMatch = String(baseUrl).match(/^(https?:\\/\\/[^\\/]+)/i);',
  '    if (originMatch) u = originMatch[1] + u;',
  '  }',
  '  return /^https?:\\/\\//i.test(u) ? u : "";',
  '}',
  '',
  'function extractRssImage_(el, rawHtml, baseUrl) {',
  '  try {',
  '    const children = el.getChildren();',
  '    for (let i = 0; i < children.length; i++) {',
  '      const ch = children[i];',
  '      const name = String(ch.getName() || "").toLowerCase();',
  '      if (name === "thumbnail" || name === "content") {',
  '        const urlAttr = ch.getAttribute("url");',
  '        const typeAttr = ch.getAttribute("type");',
  '        const mediumAttr = ch.getAttribute("medium");',
  '        if (urlAttr) {',
  '          const urlVal = urlAttr.getValue();',
  '          const tVal = typeAttr ? String(typeAttr.getValue()).toLowerCase() : "";',
  '          const mVal = mediumAttr ? String(mediumAttr.getValue()).toLowerCase() : "";',
  '          if (name === "thumbnail" || mVal === "image" || tVal.indexOf("image/") === 0 || /\\.(jpe?g|png|webp|gif)(\\?|$)/i.test(urlVal)) {',
  '            const norm = normalizeImageUrl_(urlVal, baseUrl);',
  '            if (norm) return norm;',
  '          }',
  '        }',
  '      }',
  '      if (name === "enclosure") {',
  '        const urlAttr = ch.getAttribute("url");',
  '        const typeAttr = ch.getAttribute("type");',
  '        if (urlAttr) {',
  '          const urlVal = urlAttr.getValue();',
  '          const tVal = typeAttr ? String(typeAttr.getValue()).toLowerCase() : "";',
  '          if (!tVal || tVal.indexOf("image/") === 0 || /\\.(jpe?g|png|webp|gif)(\\?|$)/i.test(urlVal)) {',
  '            const norm = normalizeImageUrl_(urlVal, baseUrl);',
  '            if (norm) return norm;',
  '          }',
  '        }',
  '      }',
  '      if (name === "link") {',
  '        const relAttr = ch.getAttribute("rel");',
  '        const hrefAttr = ch.getAttribute("href");',
  '        const typeAttr = ch.getAttribute("type");',
  '        if (relAttr && relAttr.getValue() === "enclosure" && hrefAttr) {',
  '          const tVal = typeAttr ? String(typeAttr.getValue()).toLowerCase() : "";',
  '          if (!tVal || tVal.indexOf("image/") === 0) {',
  '            const norm = normalizeImageUrl_(hrefAttr.getValue(), baseUrl);',
  '            if (norm) return norm;',
  '          }',
  '        }',
  '      }',
  '    }',
  '  } catch (e) {}',
  '  if (rawHtml) {',
  '    const imgMatch = String(rawHtml).match(/<img[^>]+src\\s*=\\s*["\']([^"\']+)["\']/i);',
  '    if (imgMatch) {',
  '      const norm = normalizeImageUrl_(imgMatch[1], baseUrl);',
  '      if (norm) return norm;',
  '    }',
  '  }',
  '  return "";',
  '}',
  '',
  'function extractOgImageFromHtml_(html, pageUrl) {',
  '  if (!html) return "";',
  '  const head = String(html).slice(0, 35000);',
  '  const patterns = [',
  '    /<meta[^>]+(?:property|name)\\s*=\\s*["\'](?:og:image|og:image:secure_url|twitter:image)["\'][^>]+content\\s*=\\s*["\']([^"\']+)["\']/i,',
  '    /<meta[^>]+content\\s*=\\s*["\']([^"\']+)["\'][^>]+(?:property|name)\\s*=\\s*["\'](?:og:image|og:image:secure_url|twitter:image)["\']/i',
  '  ];',
  '  for (let i = 0; i < patterns.length; i++) {',
  '    const m = head.match(patterns[i]);',
  '    if (m && m[1]) {',
  '      const norm = normalizeImageUrl_(m[1], pageUrl);',
  '      if (norm) return norm;',
  '    }',
  '  }',
  '  return "";',
  '}',
  '',
  'function resolveMissingImages_(articles) {',
  '  if (!articles || !articles.length) return;',
  '  let cache = null;',
  '  try { cache = CacheService.getScriptCache(); } catch (e) {}',
  '  const toFetch = [];',
  '  articles.forEach(art => {',
  '    if (art.image || !art.link || !/^https?:\\/\\//i.test(art.link)) return;',
  '    const cacheKey = "ogimg_" + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, art.link));',
  '    if (cache) {',
  '      const cached = cache.get(cacheKey);',
  '      if (cached !== null) {',
  '        if (cached !== "NONE") art.image = cached;',
  '        return;',
  '      }',
  '    }',
  '    if (toFetch.length < 12) toFetch.push({ art, cacheKey });',
  '  });',
  '  if (!toFetch.length) return;',
  '  try {',
  '    const reqs = toFetch.map(x => ({',
  '      url: x.art.link,',
  '      muteHttpExceptions: true,',
  '      followRedirects: true,',
  '      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }',
  '    }));',
  '    const responses = UrlFetchApp.fetchAll(reqs);',
  '    const cacheBatch = {};',
  '    responses.forEach((res, idx) => {',
  '      const target = toFetch[idx];',
  '      let found = "";',
  '      try {',
  '        if (res && res.getResponseCode() === 200) {',
  '          found = extractOgImageFromHtml_(res.getContentText("ISO-8859-1"), target.art.link);',
  '        }',
  '      } catch (e) {}',
  '      if (found) target.art.image = found;',
  '      cacheBatch[target.cacheKey] = found || "NONE";',
  '    });',
  '    if (cache && Object.keys(cacheBatch).length) cache.putAll(cacheBatch, 21600);',
  '  } catch (e) {}',
  '}',
  '',
  'function fetchRssItems_(feeds) {',
  '  const articles = [];',
  '  feeds.forEach(f => {',
  '    try {',
  '      const res = UrlFetchApp.fetch(f.url, { muteHttpExceptions: true });',
  '      const xml = decodeResponseText_(res);',
  '      const doc = XmlService.parse(xml);',
  '      const root = doc.getRootElement();',
  '      const channel = root.getChild("channel");',
  '      if (channel) {',
  '        channel.getChildren("item").slice(0, 6).forEach((item, idx) => {',
  '          const title = cleanSnippet_(item.getChildText("title") || "Untitled");',
  '          const link = (item.getChildText("link") || f.url).trim();',
  '          const pub = item.getChildText("pubDate") || new Date().toISOString();',
  '          const rawDesc = item.getChildText("description") || "";',
  '          const summary = cleanSnippet_(rawDesc);',
  '          const image = extractRssImage_(item, rawDesc, link);',
  '          articles.push({ id: f.name + "-" + idx, source: f.name, title, summary, image, link, pubDate: new Date(pub).toISOString() });',
  '        });',
  '      } else {',
  '        const ns = root.getNamespace();',
  '        root.getChildren("entry", ns).slice(0, 6).forEach((entry, idx) => {',
  '          const title = cleanSnippet_(entry.getChildText("title", ns) || "Untitled");',
  '          const linkEl = entry.getChild("link", ns);',
  '          const link = ((linkEl && linkEl.getAttribute("href")) ? linkEl.getAttribute("href").getValue() : f.url).trim();',
  '          const pub = entry.getChildText("updated", ns) || entry.getChildText("published", ns) || new Date().toISOString();',
  '          const rawDesc = entry.getChildText("summary", ns) || entry.getChildText("content", ns) || "";',
  '          const summary = cleanSnippet_(rawDesc);',
  '          const image = extractRssImage_(entry, rawDesc, link);',
  '          articles.push({ id: f.name + "-" + idx, source: f.name, title, summary, image, link, pubDate: new Date(pub).toISOString() });',
  '        });',
  '      }',
  '    } catch (err) {}',
  '  });',
  '  resolveMissingImages_(articles);',
  '  return articles;',
  '}',
  '',
  'function doGet(e) {',
  '  const cb = (e && e.parameter && e.parameter.callback) || "";',
  '  try {',
  '    if (!checkPin_(e)) return makeOutput_({ error: "Invalid PIN" }, cb);',
  '    const sh = setupSheets_();',
  '    const metaMap = {};',
  '    sh.meta.getDataRange().getValues().slice(1).forEach(r => { if (r[0]) metaMap[r[0]] = r[1]; });',
  '    const targetCur = ((e && e.parameter && e.parameter.currency) || metaMap.currency || "EUR").toUpperCase();',
  '',
  '    const usedT212 = syncTrading212IfConfigured_(sh.stocks);',
  '    let stocks = [];',
  '    if (usedT212) {',
  '      const stockRows = sh.stocks.getDataRange().getValues().slice(1).filter(r => r[0]);',
  '      stocks = stockRows.map((r, i) => {',
  '        const avg = Number(r[3]) || 0;',
  '        const live = Number(r[4]) > 0 ? Number(r[4]) : avg;',
  '        const prev = Number(r[5]) > 0 ? Number(r[5]) : live;',
  '        return { id: "gs-stk-" + i, symbol: String(r[0]).toUpperCase(), name: String(r[1] || r[0]), shares: Number(r[2]) || 0, avgPrice: avg, currentPrice: live, prevClose: prev, history: [prev, live] };',
  '      });',
  '    } else {',
  '      stocks = refreshLivePricesServer_(sh.stocks, targetCur);',
  '    }',
  '',
  '    const allBdayVals = sh.birthdays.getDataRange().getValues();',
  '    const bHeader = (allBdayVals[0] || []).map(h => String(h || "").toLowerCase());',
  '    const hasNameDayCol = bHeader.some(h => h.indexOf("nameday") !== -1 || h.indexOf("menin") !== -1);',
  '    const bdayRows = allBdayVals.slice(1).filter(r => r[0] && (r[1] || (hasNameDayCol && r[2])));',
  '    const birthdays = bdayRows.map((r, i) => {',
  '      const d = formatBirthDateCell_(r[1]);',
  '      const nd = hasNameDayCol ? formatNameDayCell_(r[2]) : "";',
  '      const tag = hasNameDayCol ? String(r[3] || "") : String(r[2] || "");',
  '      const note = hasNameDayCol ? String(r[4] || "") : String(r[3] || "");',
  '      return { id: "gs-bd-" + i, name: String(r[0]), date: d, nameDay: nd, tag, note };',
  '    });',
  '',
  '    const feedRows = sh.feeds.getDataRange().getValues().slice(1).filter(r => r[0] && r[1]);',
  '    const feeds = feedRows.map((r, i) => ({ id: "gs-fd-" + i, name: String(r[0]), url: String(r[1]) }));',
  '    const cachedArticles = fetchRssItems_(feeds);',
  '',
  '    const taskRows = sh.tasks.getDataRange().getValues().slice(1).filter(r => r[0]);',
  '    const tasks = taskRows.map((r, i) => ({ id: "gs-tsk-" + i, text: String(r[0]), done: Boolean(r[1]) }));',
  '',
  '    const savRows = sh.savings.getDataRange().getValues().slice(1).filter(r => r[0]);',
  '    const savings = savRows.map((r, i) => ({',
  '      id: "gs-sav-" + i,',
  '      name: String(r[0]),',
  '      principal: Number(r[1]) || 0,',
  '      startDate: formatBirthDateCell_(r[2]),',
  '      annualRate: Number(r[3]) || 0,',
  '      compounding: String(r[4] || "monthly") === "simple" ? "simple" : "monthly",',
  '      taxPct: Number(r[5]) || 0',
  '    }));',
  '',
  '    const payload = {',
  '      ok: true,',
  '      stocks,',
  '      savings,',
  '      birthdays,',
  '      feeds,',
  '      cachedArticles,',
  '      tasks,',
  '      notes: metaMap.notes || "",',
  '      links: metaMap.links ? JSON.parse(metaMap.links) : null',
  '    };',
  '    return makeOutput_(payload, cb);',
  '  } catch (err) {',
  '    return makeOutput_({ error: String(err && err.message ? err.message : err) }, cb);',
  '  }',
  '}',
  '',
  'function doPost(e) {',
  '  const lock = LockService.getScriptLock();',
  '  try {',
  '    if (!checkPin_(e)) return makeOutput_({ error: "Invalid PIN" });',
  '    lock.waitLock(15000);',
  '    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";',
  '    const data = JSON.parse(rawBody);',
  '    const sh = setupSheets_();',
  '    const targetCur = String(data.currency || "EUR").toUpperCase();',
  '    const euPrefixMap = { VWCE: "ETR:VWCE", VUAA: "ETR:VUAA", SXR8: "ETR:SXR8", IWDA: "AMS:IWDA", VWRL: "AMS:VWRL", EUNL: "ETR:EUNL" };',
  '',
  '    const stockRows = [["Ticker", "Name", "Shares", "AvgPrice", "LivePrice", "PrevClose"]];',
  '    (data.stocks || []).forEach(s => {',
  '      const fallbackPrice = Number(s.currentPrice) || Number(s.avgPrice) || 0;',
  '      const rawSym = String(s.symbol || "").trim().toUpperCase();',
  '      const gfSym = rawSym.indexOf(":") === -1 && euPrefixMap[rawSym] ? euPrefixMap[rawSym] : rawSym;',
  '      stockRows.push([gfSym, s.name || gfSym, Number(s.shares) || 0, Number(s.avgPrice) || 0, fallbackPrice, fallbackPrice]);',
  '    });',
  '    writeSheetRows_(sh.stocks, stockRows);',
  '',
  '    const savingsRows = [["Name", "Principal", "StartDate_YYYY_MM_DD", "AnnualRatePct", "Compounding", "TaxPct"]];',
  '    (data.savings || []).forEach(a => savingsRows.push([a.name, Number(a.principal) || 0, a.startDate || "", Number(a.annualRate) || 0, a.compounding || "monthly", Number(a.taxPct) || 0]));',
  '    writeSheetRows_(sh.savings, savingsRows);',
  '',
  '    const birthdayRows = [["Name", "BirthDate_YYYY_MM_DD", "NameDay_MM_DD", "Tag", "GiftNote"]];',
  '    (data.birthdays || []).forEach(b => birthdayRows.push([b.name, b.date || "", b.nameDay ? ("\'" + b.nameDay) : "", b.tag || "", b.note || ""]));',
  '    writeSheetRows_(sh.birthdays, birthdayRows);',
  '',
  '    const feedRows = [["SiteName", "RSS_URL"]];',
  '    (data.feeds || []).forEach(f => feedRows.push([f.name, f.url]));',
  '    writeSheetRows_(sh.feeds, feedRows);',
  '',
  '    const taskRows = [["Task", "Done"]];',
  '    (data.tasks || []).forEach(t => taskRows.push([t.text, Boolean(t.done)]));',
  '    writeSheetRows_(sh.tasks, taskRows);',
  '',
  '    writeSheetRows_(sh.meta, [',
  '      ["Key", "ValueJSON"],',
  '      ["currency", targetCur],',
  '      ["notes", data.notes || ""],',
  '      ["links", JSON.stringify(data.links || [])]',
  '    ]);',
  '',
  '    const stocks = refreshLivePricesServer_(sh.stocks, targetCur);',
  '    return makeOutput_({ ok: true, stocks });',
  '  } catch (err) {',
  '    return makeOutput_({ error: String(err && err.message ? err.message : err) });',
  '  } finally {',
  '    try { lock.releaseLock(); } catch (e) {}',
  '  }',
  '}'
].join('\n');

export async function copyAppsScriptCode() {
  const ok = await copyTextToClipboard(APPS_SCRIPT_TEMPLATE);
  showToast(
    ok ? 'Apps Script copied! Paste it into Extensions → Apps Script.' : 'Could not copy automatically.',
    ok ? 'success' : 'error'
  );
}

export function jsonpRequest(url, timeoutMs = 14000) {
  return new Promise((resolve, reject) => {
    const cbName = `__pulseJsonp_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      try {
        delete window[cbName];
      } catch {
        window[cbName] = undefined;
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('JSONP request timed out'));
    }, timeoutMs);

    window[cbName] = (data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error('Could not reach Web App URL via JSONP'));
    };

    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}callback=${encodeURIComponent(cbName)}`;
    document.head.appendChild(script);
  });
}

export function showSheetsDiag(message, testUrl = '') {
  const box = document.getElementById('sheets-diag-box');
  if (!box) return;
  if (!message) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <p>${escapeHTML(message)}</p>
    ${testUrl ? `<a href="${escapeHTML(testUrl)}" target="_blank" rel="noopener noreferrer" class="inline-block mt-1.5 font-semibold underline text-amber-700 dark:text-amber-300">Open Web App URL in new tab to verify ↗</a>` : ''}
  `;
}

export function applyRemoteSheetData(data, includeAllTabs = true) {
  const { state } = store;

  if (Array.isArray(data.stocks) && data.stocks.length > 0) {
    state.stocks = data.stocks.map((remoteStk) => {
      const prev = state.stocks.find((s) => s.symbol.toUpperCase() === remoteStk.symbol.toUpperCase());
      const hasServerHistory = Array.isArray(remoteStk.history) && remoteStk.history.length >= 2;
      const hist = hasServerHistory
        ? remoteStk.history
        : (prev && Array.isArray(prev.history)
          ? [...prev.history.slice(-6), remoteStk.currentPrice]
          : [remoteStk.prevClose, remoteStk.currentPrice]);
      return { ...remoteStk, history: hist };
    });
    store.liveQuoteSource = 'sheets';
  }

  if (includeAllTabs) {
    if (Array.isArray(data.savings) && data.savings.length > 0) state.savings = data.savings;
    if (Array.isArray(data.birthdays) && data.birthdays.length > 0) state.birthdays = data.birthdays;
    if (Array.isArray(data.feeds) && data.feeds.length > 0) state.feeds = data.feeds;
    if (Array.isArray(data.cachedArticles) && data.cachedArticles.length > 0) state.cachedArticles = data.cachedArticles;
    if (Array.isArray(data.tasks) && data.tasks.length > 0) state.tasks = data.tasks;
    if (typeof data.notes === 'string' && data.notes.length > 0) state.notes = data.notes;
    if (Array.isArray(data.links) && data.links.length > 0) state.links = data.links;
  }
}

export function updateDriveSyncStatusUI() {
  const { state } = store;
  const hasSheet = Boolean((state.settings.sheetsWebAppUrl || '').trim());
  const badge = document.getElementById('gdrive-badge');
  const dot = document.getElementById('sync-status-dot');
  const lastSyncEl = document.getElementById('gdrive-last-sync');

  if (badge) {
    badge.textContent = hasSheet ? 'Sheet Connected' : 'Local Mode';
    badge.className = hasSheet
      ? 'px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
      : 'px-2 py-0.5 text-[11px] font-semibold rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
  }
  if (dot) {
    dot.className = `w-2 h-2 rounded-full ${hasSheet ? 'bg-emerald-500' : 'bg-amber-400'}`;
  }
  if (lastSyncEl) {
    lastSyncEl.textContent = state.settings.lastCloudSync
      ? `Last cloud sync: ${new Date(state.settings.lastCloudSync).toLocaleString()}`
      : 'Last cloud sync: Never';
  }
}

let pendingPushTimer = null;
let hasPendingPush = false;
let syncQueue = Promise.resolve();

function enqueueSheetsSync(mode, showModalFeedback) {
  syncQueue = syncQueue
    .catch(() => {})
    .then(() => runSyncWithGoogleSheets(mode, showModalFeedback));
  return syncQueue;
}

export function scheduleSheetsPush(delayMs = 900) {
  if (!(store.state.settings.sheetsWebAppUrl || '').trim()) return;
  hasPendingPush = true;
  if (pendingPushTimer) clearTimeout(pendingPushTimer);
  pendingPushTimer = setTimeout(() => {
    pendingPushTimer = null;
    if (!hasPendingPush) return;
    hasPendingPush = false;
    enqueueSheetsSync('push', false);
  }, delayMs);
}

export function syncWithGoogleSheets(mode = 'pull', showModalFeedback = true) {
  if (mode === 'push') {
    if (pendingPushTimer) {
      clearTimeout(pendingPushTimer);
      pendingPushTimer = null;
    }
    hasPendingPush = false;
    return enqueueSheetsSync('push', showModalFeedback);
  }

  // Always flush any pending local edits BEFORE pulling so recent deletes/adds aren't overwritten
  if (hasPendingPush || pendingPushTimer) {
    if (pendingPushTimer) {
      clearTimeout(pendingPushTimer);
      pendingPushTimer = null;
    }
    hasPendingPush = false;
    enqueueSheetsSync('push', false);
  }
  return enqueueSheetsSync('pull', showModalFeedback);
}

async function runSyncWithGoogleSheets(mode = 'pull', showModalFeedback = true) {
  const { state } = store;
  const urlInput = document.getElementById('input-sheets-url');
  const pinInput = document.getElementById('input-sheets-pin');
  const baseUrl = (urlInput && urlInput.value.trim()) || (state.settings.sheetsWebAppUrl || '').trim();
  const pin = (pinInput && pinInput.value.trim()) || (state.settings.sheetsPin || '').trim();

  if (!baseUrl) {
    showToast('Paste your Google Apps Script Web App URL in Drive Sync first.', 'error');
    return;
  }
  if (baseUrl.includes('/dev')) {
    const msg = 'You pasted the Test URL (/dev). Please deploy as a Web App and paste the URL ending in /exec.';
    showSheetsDiag(msg);
    showToast(msg, 'error');
    return;
  }
  if (!baseUrl.includes('script.google.com/macros/s/') || !baseUrl.includes('/exec')) {
    const msg = 'Invalid URL format. It must look like: https://script.google.com/macros/s/.../exec';
    showSheetsDiag(msg);
    showToast(msg, 'error');
    return;
  }

  state.settings.sheetsWebAppUrl = baseUrl;
  state.settings.sheetsPin = pin;
  saveState();
  showSheetsDiag('');

  const queryParts = [`currency=${encodeURIComponent(getTargetCurrencyISO())}`];
  if (pin) queryParts.push(`pin=${encodeURIComponent(pin)}`);
  const endpoint = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${queryParts.join('&')}`;

  try {
    if (showModalFeedback) {
      showToast(
        mode === 'push' ? 'Saving database to Google Sheets...' : 'Pulling live prices & database from Google Sheets...',
        'info'
      );
    }

    if (mode === 'push') {
      const payloadBody = JSON.stringify({
        currency: getTargetCurrencyISO(),
        stocks: state.stocks,
        savings: state.savings,
        birthdays: state.birthdays,
        feeds: state.feeds,
        tasks: state.tasks,
        notes: state.notes,
        links: state.links
      });

      let pushedWithCors = false;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          redirect: 'follow',
          credentials: 'omit',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payloadBody
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        applyRemoteSheetData(data, false);
        pushedWithCors = true;
      } catch (corsErr) {
        await fetch(endpoint, {
          method: 'POST',
          mode: 'no-cors',
          credentials: 'omit',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payloadBody
        });

        await new Promise((r) => setTimeout(r, 2000));
        try {
          const liveData = await jsonpRequest(endpoint);
          if (liveData && liveData.error) throw new Error(liveData.error);
          if (liveData) applyRemoteSheetData(liveData, false);
          pushedWithCors = true;
        } catch (jsonpErr) {
          state.settings.lastCloudSync = new Date().toISOString();
          saveState();
          updateDriveSyncStatusUI();
          showSheetsDiag(
            'Sent your data to Google Sheets! Check your Sheet tabs, or re-deploy the latest Apps Script above (with "Who has access: Anyone") so live data pulls back automatically.',
            endpoint
          );
          if (showModalFeedback) showToast('Sent to Sheet! Check your Google Sheet.', 'info');
          return;
        }
      }

      if (pushedWithCors) {
        state.settings.lastCloudSync = new Date().toISOString();
        saveState();
        onRenderStocksCallback();
        updateDriveSyncStatusUI();
        if (showModalFeedback) showToast('Saved to Google Sheet & updated live prices!', 'success');
      }
    } else {
      let data = null;
      try {
        const res = await fetch(endpoint, { method: 'GET', redirect: 'follow', credentials: 'omit' });
        data = await res.json();
      } catch (fetchErr) {
        data = await jsonpRequest(endpoint);
      }

      if (!data || data.error) throw new Error((data && data.error) || 'Empty response from Google Sheets');

      applyRemoteSheetData(data, true);
      state.settings.lastCloudSync = new Date().toISOString();
      saveState();
      onRenderAllCallback();
      if (showModalFeedback) showToast('Synced live prices & data from Google Sheets!', 'success');
    }
  } catch (err) {
    console.error('Google Sheets sync error:', err);
    showSheetsDiag(
      'Could not connect to your Google Sheet Web App. Check: 1) In Apps Script Deploy settings, "Who has access" (Kto má prístup) MUST be "Anyone" (Ktokoľvek). 2) Re-copy the Apps Script above and deploy a New Version.',
      endpoint
    );
    if (showModalFeedback) showToast(err.message || 'Could not reach Google Sheets Web App URL.', 'error');
  }
}
