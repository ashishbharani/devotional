/* Local Sacred Reader catalogue discovery. No network data or stored query state. */
(() => {
  "use strict";
  const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  // The Reader's metadata comes from the same pinned edition and coverage inventory
  // used by the visible cards. No new fetch, browser storage or inferred translation.
  const languages = {sa:"Sanskrit", awa:"Awadhi (including mixed texts)", ta:"Tamil",
    mr:"Marathi", as:"Assamese", ml:"Malayalam", en:"English", hi:"Hindi", gu:"Gujarati",
    bn:"Bengali", pa:"Punjabi", te:"Telugu", kn:"Kannada"};
  // Reuse explicitly saved marks; this panel does not record visits, create
  // reading history, write local storage or contact any external service.
  let historyController;
  function recentReading(form, cards) {
    historyController?.abort();
    const controller = new AbortController(), {signal} = controller;
    historyController = controller;
    if (!globalThis.hdcLocalState || !globalThis.hdcSavedPassageIndex) return;
    const editions = new Map(cards.map(({card}) => {
      const href = new URL(card.querySelector("h3 a").href);
      return [href.pathname, {title:card.dataset.readerEditionTitle, href}];
    }));
    const panel = document.createElement("details");
    panel.className = "hdc-practice-details hdc-reader-recent";
    panel.dataset.readerRecent = "";
    panel.hidden = true;
    const summary = document.createElement("summary");
    summary.textContent = "Resume your books";
    const description = document.createElement("p");
    description.textContent = "Return to your latest marked passage in each edition. Only explicit read marks and your most recent saved bookmark are included, from this browser. To remove a mark, open its passage and use Mark passage unread or Remove bookmark.";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const list = document.createElement("ul");
    list.setAttribute("aria-label", "Recently marked editions");
    const manage = document.createElement("a");
    manage.href = new URL("../tools/saved-shelf/", location.href).href;
    manage.className = "hdc-reader-recent-manage";
    manage.textContent = "Open Personal Saved Shelf";
    panel.append(summary, description, status, list, manage);
    form.before(panel);
    const validId = id => typeof id === "string" && /^[-a-z0-9]{1,80}$/.test(id);
    const route = path => {
      if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return null;
      try {
        const href = new URL(path, location.origin);
        if (href.origin !== location.origin || href.search || href.hash || href.username || href.password) return null;
        // Match the exact same-edition chapter or chapter part, not an arbitrary same-origin path.
        for (const [prefix, edition] of editions) {
          if (href.pathname.startsWith(prefix) && /^chapter-[1-9][0-9]*\/(?:part-[1-9][0-9]*\/)?$/.test(href.pathname.slice(prefix.length))) {
            return {href, edition, prefix};
          }
        }
      } catch (_) {}
      return null;
    };
    function candidates() {
      const state = globalThis.hdcLocalState.createReader().check(localStorage.getItem("hdc-reader-v1"));
      const flags = id => id === "gita-2-47" ? {read:state.read, bookmark:state.bookmark} : state.passages?.[id] || {};
      const entries = [];
      const add = (id, path, kind) => {
        const target = route(path);
        if (validId(id) && target) entries.push({id, kind, ...target});
      };
      const last = state.lastPassage;
      if (validId(last)) {
        const mark = flags(last);
        if (mark.read || mark.bookmark) add(last, state.lastReadingPath, mark.read ? "Marked read" : "Bookmarked");
      }
      // History records explicit mark-read actions only, not ordinary page visits.
      for (const entry of [...(state.history || [])].reverse()) {
        if (flags(entry.id).read) add(entry.id, entry.path, "Marked read");
      }
      return entries;
    }
    let run = 0, revealed = false;
    async function refresh() {
      const current = ++run;
      let entries;
      try { entries = candidates(); }
      catch (_) {
        panel.hidden = !revealed;
        status.textContent = "Saved reading marks are unavailable in this browser.";
        list.replaceChildren();
        return;
      }
      panel.hidden = !entries.length && !revealed;
      if (!panel.open) return;  // No passage-index request until the reader opens this disclosure.
      revealed = true;
      if (!entries.length) {
        status.textContent = "No recently marked passages remain.";
        list.replaceChildren();
        return;
      }
      status.textContent = "Finding your saved passages…";
      try {
        const index = await globalThis.hdcSavedPassageIndex();
        if (signal.aborted || current !== run || !panel.isConnected || !panel.open) return;
        const found = new Set(), result = [];
        for (const entry of entries) {
          if (found.has(entry.prefix)) continue;
          const match = Object.hasOwn(index.passages, entry.id) && index.passages[entry.id];
          const source = match && index.routes[match[0]];
          if (!Array.isArray(source) || typeof source[0] !== "string" || typeof match[1] !== "string") continue;
          const exact = new URL(source[0], new URL("../", location.href));
          if (exact.origin !== location.origin || exact.pathname !== entry.href.pathname || exact.search || exact.hash) continue;
          exact.hash = entry.id;
          const li = document.createElement("li"), a = document.createElement("a"), detail = document.createElement("small");
          a.href = exact.href;
          a.textContent = entry.edition.title + " — " + (match[1].startsWith(entry.edition.title) ? match[1].slice(entry.edition.title.length).replace(/^[: ·—-]+/, "") || match[1] : match[1]);
          detail.textContent = entry.kind;
          li.append(a, detail);
          result.push(li);
          found.add(entry.prefix);
        }
        const focused = document.activeElement?.closest("a");
        const restore = focused && list.contains(focused) ? focused.href : null;
        list.replaceChildren(...result);
        if (restore) [...list.querySelectorAll("a")].find(a => a.href === restore)?.focus();
        status.textContent = result.length
          ? result.length + (result.length === 1 ? " edition" : " editions") + " ready to resume."
          : "No saved passages match the editions currently available.";
      } catch (_) {
        if (!signal.aborted && current === run && panel.open) {
          list.replaceChildren();
          status.textContent = "Passage links are unavailable. Reconnect and reopen this panel to try again.";
        }
      }
    }
    panel.addEventListener("toggle", refresh, {signal});
    window.addEventListener("storage", event => {
      if (event.key === "hdc-reader-v1" || event.key === null) refresh();
    }, {signal});
    document.addEventListener("hdc-reader-imported", refresh, {signal});
    refresh();
  }
  function initReader() {
    document.querySelectorAll("[data-reader-catalogue-filter]").forEach(form => {
      if (form.dataset.ready) return;
      const grid = form.nextElementSibling;
      if (!grid?.hasAttribute("data-reader-catalogue")) return;
      const cards = [...grid.querySelectorAll("[data-reader-edition]")].map(card => ({
        card, title: normalize(card.dataset.readerEditionTitle + " " + card.dataset.readerEdition),
        language: card.dataset.readerHostedLanguage,
        translations: card.dataset.readerReviewedLanguages?.split(" ").filter(Boolean) || [],
        recording: card.querySelector("[data-reader-authentic-status]")?.dataset.readerAuthenticStatus
      }));
      if (!cards.length || cards.some(row => !row.language || !row.recording)) return;
      const input = form.querySelector("#reader-catalogue-query"),
        language = form.querySelector("[data-reader-catalogue-language]"),
        translation = form.querySelector("[data-reader-catalogue-translation]"),
        recording = form.querySelector("[data-reader-catalogue-recording]"),
        summary = form.querySelector("[data-reader-catalogue-filter-summary]"),
        status = form.querySelector("[data-reader-catalogue-status]");
      const fill = (select, codes, prefix = "") => [...new Set(codes)]
        .map(code => ({code, label: languages[code] || code}))
        .sort((a,b) => a.label.localeCompare(b.label))
        .forEach(({code,label}) => select.add(new Option(prefix + label, code)));
      fill(language, cards.map(row => row.language));
      fill(translation, cards.flatMap(row => row.translations), "At least one in ");
      const render = () => {
        const terms = normalize(input.value).split(/\s+/).filter(Boolean);
        let count = 0;
        for (const row of cards) {
          row.card.hidden = !terms.every(term => row.title.includes(term))
            || !!language.value && row.language !== language.value
            || !!translation.value && (translation.value === "some" ? !row.translations.length : !row.translations.includes(translation.value))
            || !!recording.value && row.recording !== recording.value;
          if (!row.card.hidden) count++;
        }
        const active = [language,translation,recording].filter(control => control.value).length;
        summary.textContent = "Language, translations and recordings" + (active ? " · " + active + " active" : "");
        status.textContent = count + " of " + cards.length + " hosted editions shown."
          + (!count ? " No matching editions. Try a shorter title or clear the filters." : "");
      };
      input.addEventListener("input", render);
      [language,translation,recording].forEach(control => control.addEventListener("change", render));
      form.addEventListener("submit", event => event.preventDefault());
      form.querySelector("[data-reader-catalogue-clear]").addEventListener("click", () => {
        input.value = language.value = translation.value = recording.value = "";
        render(); input.focus();
      });
      form.dataset.ready = "true";
      form.hidden = false;
      render();
      recentReading(form, cards);
    });
  }
  window.document$?.subscribe?.(initReader);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initReader, {once:true});
  else initReader();
})();
