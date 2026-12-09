/* Search only the books on the page; does not download the works index. */
(() => {
  "use strict";
  const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  function init() {
    document.querySelectorAll("[data-hdc-library]").forEach(guide => {
      if (guide.dataset.ready) return;
      const input = guide.querySelector("input"), status = guide.querySelector("[data-library-count]");
      const shelves = [...guide.querySelectorAll("nav a")].flatMap(link => {
        const heading = document.getElementById(link.hash.slice(1));
        const grid = heading?.nextElementSibling;
        if (!grid?.classList.contains("abp-books")) return [];
        const cards = [...grid.querySelectorAll(".abp-book")].map(card => ({
          card, title: normalize(card.querySelector("h3")?.textContent || "")
        }));
        return [{link, heading, grid, cards}];
      });
      if (!input || !status || !shelves.length) return;
      guide.dataset.ready = "true";
      const render = () => {
        const terms = normalize(input.value).split(/\s+/).filter(Boolean);
        let count = 0;
        for (const shelf of shelves) {
          let matching = 0;
          for (const {card, title} of shelf.cards) {
            card.hidden = !terms.every(term => title.includes(term));
            if (!card.hidden) matching++;
          }
          shelf.heading.hidden = shelf.grid.hidden = shelf.link.hidden = matching === 0;
          count += matching;
        }
        status.textContent = count ? (count === 1 ? "1 title" : `${count} titles`) : "No matching titles. Try a shorter search.";
      };
      input.addEventListener("input", render);
      guide.querySelector("[data-library-clear]").addEventListener("click", () => {
        input.value = ""; render(); input.focus();
      });
      guide.querySelector("[data-library-filter]").hidden = false;
      render();
    });
  }
  if (typeof document$ !== "undefined") document$.subscribe(init);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, {once:true});
  else init();
})();
