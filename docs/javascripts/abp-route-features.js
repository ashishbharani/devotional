/* Load local route features only where their controls exist. */
(() => {
  "use strict";
  const base = document.currentScript?.src;
  if (!base) return;
  const features = [
    ["abp-ask-library.js", "[data-ask-library]"],
    ["abp-directory.js", ".abp-directory"],
    ["abp-gita-picker.js", "[data-gita-picker]"],
    ["abp-japa.js", "#abp-japa"],
    ["abp-daily.js", ".hdc-daily"],
  ].map(([name, selector]) => ({name, selector, url: new URL(name, base).href,
    loaded: false, pending: null, failed: new WeakSet(), directFailed: false}));
  let initial = true;
  function clearNotice(root) { root?.querySelector("[data-route-feature-error]")?.remove(); }
  function failure(feature) {
    const root = document.querySelector(feature.selector);
    if (!root || feature.failed.has(root)) return;
    feature.failed.add(root);
    const notice = document.createElement("p");
    notice.dataset.routeFeatureError = "";
    notice.setAttribute("role", "status");
    notice.append("These controls could not load. ");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Retry loading controls";
    retry.addEventListener("click", () => {
      feature.failed.delete(root);
      clearNotice(root);
      scan();
    }, {once: true});
    notice.append(retry);
    root.append(notice);
  }
  function handleScript(event) {
    const script = event.target;
    if (script?.tagName !== "SCRIPT") return;
    const feature = features.find(item => item.url === script.src);
    if (!feature) return;
    if (event.type === "load") {
      feature.loaded = true;
      feature.pending = null;
      clearNotice(document.querySelector(feature.selector));
    } else {
      if (feature.pending === script) { feature.pending = null; script.remove(); }
      else feature.directFailed = true;
      failure(feature);
    }
  }
  document.addEventListener("load", handleScript, true);
  document.addEventListener("error", handleScript, true);
  function scan() {
    if (document.readyState === "loading") return;
    if (initial) {
      initial = false;
      // Parser-direct scripts on the initial feature page have already run.
      for (const feature of features) {
        if (!feature.directFailed && [...document.scripts].some(script => script.src === feature.url)) feature.loaded = true;
      }
    }
    for (const feature of features) {
      const root = document.querySelector(feature.selector);
      if (!root) continue;
      if (feature.loaded) { clearNotice(root); continue; }
      if (feature.pending || feature.failed.has(root)) continue;
      const script = document.createElement("script");
      script.src = feature.url;
      feature.pending = script;
      document.head.append(script);
    }
  }
  document.addEventListener("DOMContentLoaded", scan, {once: true});
  window.addEventListener("pageshow", scan);
  window.document$?.subscribe?.(scan);
  scan();
})();
