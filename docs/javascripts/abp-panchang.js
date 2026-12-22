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

  // All views in a document share one import. A browser can memoize a failed
  // module URL (including static dependencies), so retry uses one bounded,
  // release-matched alternate UI graph generated during the site build.
  let appRequest;
  let retryUsed = false;
  function loadApp(retry = false) {
    if (retry && !retryUsed) {
      retryUsed = true;
      appRequest = import(new URL("./panchang-app.retry.mjs", moduleUrl).href);
    }
    return appRequest ??= import(moduleUrl);
  }

  function showBootError(root, retryable) {
    root.dataset.panchangReady = "error";
    const status = root.querySelector("[data-panchang-status]");
    if (!status) return;
    status.dataset.state = "error";
    status.textContent = "Panchanga calculation could not be loaded.";
    if (!retryable) return;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "abp-btn";
    retry.textContent = "Retry Panchang";
    retry.addEventListener("click", () => {
      if (!root.isConnected) return;
      const failedRoots = [...document.querySelectorAll('[data-panchang-ready="error"]')]
        .filter(view => view.querySelector("[data-panchang-status] button[data-panchang-boot-retry]"));
      for (const view of failedRoots) {
        view.dataset.panchangReady = "loading";
        const notice = view.querySelector("[data-panchang-status]");
        const ownedFocus = notice.contains(document.activeElement);
        notice.textContent = "Loading Panchang…";
        notice.dataset.state = "loading";
        if (ownedFocus) {
          notice.tabIndex = -1;
          notice.focus({ preventScroll: true });
        }
      }
      initializeViews(failedRoots, loadApp(true));
    }, { once: true });
    retry.dataset.panchangBootRetry = "";
    status.append(" ", retry);
  }

  async function initializeViews(roots, request) {
    let app;
    try { app = await request; }
    catch (error) {
      console.error("Panchang failed to load", error);
      roots.filter(root => root.isConnected).forEach(root => showBootError(root, !retryUsed));
      return;
    }
    for (const root of roots) {
      if (!root.isConnected) continue;
      try {
        app.initializePanchang(root, { siteRoot });
      } catch (error) {
        // A mount exception can occur after listeners have been registered;
        // do not blindly install a second copy of them on this same root.
        console.error("Panchang failed to initialize", error);
        showBootError(root, false);
      }
    }
  }

  function initialize() {
    const roots = [...document.querySelectorAll("[data-panchang-view]:not([data-panchang-ready])")];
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
    initializeViews(roots, loadApp());
  }

  if (window.document$?.subscribe) window.document$.subscribe(initialize);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
