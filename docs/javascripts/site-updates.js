(() => {
  "use strict";
  function bindFilters() {
    const form = document.querySelector("[data-updates-filter]");
    if (!form || form.dataset.bound) return;
    const article = form.closest("article");
    const rows = article ? [...article.querySelectorAll("[data-site-update]")] : [];
    const count = form.querySelector("[data-updates-count]");
    if (!rows.length || !count) return;
    function apply() {
      const filters = new FormData(form);
      let visible = 0;
      for (const row of rows) {
        const match = ["language", "topic", "tool"].every(key => {
          const value = filters.get(key);
          return !value || (row.dataset[key] || "").split(" ").includes(value);
        });
        row.hidden = !match;
        if (match) visible += 1;
      }
      count.textContent = visible === 0
        ? "No matching updates. Clear filters to see all updates."
        : visible + (visible === 1 ? " update" : " updates");
    }
    form.addEventListener("submit", event => {
      event.preventDefault();
      apply();
    });
    form.addEventListener("reset", event => {
      event.preventDefault();
      for (const select of form.querySelectorAll("select")) select.value = "";
      apply();
    });
    form.dataset.bound = "1";
    form.hidden = false;
    apply();
  }
  if (typeof document$ !== "undefined") document$.subscribe(bindFilters);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindFilters);
  else bindFilters();
})();
