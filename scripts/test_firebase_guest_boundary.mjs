import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

// No network or real Firebase account. Feed the same dependency lifecycle using
// fixtures, leaving the application startup, observers and account policy intact.
const src = (await readFile(new URL("../docs/javascripts/abp-firebase.js", import.meta.url), "utf8"))
  .replaceAll('import(`${base}', 'mockImport(`${base}');
const key = "udhc-last-favourite-scope";
const ready = () => new Promise(resolve => setImmediate(resolve));

function app(mode, { storageError = false, error = false } = {}) {
  const loaded = [], events = [], calls = [];
  const fixture = { metadata: {}, beforeRead: null, afterCommit: null };
  const user = { uid: "fixture-user" };
  const window = {
    abpFirebaseConfig: { apiKey: "fixture-key", authDomain: "fixture.invalid", projectId: "fixture", appId: "fixture" },
    localStorage: { getItem(name) { assert.equal(name, key); if (storageError) throw Error("blocked"); return mode; } },
  };
  const auth = { currentUser: null };
  let authListener;
  const authMock = {
    getAuth: () => auth, setPersistence: async () => {}, browserLocalPersistence: {},
    onAuthStateChanged: (_auth, cb) => {
      authListener = next => { auth.currentUser = next; cb(next); };
      queueMicrotask(() => authListener(mode === "fixture-user" ? user : null));
    },
    GoogleAuthProvider: class { setCustomParameters(value) { assert.equal(value.prompt, "select_account"); } },
    signInWithPopup: async () => { authListener(user); return { user }; },
    signOut: async () => authListener(null),
  };
  const mockImport = async url => {
    loaded.push(url.split("/").at(-1));
    if (error) throw Error("network fixture");
    if (url.endsWith("firebase-app.js")) return { initializeApp: () => ({}) };
    if (url.endsWith("firebase-auth.js")) return authMock;
    return {
      getFirestore: () => ({}),
      collection: (_db, ...path) => path,
      doc: (_db, ...path) => path,
      getDocs: async () => { throw Error("untrusted cache read"); },
      getDocsFromServer: async path => {
        calls.push(["read", path]);
        if (fixture.beforeRead) await fixture.beforeRead();
        return { docs: [{ id: "synthetic-work", data: () => ({ title: "Synthetic" }) }], metadata: fixture.metadata };
      },
      writeBatch: () => ({
        set: (path, record) => calls.push(["set", path, record.id]),
        delete: path => calls.push(["delete", path]),
        commit: async () => { calls.push(["commit"]); if (fixture.afterCommit) fixture.afterCommit(); },
      }),
    };
  };
  runInNewContext(src, { window, document: { dispatchEvent: () => {} }, CustomEvent: class {}, queueMicrotask, mockImport });
  window.abpFirebase.observe(state => events.push(state));
  return { loaded, events, calls, fixture, api: window.abpFirebase, user };
}

test("fresh guest account control is ready without third-party SDKs", async () => {
  const state = app(null);
  await ready();
  assert.equal(state.loaded.length, 0);
  assert.equal(state.events.at(-1).ready, true);
  assert.equal(state.events.at(-1).user, null);
});

test("Guest scope and blocked storage do not initiate provider requests", async () => {
  for (const state of [app("guest"), app(null, { storageError: true })]) {
    await ready();
    assert.equal(state.loaded.length, 0);
    assert.equal(state.events.at(-1).ready, true);
  }
});

test("explicit sign-in alone loads provider modules and publishes the real account", async () => {
  const state = app(null);
  await ready();
  const result = await state.api.signIn();
  assert.equal(result.user.uid, state.user.uid);
  assert.equal(state.loaded.length, 3);
  assert.equal(state.events.at(-1).user.uid, state.user.uid);
  await state.api.signOut();
  assert.equal(state.events.at(-1).user, null);
});

test("prior signed-in scope restores session without a new popup", async () => {
  const state = app("fixture-user");
  await ready();
  assert.equal(state.loaded.length, 3);
  assert.equal(state.events.at(-1).user.uid, state.user.uid);
  assert.equal(state.events.at(-1).ready, true);
});

test("stale prior scope is not proof of authentication", async () => {
  const state = app("old-scope");
  await ready();
  assert.equal(state.loaded.length, 3);
  assert.equal(state.events.at(-1).user, null);
});

test("provider failure restores the explicit retry path", async () => {
  const state = app("fixture-user", { error: true });
  await ready();
  assert.equal(state.events.at(-1).ready, true);
  assert.match(state.events.at(-1).error.message, /network fixture/);
  await assert.rejects(state.api.signIn(), /network fixture/);
  assert.equal(state.loaded.length, 6);
});

test("membership reconciliation requires a current authenticated UID and authoritative server response", async () => {
  const state = app("fixture-user");
  await ready();
  await assert.rejects(state.api.readFavourites("different-account"), /session changed/);
  assert.equal(state.calls.length, 0);
  const results = await state.api.readFavourites(state.user.uid);
  assert.equal(results[0].id, "synthetic-work");
  assert.deepEqual(state.calls[0], ["read", ["users", "fixture-user", "favourites"]]);
  state.fixture.metadata = { fromCache: true };
  await assert.rejects(state.api.readFavourites(state.user.uid), /not yet server-confirmed/);
  state.fixture.metadata = { hasPendingWrites: true };
  await assert.rejects(state.api.readFavourites(state.user.uid), /not yet server-confirmed/);
  state.fixture.metadata = {};
  state.fixture.beforeRead = () => state.api.signOut();
  await assert.rejects(state.api.readFavourites(state.user.uid), /session changed/);
});

test("each provider write batch checks account and captured session before dispatch", async () => {
  const state = app("fixture-user");
  await ready();
  const operation = {id:"synthetic",action:"set",record:{id:"synthetic",title:"Synthetic"}};
  await assert.rejects(state.api.writeFavourites("different-account", [operation]), /session changed/);
  await assert.rejects(state.api.writeFavourites(state.user.uid, [operation], () => false), /session changed/);
  assert.equal(state.calls.length, 0);
  let current = true;
  state.fixture.afterCommit = () => { current = false; };
  const operations = Array.from({length:401}, (_,i) => ({...operation,id:`synthetic-${i}`}));
  await assert.rejects(state.api.writeFavourites(state.user.uid,operations,()=>current), /session changed/);
  assert.equal(state.calls.filter(x=>x[0]==="set").length,400);
  assert.equal(state.calls.filter(x=>x[0]==="commit").length,1);
});
