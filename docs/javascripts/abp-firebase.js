/* Optional Firebase Authentication and per-user Firestore favourites. */
(() => {
  "use strict";

  const SDK = "12.19.0";
  const base = `https://www.gstatic.com/firebasejs/${SDK}/`;
  const config = window.abpFirebaseConfig || {};
  const legacyProjectId = "udhc-devotional";
  const projectId = typeof config.projectId === "string" && /^[a-z][a-z0-9-]{4,29}$/.test(config.projectId) ? config.projectId : null;
  const configured = Boolean(projectId && ["apiKey", "authDomain", "appId"]
    .every((key) => config[key] && config[key] !== "REPLACE_ME"));
  // The old project keeps its exact hint for backward-compatible rollback.
  // A different project must never consume or erase that legacy UID hint.
  const accountScopeKey = !configured ? null : projectId === legacyProjectId
    ? "udhc-last-favourite-scope" : "udhc-last-favourite-scope:v2:" + projectId;
  const observers = new Set();
  let state = { user: null, configured, projectId: configured ? projectId : null, ready: false, error: null };
  let servicesPromise = null;

  const publish = (next) => {
    state = { ...state, ...next };
    observers.forEach((callback) => callback(state));
    document.dispatchEvent(new CustomEvent("abp-authchange", { detail: state }));
  };

  async function services() {
    if (!configured) throw Object.assign(new Error("Firebase is not configured."), { code: "abp/not-configured" });
    if (!servicesPromise) {
      servicesPromise = Promise.all([
        import(`${base}firebase-app.js`),
        import(`${base}firebase-auth.js`),
        import(`${base}firebase-firestore.js`),
      ]).then(async ([appApi, authApi, dbApi]) => {
        const app = appApi.initializeApp(config);
        const auth = authApi.getAuth(app);
        const db = dbApi.getFirestore(app);
        requireProject(app, auth, db, projectId);
        await authApi.setPersistence(auth, authApi.browserLocalPersistence);
        authApi.onAuthStateChanged(auth,
          (user) => {
            try { requireProject(app, auth, db, projectId); publish({ user, ready: true, error: null }); }
            catch (error) { publish({ user: null, ready: true, error }); }
          },
          (error) => publish({ user: null, ready: true, error }));
        return { app, auth, db, authApi, dbApi };
      }).catch((error) => {
        servicesPromise = null;
        publish({ ready: true, error });
        throw error;
      });
    }
    return servicesPromise;
  }

  function friendlyError(error) {
    const key = {
      "abp/not-configured": "firebaseNotConfigured",
      "auth/popup-blocked": "popupBlocked",
      "auth/network-request-failed": "networkError",
      "auth/user-token-expired": "sessionExpired",
      "auth/requires-recent-login": "sessionExpired",
    }[error?.code];
    return key || (error?.code === "auth/popup-closed-by-user" ? "signInCancelled" : "signInFailed");
  }

  async function signIn() {
    const { auth, authApi } = await services();
    const provider = new authApi.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    return authApi.signInWithPopup(auth, provider);
  }

  async function signOut() {
    const { auth, authApi } = await services();
    return authApi.signOut(auth);
  }

  function requireProject(app, auth, db, expectedProject) {
    if (!configured || expectedProject !== projectId || app?.options?.projectId !== projectId ||
        auth?.app !== app || db?.app !== app) {
      throw Object.assign(Error("Favourite Firebase project changed."), { code: "abp/project-changed" });
    }
  }

  function requireOwner(app, auth, db, uid, stillCurrent, expectedProject) {
    requireProject(app, auth, db, expectedProject);
    if (typeof uid !== "string" || !uid || auth.currentUser?.uid !== uid || !stillCurrent()) {
      throw Object.assign(Error("Favourite account session changed."), { code: "abp/session-changed" });
    }
  }

  async function readFavourites(uid, stillCurrent = () => true, expectedProject = projectId) {
    if (expectedProject !== projectId) throw Object.assign(Error("Favourite Firebase project changed."), { code: "abp/project-changed" });
    const { app, db, dbApi, auth } = await services();
    requireOwner(app, auth, db, uid, stillCurrent, expectedProject);
    // getDocs may return an incomplete/stale offline cache. Only an actual
    // server response may authorize membership reconciliation and deletion.
    const snapshot = await dbApi.getDocsFromServer(dbApi.collection(db, "users", uid, "favourites"));
    requireOwner(app, auth, db, uid, stillCurrent, expectedProject);
    if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) {
      throw Object.assign(Error("Favourite membership is not yet server-confirmed."), { code: "abp/unconfirmed-favourites" });
    }
    return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }));
  }

  async function writeFavourites(uid, operations, stillCurrent = () => true, expectedProject = projectId) {
    if (expectedProject !== projectId) throw Object.assign(Error("Favourite Firebase project changed."), { code: "abp/project-changed" });
    const { app, db, dbApi, auth } = await services();
    for (let start = 0; start < operations.length; start += 400) {
      requireOwner(app, auth, db, uid, stillCurrent, expectedProject);
      const batch = dbApi.writeBatch(db);
      operations.slice(start, start + 400).forEach((operation) => {
        const ref = dbApi.doc(db, "users", uid, "favourites", operation.id);
        if (operation.action === "delete") batch.delete(ref);
        else batch.set(ref, { ...operation.record, id: operation.id, updatedAt: Date.now() }, { merge: true });
      });
      await batch.commit();
    }
  }

  function observe(callback) {
    observers.add(callback);
    callback(state);
    return () => observers.delete(callback);
  }

  function hasPriorAccountScope() {
    try {
      const scope = window.localStorage.getItem(accountScopeKey);
      return Boolean(scope && scope !== "guest");
    } catch (_) {
      return false;
    }
  }

  window.abpFirebase = { configured, projectId: configured ? projectId : null, legacyProjectId, accountScopeKey, observe, services, signIn, signOut, readFavourites, writeFavourites, friendlyError };
  // Public browsing and guest favourites need no provider requests. Returning
  // signed-in browsers keep their existing session restoration behaviour.
  if (configured && hasPriorAccountScope()) services().catch(() => {});
  else queueMicrotask(() => publish({ ready: true }));
})();
