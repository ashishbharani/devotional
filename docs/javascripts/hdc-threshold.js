/* A silent, one-pass opening scene, with pause and replay controls. */
(() => {
  "use strict";
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let activeRoot, dispose = () => {};
  const mount = () => {
    const root = document.querySelector("[data-hdc-threshold]");
    if (root === activeRoot) return;
    dispose();
    activeRoot = root;
    const button = root?.querySelector("[data-hdc-motion]");
    if (!button) return;
    const controller = new AbortController();
    const opts = {signal: controller.signal};
    let inView = false, openingPending = true;
    const allowed = () => !media.matches && !navigator.connection?.saveData &&
      !document.documentElement.classList.contains("abp-still");
    const setPlaying = (playing) => {
      root.toggleAttribute("data-hdc-cinematic", playing);
      button.setAttribute("aria-pressed", String(playing));
    };
    const sync = () => {
      const eligible = allowed();
      const visible = inView && !document.hidden;
      root.toggleAttribute("data-hdc-paused", !visible);
      button.hidden = !eligible;
      if (!eligible) {
        openingPending = false;
        setPlaying(false);
      } else if (openingPending && visible) {
        openingPending = false;
        setPlaying(true);
      }
    };
    const startOrStop = () => {
      openingPending = false;
      if (allowed()) setPlaying(!root.hasAttribute("data-hdc-cinematic"));
    };
    const view = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); });
    view.observe(root);
    const preferences = new MutationObserver(sync);
    preferences.observe(document.documentElement, {attributes:true, attributeFilter:["class"]});
    addEventListener("pagehide", () => { openingPending = false; setPlaying(false); }, opts);
    document.addEventListener("visibilitychange", sync, opts);
    media.addEventListener("change", sync, opts);
    navigator.connection?.addEventListener("change", sync, opts);
    button.addEventListener("click", startOrStop, opts);
    root.addEventListener("animationend", (event) => {
      if (event.animationName === "hdc-threshold-drift") setPlaying(false);
    }, opts);
    dispose = () => { controller.abort(); view.disconnect(); preferences.disconnect(); };
    sync();
  };
  if (typeof document$ !== "undefined") document$.subscribe(mount);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else mount();
})();
