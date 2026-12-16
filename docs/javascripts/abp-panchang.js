(function () {
  "use strict";

  const script = document.currentScript;
  const moduleUrl = new URL("../assets/panchang/panchang-app.mjs", script.src).href;
  const siteRoot = new URL("../", script.src).href;

  function enhanceMonthlyJump(root, selector, targetId) {
    const link = root.querySelector(selector);
    const target = root.querySelector("#" + targetId);
    if (!link || !target) return;
    // Keep native links without scripts. With scripts this is a local view
    // command, so the dated URL, page history, and computed grid stay intact.
    const button = document.createElement("button");
    button.type = "button";
    button.className = link.className;
    button.textContent = link.textContent;
    button.setAttribute("aria-controls", target.id);
    button.addEventListener("click", () => {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    });
    link.replaceWith(button);
  }

  async function initialize() {
    const roots = document.querySelectorAll("[data-panchang-view]:not([data-panchang-ready])");
    if (!roots.length) return;
    roots.forEach(root => {
      root.dataset.panchangReady = "loading";
      if (root.dataset.panchangView === "calendar") {
        enhanceMonthlyJump(root, "a[data-monthly-settings-jump]", "monthly-calendar-location");
        enhanceMonthlyJump(root, "a[data-monthly-dates-jump]", "abp-calendar-month");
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
