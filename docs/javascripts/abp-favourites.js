/* Canonical-ID favourites: IndexedDB guest/cache storage plus optional Firestore sync. */
(() => {
  "use strict";

  const DB_NAME = "udhc-favourites";
  const DB_VERSION = 1;
  const GUEST = "guest";
  const LAST_SCOPE = window.abpFirebase.accountScopeKey || "udhc-last-favourite-scope";
  const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]
  ));
  const t = (key) => window.abpI18n ? window.abpI18n.t(key) : key;
  // Every asynchronous read, render and provider submission belongs to one
  // verified session, not merely to a UID (which can sign out and back in).
  let session = null;
  let active = new Map();
  let review = new Map();
  let scopeReady = false;
  let dbPromise = null;
  let localTail = Promise.resolve();
  const syncLanes = new Map();
  // Notify same-origin tabs that the local database changed, without
  // broadcasting an account identity or any favourite data.
  let channel = null;
  try {
    if (typeof BroadcastChannel === "function") channel = new BroadcastChannel("udhc-favourites-change");
  } catch (_) { /* cross-tab notifications are optional */ }
  channel?.addEventListener("message", () => {
    if (session) loadActive(session).catch(() => {});
  });
  const announceLocalChange = () => channel?.postMessage(true);
  const isCurrent = token => session === token;
  const isAccount = token => token?.owner !== GUEST && !!token?.owner;
  const local = job => {
    const next = localTail.catch(() => {}).then(job);
    localTail = next;
    return next;
  };

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        const favourites = db.createObjectStore("favourites", { keyPath: "key" });
        favourites.createIndex("scope", "scope", { unique: false });
        const pending = db.createObjectStore("pending", { keyPath: "key" });
        pending.createIndex("scope", "scope", { unique: false });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }

  const keyFor = (owner, id) => `${owner}:${id}`;
  const saved = (owner, record) => ({ ...record, scope: owner, key: keyFor(owner, record.id) });
  const operationFor = (owner, operation) => ({
    ...operation, scope: owner, key: keyFor(owner, operation.id),
    revision: Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join(""),
  });
  const trusted = operation => operation.action === "delete" || !!operation.revision;

  // Snapshot and update the local membership and outbox together. Requests
  // that inspect existing keys and issue writes run inside the same readwrite
  // transaction, including across tabs. Never clear a whole pending scope.
  async function transaction(owner, mode, job, includeGuest = false, guard = null) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      if (guard && !isCurrent(guard)) { resolve(null); return; }
      const tx = db.transaction(["favourites", "pending"], mode);
      if (guard) guard.transactions.add(tx);
      const favourites = tx.objectStore("favourites");
      const pending = tx.objectStore("pending");
      const requests = [
        favourites.index("scope").getAll(owner),
        pending.index("scope").getAll(owner),
        ...(includeGuest ? [favourites.index("scope").getAll(GUEST)] : []),
      ];
      let remaining = requests.length, result, failure;
      requests.forEach(request => {
        request.onsuccess = () => {
          if (--remaining) return;
          if (guard && !isCurrent(guard)) { tx.abort(); return; }
          try {
            const [records, operations, guest = []] = requests.map(item => item.result);
            result = job({ favourites, pending, records, operations, guest });
          } catch (error) { failure = error; tx.abort(); }
        };
      });
      const finish = () => guard?.transactions.delete(tx);
      tx.oncomplete = () => { finish(); resolve(result); };
      tx.onerror = () => {};
      tx.onabort = () => {
        finish();
        if (guard && !isCurrent(guard)) resolve(null);
        else reject(failure || tx.error || Error("Favourite storage transaction aborted"));
      };
    });
  }

  function view(records, operations) {
    const list = new Map(records.map(record => [record.id, cleanRecord(record)]));
    const uncertain = new Map();
    for (const operation of operations) {
      if (operation.action === "delete") list.delete(operation.id);
      else if (trusted(operation)) list.set(operation.id, cleanRecord(operation.record));
      else {
        // Old versions enqueued entire caches after failed reads. These sets
        // cannot be distinguished from real pending clicks. Preserve and offer
        // explicit recovery instead of resurrecting deleted remote records.
        list.delete(operation.id);
        uncertain.set(operation.id, cleanRecord(operation.record));
      }
    }
    return { list, uncertain };
  }

  function applyView(token, snapshot) {
    if (!snapshot || !isCurrent(token)) return;
    active = snapshot.list;
    review = snapshot.uncertain;
    scopeReady = true;
    changed();
    renderPage();
  }

  async function loadActive(token) {
    return local(async () => {
      if (!isCurrent(token)) return;
      const snapshot = await transaction(token.owner, "readonly",
        ({ records, operations }) => view(records, operations), false, token);
      applyView(token, snapshot);
    });
  }

  function network(token, task) {
    const previous = syncLanes.get(token.owner) || Promise.resolve();
    const run = () => isCurrent(token) ? task() : undefined;
    const next = previous.catch(() => {}).then(() => navigator.locks?.request
      ? navigator.locks.request("udhc-favourites-sync:" + token.owner, run) : run());
    syncLanes.set(token.owner, next);
    next.finally(() => {
      if (syncLanes.get(token.owner) === next) syncLanes.delete(token.owner);
    }).catch(() => {});
    return next;
  }

  function cleanRecord(record) {
    return {
      id: String(record.id || ""), title: String(record.title || ""),
      category: String(record.category || ""), group: String(record.group || ""),
      language: String(record.language || ""), form: String(record.form || ""),
      tier: String(record.tier || ""), location: String(record.location || ""),
      youtube: String(record.youtube || ""), savedAt: Number(record.savedAt || Date.now()),
    };
  }

  function buttonHTML(record) {
    const fields = ["id", "title", "category", "group", "language", "form", "tier", "location", "youtube"];
    const attrs = fields.map((field) => ` data-${field === "id" ? "work-id" : field}="${esc(record[field])}"`).join("");
    return `<button type="button" class="abp-favourite"${attrs} aria-pressed="false" aria-label="${esc(t("addFavourite"))}"><span aria-hidden="true">♡</span></button>`;
  }

  function recordFromButton(button) {
    const row = button.closest("tr");
    const table = button.closest("table");
    const link = row?.querySelector("th.w a") || button.closest("li")?.querySelector("a[data-work-location]");
    const cell = (name) => row?.querySelector(`.${name}`)?.textContent.trim() || "";
    return cleanRecord({
      id: button.dataset.workId,
      title: button.dataset.title || row?.querySelector(".abp-work-title")?.textContent.trim() || "",
      category: button.dataset.category || table?.dataset.category || "",
      group: button.dataset.group || table?.dataset.group || "",
      language: button.dataset.language || cell("lang"),
      form: button.dataset.form || table?.dataset.form || cell("form"),
      tier: button.dataset.tier || cell("tier"),
      location: button.dataset.location || link?.dataset.workLocation || "",
      youtube: button.dataset.youtube || link?.href || "",
    });
  }

  function paintButtons(root = document) {
    root.querySelectorAll(".abp-favourite[data-work-id]").forEach((button) => {
      const saved = active.has(button.dataset.workId);
      button.disabled = !scopeReady;
      button.setAttribute("aria-pressed", String(saved));
      button.setAttribute("aria-label", t(saved ? "removeFavourite" : "addFavourite"));
      button.title = t(saved ? "removeFavourite" : "addFavourite");
      button.querySelector("span").textContent = saved ? "♥" : "♡";
    });
  }

  function changed() {
    paintButtons();
    document.dispatchEvent(new CustomEvent("abp-favouriteschange", { detail: { count: active.size } }));
  }

  async function toggle(record) {
    const token = session;
    if (!scopeReady || !token || !record.id) return;
    const owner = token.owner;
    await local(async () => {
      // A click already made for this account remains a local intent even if
      // sign-out occurs while IndexedDB opens. It never targets a new account.
      const snapshot = await transaction(owner, "readwrite", ({ favourites, pending, records, operations }) => {
        const current = view(records, operations);
        const key = keyFor(owner, record.id);
        const removing = current.list.has(record.id);
        const next = removing ? { id: record.id, action: "delete" }
          : { id: record.id, action: "set", record: cleanRecord({ ...record, savedAt: Date.now() }) };
        if (removing) { favourites.delete(key); current.list.delete(record.id); }
        else { favourites.put(saved(owner, next.record)); current.list.set(record.id, next.record); }
        if (isAccount(token)) pending.put(operationFor(owner, next));
        current.uncertain.delete(record.id);
        return current;
      });
      applyView(token, snapshot);
      announceLocalChange();
    });
    if (isAccount(token) && isCurrent(token) && navigator.onLine) scheduleSync(token);
  }

  function scheduleSync(token, refresh = false) {
    if (!isAccount(token) || !isCurrent(token)) return;
    network(token, async () => {
      if (refresh || !token.reconciled) {
        await reconcile(token);
      }
      if (token.reconciled) await flush(token);
    }).catch(() => {});
  }

  async function flush(token) {
    const owner = token.owner;
    while (isCurrent(token) && navigator.onLine) {
      const operations = await transaction(owner, "readonly", ({ operations }) => operations.filter(trusted), false, token);
      if (!isCurrent(token) || !operations?.length) return;
      await window.abpFirebase.writeFavourites(owner, operations, () => isCurrent(token));
      // A revision identifies the exact acknowledged operation. Keep a newer
      // click replacing the same key (or any newly added key) in the outbox.
      // Legacy deletes without revisions are safe only if still the same.
      await local(() => transaction(owner, "readwrite", ({ pending, operations: current }) => {
        const acknowledged = new Map(operations.map(op => [op.key, op]));
        current.forEach(op => {
          const sent = acknowledged.get(op.key);
          if (sent && op.revision === sent.revision && op.action === sent.action) pending.delete(op.key);
        });
      }));
    }
  }

  async function reconcile(token) {
    if (!isCurrent(token)) return;
    token.reconciled = false;
    let remote = null;
    if (navigator.onLine) {
      try {
        remote = await window.abpFirebase.readFavourites(token.owner, () => isCurrent(token));
      } catch (_) { /* a verified account may continue using its local cache */ }
    }
    if (!isCurrent(token)) return;
    const owner = token.owner;
    await local(async () => {
      if (!isCurrent(token)) return;
      const snapshot = await transaction(owner, "readwrite", ({ favourites, pending, records, operations, guest }) => {
        // An authenticated, authoritative server read defines membership.
        // Cached records are only an offline fallback; never submit a cache
        // union. Pending operations and deliberately transferred guest saves
        // are the sole membership changes eligible for upload.
        const list = new Map((remote === null ? records : remote).map(record => [record.id, cleanRecord(record)]));
        const byId = new Map(operations.map(op => [op.id, op]));
        const uncertain = new Map();
        for (const op of operations) {
          if (op.action === "delete") list.delete(op.id);
          else if (trusted(op)) list.set(op.id, cleanRecord(op.record));
          else if (remote !== null && list.has(op.id)) {
            // The server already confirms the intended saved membership.
            pending.delete(op.key);
            byId.delete(op.id);
          } else {
            list.delete(op.id);
            uncertain.set(op.id, cleanRecord(op.record));
          }
        }
        for (const item of remote === null ? [] : guest) {
          // Do not override a pending delete or ambiguous legacy save with
          // the guest copy; retain it in its local scope for explicit action.
          if (byId.has(item.id) && (byId.get(item.id).action === "delete" || uncertain.has(item.id))) continue;
          if (!list.has(item.id)) {
            const record = cleanRecord(item);
            list.set(record.id, record);
            pending.put(operationFor(owner, { id: record.id, action: "set", record }));
          }
          // After a server-confirmed read, transfer is atomic with the
          // private cache and outbox, so guest
          // data survives a failed provider call and cannot migrate twice.
          favourites.delete(item.key);
        }
        records.forEach(item => favourites.delete(item.key));
        list.forEach(record => favourites.put(saved(owner, record)));
        return { list, uncertain };
      }, true, token);
      if (!snapshot || !isCurrent(token)) return;
      token.reconciled = remote !== null;
      applyView(token, snapshot);
      announceLocalChange();
    });
  }

  async function recoverLegacy(id, restore) {
    const token = session;
    if (!scopeReady || !isAccount(token) || !review.has(id)) return;
    await local(async () => {
      const snapshot = await transaction(token.owner, "readwrite", ({ favourites, pending, records, operations }) => {
        const current = view(records, operations);
        const op = operations.find(item => item.id === id);
        if (!op || trusted(op)) return current;
        const record = cleanRecord(op.record);
        if (restore) {
          favourites.put(saved(token.owner, record));
          pending.put(operationFor(token.owner, { id, action: "set", record }));
          current.list.set(id, record);
        } else {
          // Dismiss only the ambiguous local copy, never delete a remote item.
          favourites.delete(keyFor(token.owner, id));
          pending.delete(op.key);
          current.list.delete(id);
        }
        current.uncertain.delete(id);
        return current;
      }, false, token);
      applyView(token, snapshot);
      if (snapshot) announceLocalChange();
    });
    if (restore && isCurrent(token) && navigator.onLine) scheduleSync(token);
  }

  function renderReview(root) {
    let panel = root.querySelector("#abp-favourites-review");
    if (!review.size) { panel?.remove(); return; }
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "abp-favourites-review";
      panel.lang = "en";
      root.querySelector("#abp-favourites-list").before(panel);
    }
    panel.innerHTML = '<h2>Review older unsynchronized favourites</h2>' +
      '<p>An earlier version may have saved these entries from another device’s old cache. Restore a favourite only if you still want it. Discard removes only its uncertain local copy; it does not delete anything on your account.</p><ul>' +
      [...review.values()].map(record => `<li>${esc(record.title)} <button type="button" class="abp-btn" data-review-restore="${esc(record.id)}" aria-label="Restore favourite: ${esc(record.title)}">Restore favourite</button> <button type="button" class="abp-btn" data-review-discard="${esc(record.id)}" aria-label="Discard local copy: ${esc(record.title)}">Discard local copy</button></li>`).join("") + "</ul>";
  }

  function optionValues(records, field) {
    return [...new Set(records.map((record) => record[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }

  function renderPage() {
    const root = document.querySelector("#abp-favourites-page");
    if (!root || !root.querySelector("#abp-favourites-list") || !root.querySelector("#abp-favourites-status")) return;
    renderReview(root);
    const records = [...active.values()].sort((a, b) => b.savedAt - a.savedAt);
    const controls = {
      query: root.querySelector("#abp-favourites-search"), category: root.querySelector("#abp-favourites-category"),
      language: root.querySelector("#abp-favourites-language"), form: root.querySelector("#abp-favourites-form"),
    };
    if (Object.values(controls).some(control => !control)) return;
    for (const field of ["category", "language", "form"]) {
      const select = controls[field];
      const selected = select.value;
      const allKey = field === "category" ? "allCategories" : field === "language" ? "allLanguages" : "allForms";
      select.innerHTML = `<option value="" data-i18n="${allKey}">${esc(t(allKey))}</option>` +
        optionValues(records, field).map((value) => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
      select.value = selected;
    }
    const query = controls.query.value.trim().toLocaleLowerCase();
    const shown = records.filter((record) => (!query || `${record.title} ${record.category} ${record.group} ${record.language} ${record.form} ${record.tier}`.toLocaleLowerCase().includes(query)) &&
      ["category", "language", "form"].every((field) => !controls[field].value || record[field] === controls[field].value));
    const list = root.querySelector("#abp-favourites-list");
    list.innerHTML = shown.map((record) => {
      const location = new URL(record.location, window.abpSiteRoot).href;
      return `<li><div><a class="abp-work-title" data-work-location="${esc(location)}" href="${esc(location)}">${esc(record.title)}</a>` +
        `<small>${esc([record.category, record.group, record.language, record.form, record.tier].filter(Boolean).join(" · "))}</small></div>` +
        `<div class="abp-favourites-page__actions"><a class="abp-btn" href="${esc(record.youtube)}" target="_blank" rel="noopener">${esc(t("listen"))}</a>` +
        buttonHTML(record) + `</div></li>`;
    }).join("");
    window.abpI18n?.translate(root);
    root.querySelector("#abp-favourites-status").textContent = scopeReady
      ? `${shown.length.toLocaleString()} ${t("favourites")}` : t("loading");
    const empty = root.querySelector("#abp-favourites-empty");
    if (empty) empty.hidden = !scopeReady || shown.length > 0;
    paintButtons(root);
  }

  function initPage() {
    paintButtons();
    const root = document.querySelector("#abp-favourites-page");
    if (!root || root.dataset.ready) { renderPage(); return; }
    root.dataset.ready = "1";
    root.querySelectorAll("input,select").forEach((control) => control.addEventListener("input", renderPage));
    renderPage();
  }

  document.addEventListener("click", (event) => {
    const decision = event.target.closest("[data-review-restore],[data-review-discard]");
    if (decision) {
      event.preventDefault();
      recoverLegacy(decision.dataset.reviewRestore ?? decision.dataset.reviewDiscard, decision.hasAttribute("data-review-restore")).catch(() => {});
      return;
    }
    const button = event.target.closest(".abp-favourite[data-work-id]");
    if (!button) return;
    event.preventDefault();
    toggle(recordFromButton(button)).catch(() => {});
  });
  document.addEventListener("abp-languagechange", () => { paintButtons(); renderPage(); });
  window.addEventListener("online", () => scheduleSync(session, true));
  window.abpFirebase.observe((state) => {
    // A cached UID is only a signal to attempt auth restoration, never proof
    // of identity. On a failed restoration show guest records, not private
    // cached records. A verified account may still work offline in-session.
    const user = state.ready && !state.error ? state.user : null;
    const owner = user?.uid || GUEST;
    if (state.ready) try {
      if (user) localStorage.setItem(LAST_SCOPE, owner);
      else if (!state.error) localStorage.removeItem(LAST_SCOPE);
    } catch (_) { /* storage unavailable */ }
    if (state.ready && session?.owner === owner) return;
    const previous = session;
    session = state.ready ? { owner, reconciled: false, transactions: new Set() } : null;
    previous?.transactions.forEach(tx => { try { tx.abort(); } catch (_) {} });
    scopeReady = false;
    active = new Map();
    review = new Map();
    changed();
    renderPage();
    document.dispatchEvent(new Event("abp-favouritesscopechange"));
    if (!session) return;
    const token = session;
    loadActive(token).catch(() => {
      if (!isCurrent(token)) return;
      const status = document.querySelector("#abp-favourites-status");
      if (status) status.textContent = "Favourites storage is unavailable on this device.";
    });
    if (user) scheduleSync(token, true);
  });
  async function savedWorks() {
    const token = session;
    if (!scopeReady || !token) return null;
    return local(async () => {
      if (!isCurrent(token) || !scopeReady) return null;
      const snapshot = await transaction(token.owner, "readonly",
        ({ records, operations }) => view(records, operations), false, token);
      return snapshot && isCurrent(token) ? [...snapshot.list.values()] : null;
    });
  }
  window.abpFavourites = { buttonHTML, paintButtons, renderPage, savedWorks };
  if (window.document$?.subscribe) window.document$.subscribe(initPage);
  else document.addEventListener("DOMContentLoaded", initPage);
})();
