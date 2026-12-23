// SPDX-License-Identifier: AGPL-3.0-or-later
(function () {
  "use strict";
  if (!window.Worker || window.hdcEphemerisWarmup || document.querySelector('[data-ephemeris-ready="ready"]')) return;
  const script = document.currentScript;
  if (!script) return;
  const workerUrl = new URL("./ephemeris-worker.mjs", script.src);
  const route = new URL("../../tools/indian-ephemeris/", script.src).pathname;
  if (location.pathname !== route && location.pathname !== route + "index.html") return;
  let worker;
  try { worker = new Worker(workerUrl, { type: "module" }); } catch (_) { return; }
  const release = () => {
    clearTimeout(timer);
    window.removeEventListener("pagehide", discard);
    worker?.removeEventListener("error", discard);
    if (window.hdcEphemerisWarmup === handoff) delete window.hdcEphemerisWarmup;
  };
  function discard() {
    release();
    worker?.terminate();
    worker = null;
  }
  const handoff = {
    discard,
    take() {
      if (location.pathname !== route && location.pathname !== route + "index.html") { discard(); return null; }
      const sameWorker = worker;
      release();
      worker = null;
      return sameWorker;
    },
  };
  const timer = setTimeout(discard, 60000);
  window.hdcEphemerisWarmup = handoff;
  window.addEventListener("pagehide", discard, { once: true });
  worker.addEventListener("error", discard, { once: true });
  worker.postMessage({ type: "warmup" });
})();
