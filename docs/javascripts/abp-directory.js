/* A–Z directory backed by the same generated works index as Find a Work. */
(() => {
  "use strict";

  const BATCH = () => (window.matchMedia("(max-width: 37.5em)").matches ? 60 : 180);
  const validLetters = new Set([...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"], "#", "other"]);
  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
  ));
  const t = (key) => window.abpI18n ? window.abpI18n.t(key) : key;

  // Match the published catalogue-location contract used by Favourites.
  function catalogueHref(value, base) {
    const fallback = new URL("find/", base).href;
    try {
      const url = new URL(value, base);
      if (url.origin !== base.origin || url.protocol !== base.protocol ||
          url.username || url.password || url.search || !url.pathname.startsWith(base.pathname)) return fallback;
      const path = url.pathname.slice(base.pathname.length);
      // Published catalogue directories, their legacy index.html links and
      // numbered parts. No encoded path separators, sibling apps or redirects.
      if (!/^categories\/[a-z0-9-]+(?:\/[a-z0-9-]+(?:\/part-[1-9]\d*)?)?(?:\/(?:index\.html)?)?$/i.test(path)) return fallback;
      if (url.hash && !/^[a-z0-9_-]+$/i.test(decodeURIComponent(url.hash.slice(1)))) return fallback;
      return url.href;
    } catch (_) { return fallback; }
  }


  function bucketFor(title) {
    const first = String(title).trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
    if (/[A-Z]/.test(first)) return first;
    if (/[0-9]/.test(first)) return "#";
    return "other";
  }

  async function initDirectory() {
    const root = document.querySelector(".abp-directory");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";

    const routePath = location.pathname;
    const ownsRoute = () => root.isConnected && document.querySelector(".abp-directory") === root && location.pathname === routePath;
    const indexUrl = new URL(root.dataset.index, location.href);
    const siteRoot = new URL("../", indexUrl);
    const status = root.querySelector("#abp-directory-status");
    const results = root.querySelector("#abp-directory-results");
    const more = root.querySelector("#abp-directory-more");
    const buttons = [...root.querySelectorAll("[data-letter]")];
    const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
    let data = null;
    let loading = null;
    let buckets = null;
    let selected = null;
    let generation = 0;
    let selectionState = "idle";
    let hits = [];
    let shown = 0;

    async function load() {
      if (data) return data;
      if (!loading) {
        loading = fetch(indexUrl.href).then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        }).then(source => (data = source)).finally(() => { loading = null; });
      }
      return loading;
    }

    async function ensureBuckets() {
      if (buckets) return buckets;
      const source = await load();
      if (buckets) return buckets;
      const grouped = Object.fromEntries([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => [letter, []]));
      grouped["#"] = [];
      grouped.other = [];
      try {
        source.works.forEach((work) => grouped[bucketFor(work[0])].push(work));
        Object.values(grouped).forEach((items) => items.sort((a, b) => collator.compare(a[0], b[0])));
      } catch (error) {
        data = null;
        throw error;
      }
      buckets = grouped;
      return buckets;
    }

    function row(work, number) {
      const place = data.places[work[5]];
      const locationLabel = place[2].replace(" › ", " · ");
      const [group, form] = place[2].split(" › ");
      const youtube = work[1] === 0 ? `https://www.youtube.com/results?search_query=${encodeURIComponent(work[0]).replace(/%20/g, "+")}` : work[1];
      const favourite = window.abpFavourites?.buttonHTML({
        id: work[6], title: work[0], category: place[3] || String(place[1]), group,
        language: data.langs[work[2]], form: data.forms[work[3]], tier: work[4],
        location: place[0], youtube,
      }) || "";
      return `<li><a data-work-location="${esc(place[0])}" href="${esc(catalogueHref(place[0], siteRoot))}">` +
        `<span class="abp-directory__number" aria-hidden="true">${number}</span>` +
        `<span><b class="abp-work-title">${esc(work[0])}</b>` +
        `<small>${esc(locationLabel)} · ${esc(t("category"))} ${esc(place[1])}</small></span></a>${favourite}</li>`;
    }

    function updateStatus() {
      if (!ownsRoute()) return;
      if (selectionState === "loading") { status.textContent = t("loading"); return; }
      if (selectionState === "error") { status.textContent = t("errorIndex"); return; }
      if (!selected) {
        status.textContent = t("chooseLetter");
        return;
      }
      const label = selected === "other" ? t("other") : selected;
      status.textContent = hits.length
        ? `${label}: ${hits.length.toLocaleString()} ${t("works")} · ${shown.toLocaleString()} ${t("shown")}`
        : `${label}: ${t("noWorks")}`;
      more.textContent = `${t("showMore")} (${Math.max(0, hits.length - shown).toLocaleString()})`;
    }

    function renderMore() {
      if (!ownsRoute() || selectionState !== "ready") return;
      const next = hits.slice(shown, shown + BATCH());
      results.insertAdjacentHTML("beforeend", next.map((work, index) => row(work, shown + index + 1)).join(""));
      window.abpFavourites?.paintButtons(results);
      shown += next.length;
      more.hidden = shown >= hits.length;
      if (window.abpI18n) window.abpI18n.translate(results);
      updateStatus();
    }

    async function select(letter, pushHistory = true) {
      if (!ownsRoute() || !validLetters.has(letter)) return;
      const run = ++generation;
      const current = () => ownsRoute() && generation === run;
      selected = letter;
      selectionState = "loading";
      hits = [];
      buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.letter === letter)));
      results.innerHTML = "";
      more.hidden = true;
      shown = 0;
      updateStatus();
      try {
        const grouped = await ensureBuckets();
        if (!current()) return;
        hits = grouped[letter];
        selectionState = "ready";
        renderMore();
      } catch (error) {
        if (!current()) return;
        hits = [];
        selectionState = "error";
        updateStatus();
        return;
      }
      if (pushHistory && current()) {
        const url = new URL(location.href);
        url.searchParams.set("letter", letter);
        if (url.href !== location.href) history.pushState({ abpLetter: letter }, "", url);
      }
    }

    buttons.forEach((button) => button.addEventListener("click", () => select(button.dataset.letter)));
    more.addEventListener("click", renderMore);
    window.addEventListener("popstate", () => {
      if (!ownsRoute()) return;
      const letter = new URLSearchParams(location.search).get("letter");
      if (letter && validLetters.has(letter)) select(letter, false);
      else {
        generation++;
        selected = null;
        selectionState = "idle";
        hits = [];
        shown = 0;
        results.innerHTML = "";
        more.hidden = true;
        buttons.forEach((button) => button.setAttribute("aria-pressed", "false"));
        updateStatus();
      }
    });
    document.addEventListener("abp-languagechange", updateStatus);

    const initial = new URLSearchParams(location.search).get("letter");
    if (initial && validLetters.has(initial)) select(initial, false);
    else updateStatus();
  }

  if (window.document$ && typeof window.document$.subscribe === "function") window.document$.subscribe(initDirectory);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initDirectory);
  else initDirectory();
})();
