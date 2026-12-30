# Divine Hindu Cosmos — MkDocs site

A browsable website version of the PDF publication **Hindu Devotional Collection — Reworked Publication 2026**,
collected & compiled by Ashish Bharani.

* 100,325 v15 listings · 43 master categories · 2,570 deity / tradition groups
* Every work links to the same YouTube search the PDF uses
* Custom **ABP Devotional** theme (on top of Material for MkDocs) that mirrors the PDF: parchment page,
  glossy category-coloured title bars, the 42 coloured master-index bars, the orange-bordered works tables,
  red play icons, book-cover library cards and the seven-button footer
  (`<<< Previous section · << Previous · Top · Home · Back to index · Next >> · Next section >>>`)
* Light "parchment" and dark "lamp-light" colour schemes, responsive card layout on phones
* **Find a Work** page: responsive client-side search with category / language / tier filters; the full catalogue is loaded only when requested
  (link straight to a search with `find/?w=hanuman+chalisa`)
* **Catalogue Search Assist**: turn a short English request into a search you can review. Guided search runs locally in the page. Supported desktop browsers can optionally use their on-device AI to suggest search terms. No API key or account is required.
* **A–Z Directory**: fast, letter-by-letter browsing from the same canonical work index, rendered in small batches
* **Japa / Devotional Counter**: private, device-local counting with 108-bead mala totals, targets, undo and persistence
* Optional **Google sign-in and favourites**: guests use a local IndexedDB store; signed-in users synchronize only their saved-work metadata through their own protected Firestore path
* Installable **PWA**: a small application shell and pages the reader actually visits can work offline; the full catalogue is never precached

## Optional account and offline operation

Browsing never requires an account. The existing public Firebase Web configuration is present; Google-provider authorization and protected Firestore access remain owner-managed prerequisites described in [FIREBASE_SETUP.md](FIREBASE_SETUP.md). The service worker precaches only the application shell, including the existing makeover styles, and caches catalogue pages as they are visited; it does not download all generated pages, works, books, PDFs, YouTube content, or Firebase traffic. During activation it removes only obsolete `udhc-*` and legacy site-owned `abp-*` caches. Those cache prefixes, the `udhc-favourites` database, legacy CSS/anchor IDs and external Firebase project IDs are retained compatibility identifiers, not the Divine Hindu Cosmos display brand.

## Accessibility (WCAG 2.2 AA engineering target)

The site aims to support older readers and people who use screen readers, keyboards, switches or magnification.
This is an engineering target, not a certification of every page, browser, assistive technology or external resource.

* **"Aa" button** in the header (saved per device): text size (4 steps, up to 150% — large text switches
  the tables to easy-to-read cards), **high contrast** (light and dark), **readable spacing**,
  **underline links**, **stop animations**. The app text-size setting is not a substitute for browser zoom.
* **Screen-reader support:** semantic tables and headings, accessible control names, announced search results
  and status messages, and focus handling for navigation and dialogs.
* **Keyboard:** skip links, visible focus, logical tab order and dialog focus return are engineering requirements;
  single-key shortcuts can be switched off in the Aa panel.
* **Touch and colour:** target sizes, readable contrast, forced-colour support and reduced-motion preferences
  are checked by scoped automated and browser regressions.
* Scoped axe-core and browser checks supplement, but do not replace, manual assistive-technology testing
  and physical-device evaluation. Report barriers using the site's accessibility assistance and feedback channels.

## Phones & tablets

Tuned for Safari (iPhone / iPad) and Chrome (Android phones & tablets):

* **Phones** – every work becomes a card; empty "—" fields are hidden; the seven footer buttons become a
  thumb-friendly grid; the long "jump to form" list folds into a *Jump to a form* button.
* **Tablets** (iPad portrait, Android tablets, phones in landscape) – two cards per row; full table from
  ~960 px up (iPad landscape, desktops) with a sticky column header.
* **Fast on mobile** – sections with more than ~250 works are split into numbered pages (a form that spans
  pages is marked "— CONTINUED", as in the PDF), off-screen tables are skipped by the browser
  (`content-visibility`), the cover is served as responsive WebP, and the finder renders results in batches.
* **Touch & Safari details** – 44 px tap targets, 16 px inputs (no iOS zoom-on-focus), hover effects only on
  devices that can hover, notch-safe layout (`viewport-fit=cover`), fall-back colours for older iOS without
  `color-mix()`, no sideways scrolling.
* **Browser polish** – favicon, iOS touch icon, light/dark browser-bar colours and a supported-device install control.

## Contributing

Not a programmer? Start with **[SETUP.md](SETUP.md)** (one-time, ~10 minutes) and **[CONTRIBUTING.md](CONTRIBUTING.md)**
(the short guide). Fixes and new works go into `data/corrections.csv` and `data/additions.csv`, which are applied on
every build; every pull request is checked automatically. AI agents (Codex, ChatGPT, Claude…) follow **[AGENTS.md](AGENTS.md)**.

