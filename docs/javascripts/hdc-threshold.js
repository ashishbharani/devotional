/* A silent, one-pass opening scene, with pause and replay controls. */
(() => {
  "use strict";
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const seenKey = "hdc-opening-seen-v1";
  let seen = false, activeRoot, dispose = () => {};
  try { seen = sessionStorage.getItem(seenKey) === "1"; } catch {}
  const rememberOpening = () => {
    seen = true;
    try { sessionStorage.setItem(seenKey, "1"); } catch {}
  };
  const mount = () => {
    const root = document.querySelector("[data-hdc-threshold]");
    if (root === activeRoot) return;
    dispose();
    activeRoot = root;
    const button = root?.querySelector("[data-hdc-motion]");
    const label = button?.querySelector("[data-hdc-motion-label]");
    if (!label) return;
    const controller = new AbortController();
    const opts = {signal: controller.signal};
    const art = root.querySelector(".udhc-hero-art img");
    const paths = root.querySelector(".hdc-threshold__paths a[href]");
    let inView = false, painted = false, state = "idle", openingPending = !seen;
    let firstFrame, secondFrame;
    // Give the browser an initial paint with usable native links before spending
    // any of the frame budget on scenery. Failed artwork leaves a usable scene.
    const afterPaint = () => {
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => { painted = true; sync(); });
      });
    };
    const allowed = () => !media.matches && !navigator.connection?.saveData &&
      !document.documentElement.classList.contains("abp-still");
    const setState = (next) => {
      state = next;
      root.toggleAttribute("data-hdc-cinematic", state !== "idle");
      root.toggleAttribute("data-hdc-paused", state === "paused" || !inView || document.hidden);
      button.dataset.motionState = state;
      label.textContent = state === "playing" ? "Pause scene" : state === "paused" ? "Resume scene" : "Replay scene";
    };
    const sync = () => {
      const eligible = allowed();
      const visible = inView && !document.hidden;
      button.hidden = !eligible;
      if (!eligible) {
        openingPending = false;
        setState("idle");
      } else if (openingPending && visible && painted && paths?.getClientRects().length && art?.naturalWidth) {
        openingPending = false;
        rememberOpening();
        setState("playing");
      } else setState(state);
    };
    const startOrStop = () => {
      openingPending = false;
      if (!allowed()) return;
      rememberOpening();
      setState(state === "playing" ? "paused" : "playing");
    };
    const view = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); });
    view.observe(root);
    const preferences = new MutationObserver(sync);
    preferences.observe(document.documentElement, {attributes:true, attributeFilter:["class"]});
    addEventListener("pagehide", () => { openingPending = false; setState("idle"); }, opts);
    document.addEventListener("visibilitychange", sync, opts);
    media.addEventListener("change", sync, opts);
    navigator.connection?.addEventListener("change", sync, opts);
    button.addEventListener("click", startOrStop, opts);
    root.addEventListener("animationend", (event) => {
      if (state !== "idle" && (
        (event.target === art && event.animationName === "hdc-threshold-drift") ||
        (event.target === root && event.pseudoElement === "::after" && event.animationName === "hdc-threshold-phone-light")
      )) setState("idle");
    }, opts);
    if (!art?.complete) art?.addEventListener("load", sync, {...opts, once:true});
    dispose = () => {
      controller.abort();
      view.disconnect();
      preferences.disconnect();
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
    afterPaint();
    sync();
  };
  if (typeof document$ !== "undefined") document$.subscribe(mount);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else mount();
})();
