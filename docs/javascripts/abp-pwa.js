/* One install state machine for the existing header/menu controls and scoped SW. */
(() => {
  "use strict";
  const root = window.abpSiteRoot;
  const t = key => window.abpI18n ? window.abpI18n.t(key) : key;
  const mode = window.matchMedia("(display-mode: standalone)");
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let installEvent = null, busy = false, installed = false, awaitingInstall = false, message = "";
  const standalone = () => installed || mode.matches || navigator.standalone === true;
  const controls = () => [...document.querySelectorAll("[data-install-app]")];
  function render() {
    const state = standalone() ? "installed" : busy ? "prompting" : awaitingInstall ? "requested" : installEvent ? "ready" : isIOS ? "ios" : "unavailable";
    const disabled = !["ready","ios"].includes(state);
    controls().forEach(control => {
      control.hidden = state === "installed";
      control.disabled = disabled;
      control.dataset.installState = state;
      control.setAttribute("aria-disabled", String(disabled));
      // The template names this control from the actual localized caption and
      // the fixed brand. State changes must not overwrite that accessible name
      // or the central interface translation's caption and tooltip.
    });
    const hint = message || (state === "ios" ? "In Safari, use Share, then Add to Home Screen. Select Install App for instructions." :
      state === "ready" ? "Install Divine Hindu Cosmos using this browser's installation prompt." :
      state === "installed" ? "Divine Hindu Cosmos is installed." :
      "Installation is not available here yet. Use your browser's Install or Add to Home Screen menu where supported.");
    // These state messages are authored English, not translated UI keys.
    // Mark before mutating the live region so speech uses the source language.
    const englishHint = node => {
      node.setAttribute("lang", "en");
      node.setAttribute("translate", "no");
      node.textContent = hint;
    };
    document.querySelectorAll("[data-install-guidance]").forEach(englishHint);
    const announce = document.getElementById("hdc-install-announcement");
    if (announce) englishHint(announce);
    const menu = document.querySelector(".hdc-mobile-install");
    if (menu) menu.hidden = state === "installed";
  }
  function showIOSHelp(opener) {
    if (document.querySelector(".hdc-install-help")) return;
    const dialog = document.createElement("dialog");
    dialog.className = "hdc-install-help";
    dialog.setAttribute("aria-labelledby", "hdc-install-help-title");
    const title = document.createElement("h2");
    title.id = "hdc-install-help-title"; title.lang = "en"; title.translate = false;
    title.textContent = "Install Divine Hindu Cosmos App";
    const text = document.createElement("p");
    text.lang = "en"; text.translate = false;
    text.textContent = "Open this website in Safari. Tap Share (the square with an upward arrow), choose Add to Home Screen, then Add. If you cannot find that option, check your browser's Share menu. This website cannot display a native installation prompt on iPhone or iPad.";
    const close = document.createElement("button");
    close.type = "button"; close.textContent = t("done");
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => { dialog.remove(); opener?.focus(); });
    dialog.append(title, text, close);
    document.body.appendChild(dialog);
    dialog.showModal();
  }
  async function install(control) {
    if (standalone() || busy || control.disabled) return;
    if (isIOS && !installEvent) { showIOSHelp(control); return; }
    if (!installEvent) return;
    const prompt = installEvent;
    installEvent = null; busy = true; message = "Waiting for your browser's installation choice."; render();
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      awaitingInstall = choice.outcome === "accepted";
      message = awaitingInstall ? "Installation requested. Complete your browser's steps." :
        "Installation dismissed. You can try again if your browser offers installation.";
    } catch {
      message = "The installation prompt could not be opened. Try your browser's Install or Add to Home Screen menu.";
    } finally { busy = false; render(); }
  }
  document.addEventListener("click", event => {
    const control = event.target.closest("[data-install-app]");
    if (control) install(control);
  });
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault(); installEvent = event; awaitingInstall = false; message = ""; render();
  });
  window.addEventListener("appinstalled", () => {
    installed = true; installEvent = null; awaitingInstall = false; message = ""; render();
  });
  mode.addEventListener("change", render);
  document.addEventListener("abp-languagechange", render);
  // Keep a direct-open Reader document on its own markup until the visitor
  // chooses to reload. An instant chapter swap must not silently introduce
  // new-release content into this old document. This is not asset pinning.
  const readerRelease = document.querySelector('meta[name="hdc-reader-release"]')?.content;
  if (/^[0-9a-f]{12}$/.test(readerRelease) && "serviceWorker" in navigator && window.MessageChannel) {
    const serviceWorker = navigator.serviceWorker;
    let stale = false, notice, status, refresh, sequence = 0;
    const readerRoute = url => url.origin === root.origin &&
      url.pathname.startsWith(new URL("reader/", root).pathname);
    function renderReaderUpdate() {
      const active = readerRoute(new URL(location.href));
      if (!active) { if (notice) notice.hidden = true; return; }
      if (!notice && stale) {
        const article = document.querySelector("article.md-content__inner, main");
        if (!article) return;
        notice = document.createElement("aside");
        notice.className = "hdc-reader-update";
        notice.setAttribute("aria-label", "Sacred Reader update");
        status = document.createElement("p");
        status.id = "hdc-reader-update-status";
        status.setAttribute("role", "status");
        notice.setAttribute("aria-describedby", status.id);
        refresh = document.createElement("button");
        refresh.className = "md-button";
        refresh.setAttribute("aria-describedby", status.id);
        refresh.type = "button";
        refresh.textContent = "Reload Sacred Reader";
        refresh.addEventListener("click", () => {
          if (navigator.onLine && stale) location.reload();
        });
        notice.append(status, refresh);
        article.prepend(notice);
      }
      if (!notice) return;
      const article = document.querySelector("article.md-content__inner, main");
      if (!notice.isConnected && article) article.prepend(notice);
      notice.hidden = !stale;
      refresh.disabled = !navigator.onLine;
      status.textContent = navigator.onLine
        ? "A different Reader version is active. Reload when you’re ready to open another chapter."
        : "This chapter is still available. Reconnect before reloading Sacred Reader.";
    }
    function checkReaderVersion() {
      const current = serviceWorker.controller, request = ++sequence;
      if (!current) return;
      const channel = new MessageChannel();
      const finish = data => {
        clearTimeout(timeout);
        channel.port1.close();
        if (request !== sequence || serviceWorker.controller !== current) return;
        if (data?.type === "hdc-reader-version" && /^[0-9a-f]{12}$/.test(data.version)) {
          stale = data.version !== readerRelease;
        }
        renderReaderUpdate();
      };
      const timeout = setTimeout(finish, 1500);
      channel.port1.onmessage = event => finish(event.data);
      try { current.postMessage({ type: "hdc-reader-version" }, [channel.port2]); }
      catch (_) { finish(); }
    }
    serviceWorker.addEventListener("controllerchange", checkReaderVersion);
    window.addEventListener("pageshow", checkReaderVersion);
    window.addEventListener("online", renderReaderUpdate);
    window.addEventListener("offline", renderReaderUpdate);
    window.addEventListener("click", event => {
      if (!stale || !readerRoute(new URL(location.href)) ||
          event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const from = new URL(location.href), to = new URL(link.href);
      if (!readerRoute(to) || (from.pathname === to.pathname && from.search === to.search)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      renderReaderUpdate();
      if (notice?.isConnected && !notice.hidden) {
        // Only move focus for a deliberate navigation we just blocked,
        // never when a background release arrives while someone is reading.
        const destination = refresh.disabled ? notice : refresh;
        if (destination === notice) notice.tabIndex = -1;
        destination.focus({preventScroll: true});
        notice.scrollIntoView({block: "center", behavior: "instant"});
      }
    }, true);
    if (window.document$?.subscribe) window.document$.subscribe(renderReaderUpdate);
    checkReaderVersion();
  }
  if ("serviceWorker" in navigator) window.addEventListener("load", () => {
    navigator.serviceWorker.register(new URL("sw.js", root), { scope: root.pathname }).catch(error => console.warn("Divine Hindu Cosmos offline support could not start", error));
  }, { once: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();
  if (window.document$?.subscribe) window.document$.subscribe(render);
})();
