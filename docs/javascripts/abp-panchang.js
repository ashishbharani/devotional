(function () {
  "use strict";

  const script = document.currentScript;
  const moduleUrl = new URL("../assets/panchang/panchang-app.mjs", script.src).href;
  const siteRoot = new URL("../", script.src).href;

  const monthHistoryKey = "dhc.monthCalendarSettings.v1";
  let monthHistoryRelease;
  let monthHistorySequence = 0;

  function enhanceMonthlySettings(root, link, heading) {
    // Drop the preceding calendar's listener on a true route transition.
    monthHistoryRelease?.();
    let pair;
    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = link.className;
    jump.textContent = link.textContent;
    jump.setAttribute("aria-controls", heading.id);

    const nativeEntryKey = () => window.navigation?.currentEntry?.key;
    const stateFor = (token, side) => ({
      ...history.state,
      [monthHistoryKey]: { token, side }
    });
    const focusSettings = () => {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
    };
    const onPop = (event) => {
      if (!root.isConnected) {
        window.removeEventListener("popstate", onPop, true);
        return;
      }
      if (!pair) return;
      const href = window.location.href;
      const side = href === pair.gridHref ? "grid" : (href === pair.settingsHref ? "settings" : null);
      const expectedKey = side === "grid" ? pair.gridKey : pair.settingsKey;
      const key = nativeEntryKey();
      const marker = event.state?.[monthHistoryKey];
      // Material periodically replaces history.state with viewport offsets; the
      // native NavigationHistoryEntry slot key survives those replacements.
      // Older engines fall back to the exact connected complementary pair if
      // its namespaced state marker was overwritten by those scroll offsets.
      const sameEntry = expectedKey ? expectedKey === key : (
        !marker || (marker.token === pair.token && marker.side === side)
      );
      if (!side || side === pair.side || !sameEntry) {
        pair = null;
        return;
      }
      // Only this connected calendar's exact, marked two-entry pair is local.
      // Let Material handle every other Back/Forward destination normally.
      event.stopImmediatePropagation();
      pair.side = side;
      const restoring = pair;
      window.setTimeout(() => {
        if (pair !== restoring || pair.side !== side || !root.isConnected || window.location.href !== href) return;
        if (side === "settings") focusSettings();
        else {
          jump.focus({ preventScroll: true });
          window.scrollTo({ left: pair.left, top: pair.top, behavior: "instant" });
        }
      }, 0);
    };
    window.addEventListener("popstate", onPop, true);
    monthHistoryRelease = () => window.removeEventListener("popstate", onPop, true);
    jump.addEventListener("click", () => {
      const gridHref = window.location.href;
      const target = new URL(gridHref);
      target.hash = heading.id;
      if (target.href !== gridHref) {
        const token = window.crypto?.randomUUID?.() ?? `month-${Date.now()}-${++monthHistorySequence}`;
        pair = { token, gridHref, settingsHref: target.href, gridKey: nativeEntryKey(),
                 side: "settings", left: window.scrollX, top: window.scrollY };
        history.replaceState(stateFor(token, "grid"), "");
        history.pushState(stateFor(token, "settings"), "", target);
        pair.settingsKey = nativeEntryKey();
      }
      focusSettings();
    });
    link.replaceWith(jump);
  }

  async function initialize() {
    const roots = document.querySelectorAll("[data-panchang-view]:not([data-panchang-ready])");
    if (!roots.length) return;
    roots.forEach(root => {
      root.dataset.panchangReady = "loading";
      const monthSettings = root.querySelector("#monthly-calendar-location");
      const monthSettingsLink = root.querySelector("a[data-monthly-settings-jump]");
      if (monthSettings && monthSettingsLink) {
        enhanceMonthlySettings(root, monthSettingsLink, monthSettings);
      }
      const changeCity = root.querySelector("[data-panchang-change-city]");
      const settings = root.querySelector("[data-hdc-panchang-settings]");
      const field = settings?.querySelector("[data-panchang-location]");
      if (changeCity && field) {
        changeCity.addEventListener("click", () => {
          settings.open = true;
          field.focus();
        });
        changeCity.hidden = false;
      }
    });
    try {
      const app = await import(moduleUrl);
      roots.forEach((root) => app.initializePanchang(root, { siteRoot }));
    } catch (error) {
      console.error("Panchang failed to initialize", error);
      roots.forEach((root) => {
        root.dataset.panchangReady = "error";
        const status = root.querySelector("[data-panchang-status]");
        if (status) {
          status.textContent = "Panchanga calculation could not be loaded. Please refresh and try again.";
          const retry = document.createElement("button");
          retry.type = "button";
          retry.className = "abp-btn";
          retry.textContent = "Retry";
          retry.addEventListener("click", () => location.reload(), { once: true });
          status.append(" ", retry);
        }
      });
    }
  }

  if (window.document$?.subscribe) window.document$.subscribe(initialize);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
