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

function app(mode, { storageError = false, error = false, projectId = "udhc-devotional", hints = null, wrongProject = false } = {}) {
  const loaded = [], events = [], calls = [], hintReads = [];
  const expectedKey = projectId === "udhc-devotional" ? key : "udhc-last-favourite-scope:v2:" + projectId;
  const appObject = { options: { projectId: wrongProject ? "wrong-project" : projectId } };
  const fixture = { metadata: {}, beforeRead: null, afterCommit: null };
  const user = { uid: "fixture-user" };
  const window = {
    abpFirebaseConfig: { apiKey: "fixture-key", authDomain: "fixture.invalid", projectId, appId: "fixture" },
    localStorage: { getItem(name) { assert.equal(name, expectedKey); hintReads.push(name); if (storageError) throw Error("blocked"); return hints ? hints[name] : mode; } },
  };
  const auth = { app: appObject, currentUser: null };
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
    if (url.endsWith("firebase-app.js")) return { initializeApp: () => appObject };
    if (url.endsWith("firebase-auth.js")) return authMock;
    return {
      getFirestore: () => ({ app: appObject }),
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
  return { loaded, events, calls, fixture, api: window.abpFirebase, user, hintReads };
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


test("new project ignores the legacy hint and binds actual authenticated provider operations", async () => {
  const projectId = "divine-hindu-cosmos";
  const state = app(null, {projectId, hints:{[key]:"fixture-user"}});
  await ready();
  assert.deepEqual(state.hintReads, ["udhc-last-favourite-scope:v2:" + projectId]);
  assert.equal(state.loaded.length, 0);
  assert.equal(state.events.at(-1).projectId, projectId);
  await assert.rejects(state.api.readFavourites(state.user.uid,()=>true,"udhc-devotional"), /project changed/);
  await assert.rejects(state.api.writeFavourites(state.user.uid,[],()=>true,"udhc-devotional"), /project changed/);
  assert.equal(state.loaded.length, 0);
  await state.api.signIn();
  assert.equal(state.events.at(-1).projectId, projectId);
  assert.equal((await state.api.readFavourites(state.user.uid,()=>true,projectId))[0].id,"synthetic-work");
  assert.deepEqual(state.calls[0], ["read",["users","fixture-user","favourites"]]);
});

test("configured project must equal the actual initialized app and auth/database project", async () => {
  const state = app(null,{projectId:"divine-hindu-cosmos",wrongProject:true});
  await ready();
  await assert.rejects(state.api.signIn(), /project changed/);
  assert.equal(state.calls.length,0);
  assert.equal(state.events.at(-1).user,null);
});

// Privacy boundaries: execute the actual production function bodies in an isolated
// VM with synthetic DOM/auth values. Do not run the website startup or network.
function expose(source, marker, names, globals) {
  assert.equal(source.split(marker).length, 2);
  const context = {...globals};
  runInNewContext(source.slice(0, source.indexOf(marker)) + '\n globalThis.boundary = ' + names + ';\n})();', context);
  return context.boundary;
}
const feedbackSource = await readFile(new URL("../docs/javascripts/feedback.js", import.meta.url), "utf8");
const authSource = await readFile(new URL("../docs/javascripts/abp-auth.js", import.meta.url), "utf8");

function feedbackFixture({ rowID = "", dataLocation = "catalogue/#section", metadataID = "S123", targetExists = true } = {}) {
  const base = "https://example.invalid/devotional/";
  const row = {
    id: rowID,
    getAttribute: (name) => name === "data-work-id" ? "S123" : "",
    querySelector: (selector) => selector.startsWith(".abp-favourite") ? metadata : null,
  };
  const metadata = {
    getAttribute: (name) => name === "data-work-id" ? metadataID : name === "data-location" ? dataLocation : "",
  };
  const document = {
    title: "Synthetic page",
    querySelector: () => null,
    getElementById: (id) => id === rowID && rowID ? row : targetExists && id === "section" ? {id} : null,
  };
  const anchor = {
    href: "https://recording.invalid/path?explicit=query#explicit-anchor",
    textContent: "Synthetic selected link",
    closest: (selector) => selector.startsWith("tr,") || selector === "[data-work-id]" ? row : null,
  };
  const boundary = expose(feedbackSource, '  document.addEventListener("click", (event) => {\n    const button = event.target.closest?.', '{ collect }', {
    URL, location: {href: base + "catalogue/?sensitive=query#private-fragment"}, document, window: {abpSiteRoot: base},
  });
  return {boundary, anchor, base};
}

test("feedback automatic page context excludes arbitrary query and fragment, explicit target remains exact", () => {
  const {boundary, anchor, base} = feedbackFixture();
  assert.equal(boundary.collect(null).page_url, base + "catalogue/");
  const result = boundary.collect(anchor);
  assert.equal(result.page_url, base + "catalogue/");
  assert.equal(result.reported_url, anchor.href);
});

test("feedback correction preserves only verified catalogue work or same-page generated anchors", () => {
  const canonical = feedbackFixture({rowID:"work-S123"});
  assert.equal(canonical.boundary.collect(canonical.anchor,true).page_url, canonical.base + "catalogue/#work-S123");
  const section = feedbackFixture();
  assert.equal(section.boundary.collect(section.anchor,true).page_url, section.base + "catalogue/#section");
  for (const options of [
    {dataLocation:"other/#section"}, {dataLocation:"https://external.invalid/catalogue/#section"},
    {dataLocation:"catalogue/?private=query#section"}, {dataLocation:"catalogue/#unknown"},
    {dataLocation:"catalogue/#%bad"}, {metadataID:"OTHER"}, {targetExists:false},
    {dataLocation:"https://username:password@example.invalid/devotional/catalogue/#section"},
  ]) {
    const f = feedbackFixture(options);
    assert.equal(f.boundary.collect(f.anchor,true).page_url, f.base + "catalogue/");
  }
});

class PrivacyElement {
  constructor(tag) { this.tagName=tag; this.attrs={}; this.children=[]; this.events={}; this.textContent=""; this.classList={add(){},remove(){}}; }
  setAttribute(k,v) { this.attrs[k]=String(v); }
  replaceChildren(...nodes) { this.children=nodes; for(const n of nodes)n.parentNode=this; }
  replaceWith(node) { const p=this.parentNode; p.children[p.children.indexOf(this)]=node; node.parentNode=p; this.parentNode=null; }
  addEventListener(name,fn) { this.events[name]=fn; }
  closest() { return {toggleAttribute(){}}; }
}

test("signed-in name is literal text, unapproved avatar URL never becomes an image", () => {
  const button=new PrivacyElement("button"),menu=new PrivacyElement("div"),summary=new PrivacyElement("p");
  const document={querySelector: s=>({".abp-account-btn":button,".abp-account-menu":menu,"#abp-account-summary":summary}[s]??null),createElement:tag=>new PrivacyElement(tag)};
  const boundary=expose(authSource,'  document.addEventListener("click", (event) => {\n    if (!event.target.closest', '{ googleAvatarURL, renderUser: user => { authState={ user, configured:true, ready:true }; render(); } }',{URL,document,window:{}});
  const name="<em>Synthetic & identity</em>";
  const rejected=["https://evil.invalid/avatar","http://lh3.googleusercontent.com/avatar","https://lh3.googleusercontent.com.evil.invalid/a","https://user:pass@lh3.googleusercontent.com/a","https://lh3.googleusercontent.com:8443/a","data:image/svg+xml,test","javascript:alert(1)","","//lh3.googleusercontent.com/a"];
  for(const photoURL of rejected) {
    assert.equal(boundary.googleAvatarURL(photoURL),"");
    boundary.renderUser({displayName:name,photoURL});
    assert.equal(button.children[0].tagName,"span");
    assert.equal(button.children[0].className,"abp-google");
    assert.equal(button.children[1].textContent,name);
    assert.ok(button.attrs["aria-label"].includes(name));
  }
  for(const host of ["lh3.googleusercontent.com","lh4.googleusercontent.com"]) {
    const photoURL="https://"+host+"/synthetic.jpg";
    boundary.renderUser({displayName:name,photoURL});
    const avatar=button.children[0];
    assert.equal(avatar.tagName,"img");
    assert.equal(avatar.src,photoURL);
    assert.equal(avatar.referrerPolicy,"no-referrer");
    avatar.events.error();
    assert.equal(button.children[0].className,"abp-google");
    assert.equal(button.children[1].textContent,name);
  }
  boundary.renderUser(null);
  assert.ok(button.innerHTML.includes('data-i18n="signIn"'));
  assert.equal(menu.hidden,true);
});
