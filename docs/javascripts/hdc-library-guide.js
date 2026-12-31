/* Search the rendered Library and Reader editions; no works-index download. */
(() => {
  "use strict";
  const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  // Use authored link roles and same-origin Reader handoffs, not title
  // guesses. External source links are not proof of complete editions.
  const accessFor = card => {
    const original = !!card.querySelector("[data-book-reader]");
    const readerPath = new URL("../reader/", location.href).pathname;
    const related = [...card.querySelectorAll(".abp-book__edition a[href], [data-library-related-reader]")].some(link => {
      const url = new URL(link.href);
      return !link.hasAttribute("data-book-reader") && url.origin === location.origin && url.pathname.startsWith(readerPath);
    });
    const direct = !!card.querySelector('[data-book-link-kind="source"]:is([data-book-action="open"],[data-book-action="english"],[data-book-action="hindi"],[data-book-action="sanskrit"])');
    const editionSearch = !!card.querySelector('[data-book-link-kind="edition-search"]');
    const audioSearch = !!card.querySelector('[data-book-link-kind="audio-search"]');
    return {original, related, direct, editionSearch, audioSearch};
  };
  function addAccessFacet(guide) {
    const field = document.createElement("div");
    field.className = "hdc-library-access-facet";
    const label = document.createElement("label"), select = document.createElement("select");
    select.id = "hdc-library-access";
    label.htmlFor = select.id;
    label.textContent = "Access type";
    for (const [value, caption] of [
      ["all", "All access types"],
      ["original", "Reader originals / sections"],
      ["related", "Other Reader editions / texts"],
      ["direct", "External edition links"],
      ["editionSearch", "External edition search"],
      ["audioSearch", "External recording search"]
    ]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = caption;
      select.append(option);
    }
    const note = document.createElement("p");
    note.id = "hdc-library-access-note";
    note.textContent = "A title can have more than one access type. External editions may be partial; edition and recording searches are discovery links, not hosted texts or verified recordings.";
    select.setAttribute("aria-describedby", note.id);
    field.append(label, select, note);
    guide.querySelector("[data-library-count]").before(field);
    return select;
  }
  function init() {
    document.querySelectorAll("[data-hdc-library]").forEach(guide => {
      if (guide.dataset.ready) return;
      const input = guide.querySelector("input"), status = guide.querySelector("[data-library-count]");
      const onlyHosted = guide.querySelector("[data-library-hosted-only]");
      const moved = guide.querySelector("[data-library-moved-list]");
      const movedShell = guide.querySelector("[data-library-moved-shell]");
      const shelfList = guide.querySelector("[data-library-shelves]");
      const shelves = [...guide.querySelectorAll("nav a")].flatMap(link => {
        const heading = document.getElementById(link.hash.slice(1));
        const grid = heading?.nextElementSibling;
        if (!grid?.classList.contains("abp-books")) return [];
        const cards = [...grid.querySelectorAll(".abp-book")].map(card => ({
          card, access: moved ? accessFor(card) : {original: !!card.querySelector("[data-book-reader]")}, title: normalize(card.querySelector("h3")?.textContent || "")
        }));
        return [{link, heading, grid, cards}];
      });
      if (!input || !status || !shelves.length) return;
      const movedTitles = [...(moved?.querySelectorAll("[data-library-moved-title]") || [])]
        .map(row => ({row, access: {original: true, related: accessFor(row).related},
          title: normalize([row.querySelector("a > span")?.textContent || "",
            ...[...row.querySelectorAll("a[data-library-related-reader] > span")].map(title => title.textContent)].join(" "))}));
      // The migrated dedicated Library alone combines two shelves. Preserve
      // the original Home and feature-disabled Library filter.
      const accessFacet = moved && movedShell ? addAccessFacet(guide) : null;
      let previousFilter = false, wasOpen = moved?.open || false;
      guide.dataset.ready = "true";
      const render = () => {
        const terms = normalize(input.value).split(/\s+/).filter(Boolean);
        let count = 0;
        const accessType = accessFacet?.value || "all";
        for (const shelf of shelves) {
          let matching = 0;
          for (const {card, access, title} of shelf.cards) {
            card.hidden = (onlyHosted?.checked && !access.original) ||
              (accessType !== "all" && !access[accessType]) ||
              !terms.every(term => title.includes(term));
            if (!card.hidden) matching++;
          }
          shelf.heading.hidden = shelf.grid.hidden = shelf.link.hidden = matching === 0;
          count += matching;
        }
        // A shelf disclosure without any matching links is not actionable.
        if (shelfList) shelfList.hidden = count === 0;
        if (moved) {
          const filtering = terms.length > 0 || accessType !== "all";
          if (filtering && !previousFilter) wasOpen = moved.open;
          let readerCount = 0;
          for (const {row, access, title} of movedTitles) {
            row.hidden = (accessType !== "all" && !access[accessType]) || !terms.every(term => title.includes(term));
            if (!row.hidden) readerCount++;
          }
          movedShell.hidden = readerCount === 0;
          if (filtering && readerCount) moved.open = true;
          if (!filtering && previousFilter) moved.open = wasOpen;
          previousFilter = filtering;
          status.textContent = count || readerCount
            ? `${count} Library ${count === 1 ? "title" : "titles"} · ${readerCount} Sacred Reader ${readerCount === 1 ? "title" : "titles"}`
            : "No matching titles. Try a shorter search or another access type.";
        } else {
          status.textContent = count ? (count === 1 ? "1 title" : `${count} titles`) : "No matching titles. Try a shorter search.";
        }
      };
      input.addEventListener("input", render);
      onlyHosted?.addEventListener("change", render);
      accessFacet?.addEventListener("change", render);
      guide.querySelector("[data-library-clear]").addEventListener("click", () => {
        input.value = "";
        if (onlyHosted) onlyHosted.checked = false;
        if (accessFacet) accessFacet.value = "all";
        render(); input.focus();
      });
      guide.querySelector("[data-library-filter]").hidden = false;
      render();
    });
  }
  const source = document.currentScript?.src;
  let readerRequested = false;
  function loadReader() {
    if (!source || readerRequested || !document.querySelector("[data-reader-catalogue-filter]")) return;
    readerRequested = true;
    const css = document.createElement("link"), script = document.createElement("script");
    css.rel = "stylesheet";
    css.href = new URL("../stylesheets/hdc-reader-catalogue.css", source).href;
    script.src = new URL("hdc-reader-catalogue.js", source).href;
    const failed = () => { readerRequested = false; css.remove(); script.remove(); };
    css.onerror = script.onerror = failed;
    css.onload = () => document.head.append(script);
    document.head.append(css);
  }
  const initialize = () => { init(); loadReader(); };
  if (typeof document$ !== "undefined") document$.subscribe(initialize);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, {once:true});
  else initialize();
})();
