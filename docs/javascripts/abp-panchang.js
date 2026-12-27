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
      // While calendar controls are unavailable, focus their visible group
      // rather than a disabled form control. The ordinary link stays usable
      // without scripts and still points at the original month anchor.
      const destination = target.disabled ? target.closest("[data-calendar-navigation]") || target : target;
      destination.focus({ preventScroll: true });
      destination.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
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

  // Bind only the boot message child, never the outer live region. The
  // calculation app later replaces its children with its own status and
  // retry controls, which must not be overwritten by a language switch.
  function bootText(node, key, fallback) {
    node.textContent = fallback;
    node.setAttribute("data-i18n", key);
    if (window.abpI18n?.setMessageText) window.abpI18n.setMessageText(node, key);
  }
  function bootNotice(status, key, fallback) {
    const message = document.createElement("span");
    message.dataset.panchangBootMessage = "";
    bootText(message, key, fallback);
    status.replaceChildren(message);
  }

  function showBootError(root, retryable) {
    root.dataset.panchangReady = "error";
    // An import or partial mount failure must not leave inert controls looking
    // usable. A successful retry installs handlers before enabling them.
    if (root.dataset.panchangView === "calendar") {
      root.querySelectorAll("[data-calendar-navigation] :is(button, select, input)").forEach(control => { control.disabled = true; });
    }
    const status = root.querySelector("[data-panchang-status]");
    if (!status) return;
    status.dataset.state = "error";
    bootNotice(status, "panchangBootError", "Panchanga calculation could not be loaded.");
    if (!retryable) return;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "abp-btn";
    bootText(retry, "panchangBootRetry", "Retry Panchang");
    retry.addEventListener("click", () => {
      if (!root.isConnected) return;
      const failedRoots = [...document.querySelectorAll('[data-panchang-ready="error"]')]
        .filter(view => view.querySelector("[data-panchang-status] button[data-panchang-boot-retry]"));
      for (const view of failedRoots) {
        view.dataset.panchangReady = "loading";
        const notice = view.querySelector("[data-panchang-status]");
        const ownedFocus = notice.contains(document.activeElement);
        bootNotice(notice, "panchangBootLoading", "Loading Panchang…");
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
      const bootStatus = root.querySelector("[data-panchang-status]");
      if (bootStatus) {
        if (root.dataset.panchangView === "converter") bootNotice(bootStatus, "panchangBootConverter", "Choose a date and conversion direction.");
        else if (root.dataset.panchangView === "calendar") bootNotice(bootStatus, "panchangBootLoading", "Loading Panchang…");
        else bootNotice(bootStatus, "panchangBootInitial", "Calculating today’s Panchang…");
      }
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
