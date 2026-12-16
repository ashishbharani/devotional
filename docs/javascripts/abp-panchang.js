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
      const monthSettingsLink = root.querySelector("a[data-monthly-settings-jump]");
      if (monthSettings && monthSettingsLink) {
        // A native link still works without JS. With JS, use a local command
        // rather than an anchor that Material can route as a separate page.
        const jump = document.createElement("button");
        jump.type = "button";
        jump.className = monthSettingsLink.className;
        jump.textContent = monthSettingsLink.textContent;
        jump.setAttribute("aria-controls", monthSettings.id);
        jump.addEventListener("click", () => {
          const target = new URL(window.location.href);
          target.hash = monthSettings.id;
          if (target.href !== window.location.href) {
            history.pushState(history.state, "", target);
          }
          monthSettings.focus({ preventScroll: true });
          monthSettings.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
        });
        monthSettingsLink.replaceWith(jump);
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
