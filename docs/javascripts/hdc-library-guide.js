/* Search the rendered Library and Reader editions; no works-index download. */
(() => {
  "use strict";
  const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  function init() {
    document.querySelectorAll("[data-hdc-library]").forEach(guide => {
      if (guide.dataset.ready) return;
      const input = guide.querySelector("input"), status = guide.querySelector("[data-library-count]");
      const onlyHosted = guide.querySelector("[data-library-hosted-only]");
      const shelves = [...guide.querySelectorAll("nav a")].flatMap(link => {
        const heading = document.getElementById(link.hash.slice(1));
        const grid = heading?.nextElementSibling;
        if (!grid?.classList.contains("abp-books")) return [];
        const cards = [...grid.querySelectorAll(".abp-book")].map(card => ({
          card, hosted: !!card.querySelector("[data-book-reader]"), title: normalize(card.querySelector("h3")?.textContent || "")
        }));
        return [{link, heading, grid, cards}];
      });
      if (!input || !status || !shelves.length) return;
      const moved = guide.querySelector("[data-library-moved-list]");
      const movedShell = guide.querySelector("[data-library-moved-shell]");
      const movedTitles = [...(moved?.querySelectorAll("[data-library-moved-title]") || [])]
        .map(row => ({row, title: normalize(row.querySelector("a > span")?.textContent || "")}));
      let previousQuery = false, wasOpen = moved?.open || false;
      guide.dataset.ready = "true";
      const render = () => {
        const terms = normalize(input.value).split(/\s+/).filter(Boolean);
        let count = 0;
        for (const shelf of shelves) {
          let matching = 0;
          for (const {card, hosted, title} of shelf.cards) {
            card.hidden = (onlyHosted?.checked && !hosted) || !terms.every(term => title.includes(term));
            if (!card.hidden) matching++;
          }
          shelf.heading.hidden = shelf.grid.hidden = shelf.link.hidden = matching === 0;
          count += matching;
        }
        if (moved) {
          const searching = terms.length > 0;
          if (searching && !previousQuery) wasOpen = moved.open;
          let readerCount = 0;
          for (const {row, title} of movedTitles) {
            row.hidden = !terms.every(term => title.includes(term));
            if (!row.hidden) readerCount++;
          }
          movedShell.hidden = readerCount === 0;
          if (searching && readerCount) moved.open = true;
          if (!searching && previousQuery) moved.open = wasOpen;
          previousQuery = searching;
          status.textContent = count || readerCount
            ? `${count} Library ${count === 1 ? "title" : "titles"} · ${readerCount} Sacred Reader ${readerCount === 1 ? "title" : "titles"}`
            : "No matching titles. Try a shorter search.";
        } else {
          status.textContent = count ? (count === 1 ? "1 title" : `${count} titles`) : "No matching titles. Try a shorter search.";
        }
      };
      input.addEventListener("input", render);
      onlyHosted?.addEventListener("change", render);
      guide.querySelector("[data-library-clear]").addEventListener("click", () => {
        input.value = "";
        if (onlyHosted) onlyHosted.checked = false;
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