## Hosting (GitHub Pages)

Live at **https://ashishbharani.github.io/devotional/** (repo `ashishbharani/devotional`).

Every push to `main` builds the site with uv and publishes it through GitHub Actions
(`.github/workflows/deploy.yml`). One-time setup on GitHub: **Settings → Pages → Build and deployment →
Source: GitHub Actions**.

## Quick start (uv)

```bash
uv sync                 # creates .venv with mkdocs + mkdocs-material
uv run mkdocs serve     # http://127.0.0.1:8000
uv run mkdocs build     # static site in ./site (≈1 min, ~130 MB)
```

## How it is put together

### Local language selection and translation coverage

The header language picker offers ten built-in interface languages: English, Hindi, Marathi, Gujarati,
Bengali, Punjabi, Telugu, Kannada, Malayalam and Tamil.

- **Interface labels and category names:** supported labels are translated using the local catalogue
  `docs/assets/i18n.json`. Some sacred titles can be transliterated into the chosen script.
  Transliteration changes script, not meaning.
- **Descriptive prose:** local language packs supply selected passages. Coverage varies by language;
  untranslated text retains the original wording. Draft prose entries are not a claim of scholarly
  or native-language review.
- **Sacred Reader:** reviewed historical passage translations are available where the edition has reviewed
  coverage; separately sourced historical editions are identified independently. Untranslated or held passages
  keep their original text. Device read-aloud is not an authentic human recording.

There is no Google whole-page translation widget. Legacy widget consent and translation cookies are
retired without clearing account, favourites or other devotional data. Local language selection does
not change canonical devotional content, work identifiers, source editions or astronomical calculations.

Regression: `node scripts/test_translation_browser.mjs` covers the local interface and language selection,
original-text fallback, preferences, mobile and desktop layouts, and zero Google translation requests
even with previous widget consent. These checks do not establish whole-site translation coverage or
independent linguistic certification.

```
data/collection.json      structured data extracted from the PDF (single source of truth)
scripts/extract_pdf.py    PDF -> data/collection.json + docs/assets/images/
hooks/generate.py         MkDocs hook: builds every page from the JSON at build time
theme/                    ABP Devotional theme (Material custom_dir: main.html + partials)
docs/stylesheets/abp.css  theme styles and colour tokens (sampled from the PDF)
docs/javascripts/abp.js   Find a Work page logic
docs/javascripts/abp-directory.js  A–Z batching and navigation
docs/javascripts/abp-japa.js       device-local Japa counter
docs/javascripts/abp-panchang.js   lazy Panchang application loader
docs/assets/panchang/              pinned engine, canonical date adapter, festival policy and Panchang UI
docs/assets/i18n.json     central interface translations for all ten languages
docs/assets/images/       cover art (WebP/JPEG sizes), signature, diya logo and icons
mkdocs.yml                site configuration
```

Pages are **generated**, so there are no thousands of Markdown files to maintain. To override any page, drop a
hand-written file at the same path under `docs/` (e.g. `docs/foreword.md`) — it wins over the generated one.

### Updating from the HDC v15 PDF

Follow the [v15 migration review](review/hdc-v15-migration/migration-summary.md) for staging, reconciliation,
catalogue generation and validation. The older extractor targets a previous layout and rewrites publication
assets. Use the v15 tools for this edition.

### Site map

| Path | From the PDF |
| --- | --- |
| `/` | Cover page (non-clickable picture; navigation is provided by the sections below it) |
| `/foreword/`, `/disclaimer/`, `/legend/`, `/rules/` | Front matter, pp. 2–10 |
| `/library/` | Hindu Scriptures & Books Library, pp. 11–13 |
| `/master-index/` | Devotional Works directory (the publication's Integrated Master Index), pp. 14–19 |
| `/categories/NN-…/` | Category sub-index (sections and deity subsections) |
| `/categories/NN-…/<group>/` (+ `part-N/`) | Works tables, pp. 759–4356 |
| `/find/` | Search across every work |
| `/a-z/` | Letter-by-letter directory over the canonical work index |
| `/japa-counter/` | Private device-local Japa / Devotional Counter |
| `/panchang/` | Full location-sensitive daily Panchang |
| `/hindu-calendar/` | Monthly Hindu calendar with Tithi and observances |
| `/date-converter/` | Gregorian ↔ Hindu date converter |

> Note: Material for MkDocs prints a notice about MkDocs 2.0. This project pins `mkdocs<2`, which is what
> Material supports, so the notice can be ignored.

The source PDF itself is not committed (it is ~98 MB); keep it next to the repo or anywhere on disk.
