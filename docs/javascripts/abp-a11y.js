/* ABP Devotional — accessibility preferences ("Aa" button in the header)
 *
 *  Text size (4 steps) · High contrast · Readable spacing · Underline links · Stop animations
 *  Saved on this device (localStorage) and applied before first paint by an inline script in main.html.
 *  Also fixes a few unlabeled widgets that Material for MkDocs renders.
 */
(function () {
  "use strict";
  const KEY = "abp-a11y";
  const TEXT_LEVELS = [1, 2, 3, "1", "2", "3"];
  const root = document.documentElement;
  let volatilePrefs = null;
  const t = (key) => window.abpI18n ? window.abpI18n.t(key) : key;
  const htmlText = (value) =>
    String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function normalizePrefs(value) {
    const p = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const text = TEXT_LEVELS.includes(p.text) ? Number(p.text) : 0;
    return {text, easy:p.easy===true, contrast:p.contrast===true, spacing:p.spacing===true, underline:p.underline===true, motion:p.motion===true, noshortcuts:p.noshortcuts===true};
  }
  const loadRaw = () => {
    if (volatilePrefs) return volatilePrefs;
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || "{}");
      return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
    } catch (e) { return {}; }
  };
  const load = () => normalizePrefs(loadRaw());
  const save = (p) => {
    try { localStorage.setItem(KEY, JSON.stringify(p)); volatilePrefs = null; }
    catch (e) { volatilePrefs = p; }
  };

  function apply(p) {
    root.classList.remove("abp-text-1", "abp-text-2", "abp-text-3");
    const text = p.easy ? Math.max(2, p.text) : p.text;
    if (text) root.classList.add("abp-text-" + text);
    root.classList.toggle("abp-easy", p.easy);
    root.classList.toggle("abp-cards", text >= 2);
    root.classList.toggle("abp-hc", p.easy || p.contrast);
    root.classList.toggle("abp-spacing", p.easy || p.spacing);
    root.classList.toggle("abp-underline", p.easy || p.underline);
    root.classList.toggle("abp-still", p.easy || p.motion);
    root.classList.toggle("abp-noshortcuts", !!p.noshortcuts);
  }

  const SIZES = [["0", "A", "normalText"], ["1", "A+", "largeText"], ["2", "A++", "largerText"], ["3", "A+++", "largestText"]];
  const TOGGLES = [
    ["contrast", "highContrast", "highContrastHint"],
    ["spacing", "readableSpacing", "spacingHint"],
    ["underline", "underlineLinks", "underlineHint"],
    ["motion", "stopAnimations", "motionHint"],
    ["noshortcuts", "disableShortcuts", "shortcutsHint"],
  ];
  const SWITCHES = ["easy", ...TOGGLES.map(([key]) => key)];

  function refreshPrefs() {
    const prefs = load();
    apply(prefs);
    const panel = document.querySelector(".abp-a11y-dialog");
    if (!panel) return;
    panel.querySelector('input[name="abp-size"][value="' + prefs.text + '"]').checked = true;
    for (const key of SWITCHES) {
      panel.querySelector('input[name="' + key + '"]').checked = prefs[key];
    }
  }

  function saveChanges(changes) {
    const next = {...loadRaw()};
    if (!TEXT_LEVELS.includes(next.text)) delete next.text;
    for (const key of SWITCHES) {
      if (typeof next[key] !== "boolean") delete next[key];
    }
    for (const [key, value] of Object.entries(changes)) {
      if (value) next[key] = value;
      else delete next[key];
    }
    save(next);
    refreshPrefs();
  }

  function openPanel() {
    if (document.querySelector(".abp-a11y-dialog")) return;
    const p = load();
    const dlg = document.createElement("dialog");
    dlg.className = "abp-a11y-dialog";
    dlg.setAttribute("aria-labelledby", "abp-a11y-title");
    dlg.innerHTML =
      `<h2 id="abp-a11y-title">${htmlText(t("readingAccessibility"))}</h2>` +
      '<label class="abp-a11y-toggle abp-easy-setting" lang="en" translate="no"><span>Easy Mode<small id="abp-easy-hint">Larger text, clearer contrast, wider spacing, and no decorative motion. Turn it off to restore your other choices.</small></span>' +
      `<input type="checkbox" role="switch" name="easy" aria-label="Easy Mode" aria-describedby="abp-easy-hint"${p.easy ? " checked" : ""}></label>` +
      `<fieldset><legend>${htmlText(t("textSize"))}</legend><div class="abp-a11y-sizes">` +
      SIZES.map(([v, label, nameKey], i) =>
        `<label><input type="radio" name="abp-size" value="${v}" aria-label="${htmlText(t(nameKey))}"${String(p.text || 0) === v ? " checked" : ""}>` +
        `<span aria-hidden="true" style="font-size:${0.8 + i * 0.14}rem">${label}</span></label>`).join("") +
      "</div></fieldset>" +
      `<div class="abp-a11y-actions"><button type="button" class="abp-btn abp-btn--big" data-comfort aria-describedby="abp-comfort-hint">${htmlText(t("comfortableReading"))}</button></div>` +
      `<p id="abp-comfort-hint">${htmlText(t("comfortableReadingHint"))}</p>` +
      `<fieldset><legend class="abp-sr">${htmlText(t("displayOptions"))}</legend>` +
      TOGGLES.map(([k, labelKey, hintKey]) =>
        `<label class="abp-a11y-toggle"><span>${htmlText(t(labelKey))}<small>${htmlText(t(hintKey))}</small></span>` +
        `<input type="checkbox" role="switch" name="${k}"${p[k] ? " checked" : ""}></label>`).join("") +
      "</fieldset>" +
      `<div class="abp-a11y-actions"><button type="button" class="abp-btn abp-btn--big" data-reset>${htmlText(t("reset"))}</button>` +
      `<button type="button" class="abp-btn abp-btn--big abp-btn--primary" data-close>${htmlText(t("done"))}</button></div>`;

    dlg.addEventListener("change", ({target}) => {
      if (target.name === "abp-size") saveChanges({text: Number(target.value)});
      else if (SWITCHES.includes(target.name)) saveChanges({[target.name]: target.checked});
    });
    dlg.querySelector("[data-comfort]").addEventListener("click", () => {
      saveChanges({text: 2, spacing: true, underline: true, motion: true});
    });
    dlg.querySelector("[data-reset]").addEventListener("click", () => {
      saveChanges({text: 0, ...Object.fromEntries(SWITCHES.map(key => [key, false]))});
    });
    const opener = document.activeElement;
    // A native dialog close event is queued after the opener can regain focus.
    // Remove the closed panel synchronously for user actions, so a quick Enter
    // cannot hit openPanel's existing-dialog guard. The queued close event
    // remains a fallback and must not steal focus from a newly opened panel.
    const finishClose = () => {
      if (!dlg.isConnected) return;
      dlg.remove();
      if (opener && opener.focus) opener.focus();
    };
    const closePanel = () => { dlg.close(); finishClose(); };
    dlg.querySelector("[data-close]").addEventListener("click", closePanel);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) closePanel(); });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); closePanel(); });
    dlg.addEventListener("close", finishClose);
    document.body.appendChild(dlg);
    dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
    const first = dlg.querySelector('input[name="abp-size"]:checked');
    first && first.focus();
  }

  // Compact controls keep their existing accessible names and native actions.
  function compactWords(control, key, fallback) {
    if (!control || !control.closest('.abp-navigation-shell--living') || control.querySelector('.hdc-compact-utility-label')) return;
    const label = document.createElement('span');
    label.className = 'hdc-compact-utility-label';
    label.setAttribute('data-i18n', key);
    label.setAttribute('aria-hidden', 'true');
    const translated = t(key);
    label.textContent = translated === key ? fallback : translated;
    control.append(label);
  }

  function addButton() {
    const inner = document.querySelector(".md-header__inner");
    if (!inner || inner.querySelector(".abp-a11y-btn")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "abp-a11y-btn md-header__button";
    b.title = t("textSizeSettings");
    b.setAttribute("aria-label", t("textSizeSettings"));
    b.setAttribute("data-i18n-title", "textSizeSettings");
    b.setAttribute("data-i18n-aria", "textSizeSettings");
    b.setAttribute("aria-haspopup", "dialog");
    b.innerHTML = '<span aria-hidden="true">A<small>a</small></span>';
    b.addEventListener("click", openPanel);
    const anchor = inner.querySelector(".md-header__option") || inner.querySelector(".md-search") || null;
    inner.insertBefore(b, anchor);
    compactWords(b, "textSize", "Text size");
    apply(load());
  }

  window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) refreshPrefs(); });
  window.addEventListener("pageshow", refreshPrefs);

  /* WCAG 2.1.4: Material binds single-character keys (s, f, /, n, p, ",", ".") — let people switch them off */
  document.addEventListener("keydown", (e) => {
    if (!root.classList.contains("abp-noshortcuts")) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.stopImmediatePropagation();
  }, true);

  /* 2.4.11: Material keeps its dark search overlay open after focus leaves the search box,
     covering whatever the keyboard user tabs to next — close it when focus moves away */
  document.addEventListener("focusin", (e) => {
    const toggle = document.getElementById("__search");
    const search = document.querySelector(".md-search");
    if (toggle && toggle.checked && search && !search.contains(e.target)) {
      toggle.checked = false;
      toggle.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });

  /* Return keyboard focus after an Escape dismissal, without reopening Material search. */
  const searchOpenerSelector = 'label.md-header__button[for="__search"]';
  let searchOpener = null;
  let lastOutsideSearch = null;
  document.addEventListener("focusin", (event) => {
    if (!document.querySelector(".md-search")?.contains(event.target)) lastOutsideSearch = event.target;
  });
  document.addEventListener("click", (event) => {
    const opener = event.target.closest?.(searchOpenerSelector);
    if (opener) searchOpener = opener;
    else if (event.target.closest?.('label[for="__search"]') ||
        !document.querySelector(".md-search")?.contains(event.target)) searchOpener = null;
  }, true);
  function syncSearchScrollFocus() {
    const toggle = document.getElementById("__search");
    const scroll = document.querySelector(".md-search__scrollwrap");
    if (toggle && scroll) scroll.tabIndex = toggle.checked ? 0 : -1;
  }
  document.addEventListener("change", (event) => {
    if (event.target.id !== "__search") return;
    syncSearchScrollFocus();
    if (!event.target.checked) searchOpener = null;
  });
  document.addEventListener("keydown", (event) => {
    const opener = event.target.closest?.(searchOpenerSelector);
    if (opener && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      if (!event.repeat) opener.click();
      return;
    }
    if (event.key !== "Escape" || event.isComposing || event.repeat) return;
    const toggle = document.getElementById("__search");
    const search = document.querySelector(".md-search");
    if (!toggle?.checked || !search) return;
    const preferred = searchOpener;
    const previous = lastOutsideSearch;
    searchOpener = null;
    requestAnimationFrame(() => {
      if (!toggle.isConnected || toggle.checked || !search.isConnected) return;
      const active = document.activeElement;
      if (active && active !== document.body && active !== root && !search.contains(active)) return;
      const visible = (element) => element?.isConnected && element.getClientRects().length &&
        getComputedStyle(element).visibility === "visible" && !element.closest("[inert],[hidden]");
      const destination = [preferred, previous, document.querySelector(".md-content h1")]
        .find((element) => visible(element) && !search.contains(element));
      destination?.focus({ preventScroll: true });
    });
  }, true);

  /* 2.4.1: make sure every page has a working "Skip to content" link */
  function ensureSkipLink() {
    const page = document.querySelector(".abp-page");
    if (!page) return;
    if (!page.id) page.id = "abp-main";
    let skip = document.querySelector(".md-skip");
    if (!skip) {
      skip = document.createElement("a");
      skip.className = "md-skip";
      skip.textContent = t("skipContent");
      skip.setAttribute("data-i18n", "skipContent");
      document.body.insertBefore(skip, document.body.firstChild);
    }
    skip.setAttribute("href", "#abp-main");
    page.setAttribute("tabindex", "-1");
  }

  /* Keep Material's native reset and search lifecycle; add a visible, tabbable action. */
  function enhanceSearchClear(search) {
    const form = search?.querySelector(".md-search__form");
    const query = form?.querySelector(".md-search__input");
    const clear = form?.querySelector('.md-search__options button[type="reset"]');
    if (!query || !clear) return;
    if (!clear.hasAttribute("data-abp-search-clear")) {
      const words = document.createElement("span");
      words.className = "abp-search-clear-label";
      words.textContent = clear.getAttribute("aria-label") || clear.title || "Clear";
      clear.append(words);
      clear.querySelector("svg")?.setAttribute("aria-hidden", "true");
      clear.setAttribute("data-abp-search-clear", "");
      const sync = () => {
        clear.tabIndex = query.value.length ? 0 : -1;
      };
      query.addEventListener("input", sync);
      query.addEventListener("focus", sync);
      form.addEventListener("reset", () => requestAnimationFrame(sync));
      clear.addEventListener("click", () => query.focus({ preventScroll: true }));
    }
    clear.tabIndex = query.value.length ? 0 : -1;
  }

  /* label widgets Material leaves unnamed; hide the decorative loading bar from assistive tech */
  function fixMaterial() {
    const search = document.querySelector(".md-search");
    if (search && !search.getAttribute("aria-label")) {
      search.setAttribute("aria-label", t("search"));
      search.setAttribute("data-i18n-aria", "search");
    }
    const searchOpenerLabel = document.querySelector(searchOpenerSelector);
    if (searchOpenerLabel) {
      searchOpenerLabel.tabIndex = 0;
      searchOpenerLabel.setAttribute("role", "button");
      searchOpenerLabel.setAttribute("aria-label", t("search"));
      searchOpenerLabel.setAttribute("data-i18n-aria", "search");
      compactWords(searchOpenerLabel, "search", "Search");
    }
    document.querySelectorAll('.md-header__option label[for^="__palette"]').forEach(label => compactWords(label, "displayOptions", "Display options"));
    enhanceSearchClear(search);
    syncSearchScrollFocus();
    document.querySelectorAll(".md-logo img, .md-header__button.md-logo img").forEach((i) => i.setAttribute("alt", ""));
    const drawer = document.querySelector('label.md-header__button[for="__drawer"]');
    if (drawer && !drawer.querySelector(".abp-sr")) drawer.insertAdjacentHTML("beforeend", `<span class="abp-sr" data-i18n="menu">${htmlText(t("menu"))}</span>`);
    document.querySelectorAll(".md-progress").forEach((p) => p.setAttribute("aria-hidden", "true"));
    // move focus to the new page's heading after instant navigation, so screen readers announce it
    const h1 = document.querySelector(".md-content h1");
    if (h1 && !h1.hasAttribute("tabindex")) h1.setAttribute("tabindex", "-1");
  }

  /* Card layouts (display:block/grid on table parts) make some browsers, notably Safari/VoiceOver,
     drop table semantics. Explicit ARIA roles keep "row 3 of 12, Language: Hindi" announcements. */
  function enhanceTables() {
    document.querySelectorAll("table.abp-table:not(.abp-table--head):not([data-a11y])").forEach((table) => {
      table.setAttribute("data-a11y", "");
      table.setAttribute("role", "table");
      table.querySelectorAll("thead, tbody").forEach((g) => g.setAttribute("role", "rowgroup"));
      table.querySelectorAll("tr").forEach((r) => r.setAttribute("role", "row"));
      table.querySelectorAll("thead th").forEach((h) => h.setAttribute("role", "columnheader"));
      table.querySelectorAll("tbody th").forEach((h) => h.setAttribute("role", "rowheader"));
      table.querySelectorAll("td").forEach((c) => c.setAttribute("role", "cell"));
      table.querySelectorAll("td.is-empty").forEach((c) => {
        c.innerHTML = `<span aria-hidden="true">—</span><span class="abp-sr" data-i18n="none">${htmlText(t("none"))}</span>`;
      });
      if (document.getElementById("abp-yt-desc"))
        table.querySelectorAll("tbody th a[target=_blank]").forEach((a) => a.setAttribute("aria-describedby", "abp-yt-desc"));
    });
  }
  window.abpEnhanceTables = enhanceTables;

  // The pager keeps its native top link when JavaScript is unavailable.
  // Delegate once so the same behavior survives Material instant navigation.
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.(".abp-pager__top");
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches || root.classList.contains("abp-still");
    window.scrollTo({top: 0, behavior: still ? "auto" : "smooth"});
    const heading = document.querySelector(".md-content h1");
    if (heading && !heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    (heading || document.body).focus({preventScroll: true});
  }, true);

  let first = true;
  function onPage() {
    addButton();
    ensureSkipLink();
    fixMaterial();
    enhanceTables();
    if (!first) {
      const h1 = document.querySelector(".md-content h1");
      if (h1 && !location.hash) h1.focus({ preventScroll: true });
    }
    first = false;
  }

  if (window.document$ && typeof window.document$.subscribe === "function") window.document$.subscribe(onPage);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onPage);
  else onPage();
})();
