(function () {
  "use strict";

  const script = document.currentScript;
  const moduleUrl = new URL("../assets/panchang/panchang-app.mjs", script.src).href;
  const siteRoot = new URL("../", script.src).href;

  async function initialize() {
    const roots = document.querySelectorAll("[data-panchang-view]:not([data-panchang-ready])");
    if (!roots.length) return;
    roots.forEach(root => {
      root.dataset.panchangReady = "loading";
      const monthSettings = root.querySelector("#monthly-calendar-location");
      const monthSettingsLink = root.querySelector('a[href="#monthly-calendar-location"]');
      if (monthSettings && monthSettingsLink) {
        monthSettingsLink.addEventListener("click", (event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          // Handle this same-document jump before Material's delegated routing can
          // treat its bare fragment as a new route and discard the selected date.
          event.preventDefault();
          event.stopPropagation();
          const target = new URL(window.location.href);
          target.hash = monthSettingsLink.hash;
          if (target.href !== window.location.href) {
            history.pushState(history.state, "", target);
          }
          monthSettings.focus({ preventScroll: true });
          monthSettings.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
        });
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
