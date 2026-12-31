"""Opt-in preparation of the reviewed fresh Firebase account generation.

This module never contacts Firebase or modifies existing legacy script URLs.
Call from the ordinary MkDocs post-build hook only with explicit reviewed gate.
"""
from base64 import b64encode
from hashlib import sha1, sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

PROJECT = "divine-hindu-cosmos"
PRODUCTION_SITE = "https://ashishbharani.github.io/devotional/"
PRIVATE_TEST_SITE = "http://localhost:18763/devotional/"
PUBLIC_CONFIG = {
    "apiKey": "AIzaSyC18OFQj7WenL9EHuArwxebso7jyh5jeP8",
    "authDomain": "divine-hindu-cosmos.firebaseapp.com",
    "projectId": PROJECT,
    "storageBucket": "divine-hindu-cosmos.firebasestorage.app",
    "messagingSenderId": "1095353652179",
    "appId": "1:1095353652179:web:f7d5ee640c9a72b79cd526",
}
PINS = {
    "abp-firebase-config.js": "c2c44736fd320866047a446a402c27eb0a53e815",
    "abp-firebase.js": "84b93e1f4cb7dbd14f3cca81e7f9ecf3492b592d",
    "abp-favourites.js": "02dbbd7590793e9da4dc3f78fac6026a535e89c3",
    "abp-auth.js": "c910c44885d8568be55c3cc57bfd4d505fb35d6d",
}
NAMES = tuple(PINS)
CONFIG_LINE = b"const config = window.abpFirebaseConfig || {};"
MAX_BUNDLE = 128 * 1024
TAG = re.compile(r'<script\s+src="([^"]*javascripts/)(abp-firebase-config\.js|abp-firebase\.js|abp-favourites\.js|abp-auth\.js)"\s*></script>')
FIND_PRELOAD = '<link rel="preload" as="script" href="../javascripts/abp-firebase-config.js" media="(scripting: enabled)">'
FAV_PRIVACY = '<p class="abp-favourites-page__privacy" data-i18n="favouritesPrivacy">Guest favourites stay on this device. Sign in to synchronize favourites across your devices.</p>'
FRESH_NOTICE = '<p class="abp-favourites-page__privacy" lang="en" translate="no" data-hdc-fresh-account-notice>This is a fresh account service. Favourites previously synchronized through the earlier service are not imported. Guest favourites remain on this device; after signing in, you may explicitly choose to copy them to your new account.</p>'

def git_blob(data):
    return sha1(f"blob {len(data)}\0".encode() + data).hexdigest()

def js(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)

def _site_checked(site_url):
    if site_url not in {PRODUCTION_SITE, PRIVATE_TEST_SITE}:
        raise ValueError("Fresh account generation is not authorized for this site URL")
    return site_url

def make_assets(assets, site_url):
    site_url = _site_checked(site_url)
    if set(assets) != set(NAMES) or any(git_blob(assets[n]) != PINS[n] for n in NAMES):
        raise ValueError("Exact original project and account-script pins required")
    provider = assets["abp-firebase.js"]
    if provider.count(CONFIG_LINE) != 1:
        raise ValueError("Provider binding source changed")
    expected_site = js(site_url)
    expected_config = js(PUBLIC_CONFIG)
    # A generation-specific binding is not the original window.abpFirebaseConfig.
    # Both scripts are separately SRI-pinned and the core checks the exact binding.
    cfg = ("""/* Content-addressed public Web configuration for the fresh account generation. */
(() => {
  "use strict";
  const source = document.currentScript?.src;
  if (!source) return;
  const script = new URL(source);
  const root = new URL("../", script);
  const site = """ + expected_site + """;
  if (location.origin !== script.origin || root.href !== site ||
      !/^firebase-account-config-[0-9a-f]{64}\\.js$/.test(script.pathname.split("/").at(-1)) ||
      script.search || script.hash || script.username || script.password) return;
  if (Object.prototype.hasOwnProperty.call(window, "__hdcFreshAccountConfigV1")) return;
  Object.defineProperty(window, "__hdcFreshAccountConfigV1", {
    value: Object.freeze({schema: 1, site, config: Object.freeze(""" + expected_config + """)}),
    writable: false, configurable: false, enumerable: false
  });
})();
""").encode()
    core_head = ("""/* Atomic account entry for the fresh generation; old URLs and globals are preserved. */
(() => {
"use strict";
if (window.abpFirebase || window.abpFavourites) return;
const source = document.currentScript?.src;
if (!source) return;
const script = new URL(source);
if (script.origin !== location.origin ||
    !/^firebase-account-core-[0-9a-f]{64}\\.js$/.test(script.pathname.split("/").at(-1)) ||
    script.search || script.hash || script.username || script.password) return;
const root = new URL("../", script);
// Legacy config used to set this; the core must do so even in guest fallback.
window.abpSiteRoot = root;
const descriptor = Object.getOwnPropertyDescriptor(window, "__hdcFreshAccountConfigV1");
const binding = descriptor?.value;
const expected = Object.freeze(""" + expected_config + """);
const site = """ + expected_site + """;
const valid = Boolean(root.href === site && descriptor && !descriptor.writable &&
  !descriptor.configurable && binding && Object.isFrozen(binding) &&
  binding.schema === 1 && binding.site === site && binding.config &&
  Object.isFrozen(binding.config) && Object.keys(binding.config).length === Object.keys(expected).length &&
  Object.keys(expected).every(k => Object.prototype.hasOwnProperty.call(binding.config, k) && binding.config[k] === expected[k]));
const freshConfig = valid ? binding.config : {};
""").encode()
    # Preserve exact provider security checks, typed scopes, and auth panel code
    # except the one binding line which must not read the mutable old global.
    core = (core_head + provider.replace(CONFIG_LINE, b"const config = freshConfig;")
            + b"\n;\n" + assets["abp-favourites.js"] + b"\n;\n" + assets["abp-auth.js"] + b"\n})();\n")
    entries = []
    for kind, data in (("config", cfg), ("core", core)):
        if not data or len(data) > MAX_BUNDLE:
            raise ValueError("Fresh immutable account asset exceeds its byte cap")
        digest = sha256(data).hexdigest()
        entries.append(("javascripts/firebase-account-" + kind + "-" + digest + ".js", data))
    if sum(len(data) for _, data in entries) > 48 * 1024:
        raise ValueError("Fresh account pair exceeds its bounded 48 KiB addition")
    return entries

