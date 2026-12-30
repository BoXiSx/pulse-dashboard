# Pulse — Personal Dashboard (PWA)

A clean, zero-build Progressive Web App (PWA) for tracking your **Stocks & ETFs**, **Savings Accounts**, **Daily RSS News**, **Friends' Birthdays & Slovak Name Days (Meniny)**, **Daily Focus Tasks**, **Quick Notes**, and **Quick Links**, backed by your **Google Sheets (Apps Script v4)** database.

## Project Structure

```text
├── index.html                  # App shell, PWA meta tags, and modals
├── manifest.webmanifest        # Android & desktop PWA manifest (relative paths for GitHub Pages)
├── sw.js                       # Service Worker (offline shell; bypasses Google Sheets & live APIs)
├── .nojekyll                   # Serves static files directly on GitHub Pages
├── css/
│   └── styles.css              # Scrollbars, card animations, PWA safe-area styles
├── icons/
│   ├── icon.svg                # Scalable vector icon
│   ├── favicon-32.png          # Browser tab icon
│   ├── apple-touch-icon.png    # 180×180 touch icon
│   ├── icon-192.png            # 192×192 Android "any" icon
│   ├── icon-512.png            # 512×512 Android splash / "any" icon
│   ├── icon-maskable-192.png   # 192×192 Android adaptive maskable icon
│   └── icon-maskable-512.png   # 512×512 Android adaptive maskable icon
└── js/
    ├── config.js               # Storage key & optional default Sheets URL/PIN
    ├── state.js                # State store, localStorage persistence, ?sheet= overrides
    ├── utils.js                # Formatters, date/ticker helpers, sparklines, clipboard, toasts
    ├── ui.js                   # Theme, clock/greeting, widget visibility, modals
    ├── sheets-api.js           # Google Sheets v4 API client (Code.gs v4 template, GET/POST/JSONP)
    ├── importers.js            # Trading 212 CSV, vCard (.vcf), bulk text, JSON backup
    ├── pwa.js                  # Service Worker registration & Android Install prompt
    ├── app.js                  # Entry point & event wiring
    └── widgets/
        ├── stocks.js           # Portfolio & Yahoo/Finnhub fallback
        ├── savings.js          # Fixed-rate savings accounts & month-by-month breakdown
        ├── news.js             # RSS news feed & watched sites
        ├── birthdays.js        # Birthdays & Slovak meniny calendar
        ├── tasks.js            # Daily focus checklist
        └── extras.js           # Scratchpad notes & quick links
```

## Deploy to GitHub Pages (Free, No Build Step)

### Option A — Upload directly in your browser (no Git required)

1. Go to [github.com/new](https://github.com/new) and create a new **Public** repository (e.g., `pulse-dashboard`).
   - *(Note: Free GitHub accounts require a Public repo for GitHub Pages. Never commit your private Apps Script `/exec` URL or PIN into `js/config.js` in a public repo — connect via the **Drive Sync** modal or `?sheet=` link instead.)*
2. On the empty repo page, click **uploading an existing file** and drag-and-drop these files/folders:
   - `index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `README.md`
   - `css/`, `icons/`, `js/`
   - *(Skip `pulse_personal_command_center.html` — that's your original single-file backup.)*
3. Click **Commit changes**.
4. Open **Settings → Pages**:
   - Under **Build and deployment → Source**, choose **Deploy from a branch**.
   - Select Branch: **`main`** and Folder: **`/ (root)`**, then click **Save**.
5. Wait ~30–60 seconds and open your live URL:
   `https://<your-username>.github.io/<repo-name>/`

### Option B — Push via Git CLI (if you install Git)

```bash
git init
git add .
git commit -m "Initial Pulse PWA"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

Then enable **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)**.

## Connect Your Existing Google Sheets v4 Backend

1. Open your deployed GitHub Pages URL.
2. Click **Drive Sync** in the top bar.
3. Paste your existing Google Apps Script Web App URL (`https://script.google.com/macros/s/.../exec`) and optional Secret PIN.
4. Tap **↓ Pull Live Prices & DB**.
5. *(Optional)* Tap **🔗 Copy Auto-Connect Link** to open on another device with your Sheet URL pre-filled automatically.

## Install on Android Home Screen

1. Open your GitHub Pages URL in **Chrome on Android**.
2. Tap the **Install** button in the Pulse top bar (or open Chrome's **⋮ menu → Install app** / **Add to Home screen**).
3. Pulse installs with its adaptive Android home screen icon and launches full-screen like a native app.

## Local Preview Note

Because this app uses native ES Modules (`<script type="module">`) and a Service Worker, open it via a local HTTP server (or GitHub Pages) rather than double-clicking `index.html` over `file://`.