def integrity_map(entries):
    return {path: "sha256-" + b64encode(sha256(data).digest()).decode()
            for path, data in entries}

def _find_preload(path, integrity):
    return ('<link rel="preload" as="script" href="../' + path +
            '" media="(scripting: enabled)" integrity="' + integrity + '" crossorigin="anonymous">')

def replace_page(html, entries, route):
    items = list(entries.items())
    if len(items) != 2:
        raise ValueError("Exactly two coordinated account assets required")
    if route == "find/index.html":
        if html.count(FIND_PRELOAD) != 1:
            raise ValueError("Expected exactly one released Find configuration preload")
        html = html.replace(FIND_PRELOAD, _find_preload(*items[0]), 1)
    elif FIND_PRELOAD in html:
        raise ValueError("Unexpected Find config preload on another route")
    matches = list(TAG.finditer(html))
    if not matches:
        if any(n in html for n in NAMES):
            raise ValueError("Unrecognized legacy account-script markup")
        return html, False
    if len(matches) != 4 or tuple(x.group(2) for x in matches) != NAMES:
        raise ValueError("Account scripts missing, reordered or duplicated")
    if len({x.group(1) for x in matches}) != 1:
        raise ValueError("Mixed account script URL prefixes")
    if any(html[a.end():b.start()].strip() for a,b in zip(matches,matches[1:])):
        raise ValueError("Account scripts not adjacent")
    if any(html.count(n) != 1 for n in NAMES):
        raise ValueError("Unrecognized extra account-script reference")
    prefix = matches[0].group(1)
    pair = "\n".join('<script src="' + prefix + Path(path).name + '" integrity="' + sri
                    + '" crossorigin="anonymous"></script>' for path,sri in items)
    html = html[:matches[0].start()] + pair + html[matches[-1].end():]
    if route == "favourites/index.html":
        if html.count(FAV_PRIVACY) != 1 or FRESH_NOTICE in html:
            raise ValueError("Fresh account disclosure cannot be placed exactly")
        html = html.replace(FAV_PRIVACY, FAV_PRIVACY + "\n" + FRESH_NOTICE, 1)
    return html, True

def publish(site, site_url):
    """Transform generated HTML before worker signature/inventory; legacy bytes stay exact."""
    site = Path(site)
    assets = {n:(site/"javascripts"/n).read_bytes() for n in NAMES}
    entries = make_assets(assets, site_url)
    integrity = integrity_map(entries)
    if any((site/path).exists() for path,_ in entries):
        raise ValueError("Already transformed account output")
    proposed = {}
    for page in sorted(site.rglob("*.html")):
        original = page.read_text(encoding="utf-8")
        route = page.relative_to(site).as_posix()
        updated, changed = replace_page(original, integrity, route)
        if changed:
            proposed[page] = updated
    if not proposed or site/"favourites/index.html" not in proposed or site/"find/index.html" not in proposed:
        raise ValueError("Missing expected generated account routes")
    for path,data in entries:
        (site/path).write_bytes(data)
    for page,updated in proposed.items():
        page.write_text(updated, encoding="utf-8")
    if any(git_blob((site/"javascripts"/n).read_bytes()) != PINS[n] for n in NAMES):
        raise AssertionError("Legacy original script bytes changed")
    print(f"PASS staged fresh account source: {len(proposed)} exact coordinated pages, 2 immutable files, {sum(len(d) for _,d in entries)} bytes added")
    return integrity
