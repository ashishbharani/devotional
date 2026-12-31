"""Strict verification of the opt-in fresh account release; no provider access."""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import os
from urllib.parse import urljoin

from firebase_fresh_account_bundle import (
    PRODUCTION_SITE, NAMES, PINS, FRESH_NOTICE, FIND_PRELOAD,
    git_blob, make_assets, integrity_map,
)

# These production-origin files are already independently qualified; changing
# either source generation or origin requires a new reviewed exact pin.
PRODUCTION_ASSETS = (
    "javascripts/firebase-account-config-14e14e18bccb7cb6c09a3f4b627194c76caa6eaa0a46390b4b8dd85c17c8d64d.js",
    "javascripts/firebase-account-core-df296a3f95c263394d3581696c837dbb91ff774ef167ffc6f21979d994007bcb.js",
)
LEGACY_ASSETS = tuple("javascripts/" + name for name in NAMES)
NOTICE_ROUTES = ("legal/privacy/", "legal/rights/")
NOTICE_EFFECTIVE = "Account-service clarification: effective when the new account service becomes publicly available."
NOTICE_TEXT = {
    "legal/privacy/index.html": "Account service change. Favourites previously synchronized through the earlier account service are not imported into the new service. The switch does not initiate deletion of earlier cloud records. We cannot currently verify their availability or promise retrieval or restoration. Guest favourites remain browser-local; they are not copied to the new account automatically. After signing in, you may choose to copy your guest favourites. For a request concerning the earlier service, use the Privacy and User Rights Centre and identify the earlier-service records.",
    "legal/rights/index.html": "If your request concerns favourites synchronized through the earlier account service, identify them as earlier-service records when contacting us. Signing in to the new account service does not import or display those records. Their availability and recovery are not guaranteed. We will explain what can be verified and handled in response to your request."
}
EXTRA_WITNESSES = ("favourites/", *NOTICE_ROUTES, *PRODUCTION_ASSETS, *LEGACY_ASSETS)
PAIR = re.compile(r'<script src="([^"]*javascripts/)(firebase-account-(?:config|core)-[0-9a-f]{64}\.js)" integrity="([^"]+)" crossorigin="anonymous"></script>')

def mode():
    value = os.environ.get("HDC_FRESH_FIREBASE_ACCOUNT", "0")
    if value not in {"0", "1"}:
        raise ValueError("Invalid fresh account release gate")
    return value == "1"

def validate_assets(files):
    assets = {name: files["javascripts/" + name] for name in NAMES}
    if any(git_blob(assets[name]) != PINS[name] for name in NAMES):
        raise ValueError("Legacy account alias bytes changed")
    generated = make_assets(assets, PRODUCTION_SITE)
    if tuple(p for p, _ in generated) != PRODUCTION_ASSETS:
        raise ValueError("Fresh production bundle pins changed")
    for path, data in generated:
        if files[path] != data:
            raise ValueError("Fresh production account asset differs: " + path)
        if sha256(data).hexdigest() not in path:
            raise ValueError("Fresh account content-address mismatch")
    return integrity_map(generated)

# The approved literal Home deliberately uses a normal link to the account
# section, not Firebase script execution. Preserve that existing boundary.
LIVING_HOME_MARKER = '<html lang=en data-light data-living-light-home>'
LIVING_HOME_ID = '<meta id=living-light-home name=description '
LIVING_HOME_ACCOUNT_LINK = '<a class="motion ll-account-link" href="./favourites/#account">Sign in</a>'

def validate_living_home(html):
    if (html.count(LIVING_HOME_MARKER) != 1 or html.count(LIVING_HOME_ID) != 1
            or html.count(LIVING_HOME_ACCOUNT_LINK) != 1):
        raise ValueError("Missing exact approved literal Home account handoff")
    if any(name in html for name in NAMES) or re.search(r"firebase-account-(?:config|core)-[0-9a-f]{64}\.js", html):
        raise ValueError("Account code must remain off the literal Home")
    if FRESH_NOTICE in html:
        raise ValueError("Migration notice belongs on the Favourites route")

def validate_page(html, entries, route, required=False):
    if route == "index.html":
        validate_living_home(html)
        return False
    if any(name in html for name in NAMES):
        raise ValueError("Legacy account reference on active route: " + route)
    matches = list(PAIR.finditer(html))
    expected_names = tuple(Path(path).name for path in entries)
    if not matches:
        if required or any(name in html for name in expected_names):
            raise ValueError("Missing or malformed active account pair: " + route)
        if FRESH_NOTICE in html:
            raise ValueError("Unexpected migration notice: " + route)
        return False
    if (len(matches) != 2 or tuple(x.group(2) for x in matches) != expected_names
            or tuple(x.group(3) for x in matches) != tuple(entries.values())
            or matches[0].group(1) != matches[1].group(1)
            or html[matches[0].end():matches[1].start()].strip()):
        raise ValueError("Incorrect ordered SRI account pair: " + route)
    if route == "find/index.html":
        config, sri = next(iter(entries.items()))
        preload = '<link rel="preload" as="script" href="../' + config + '" media="(scripting: enabled)" integrity="' + sri + '" crossorigin="anonymous">'
        if html.count(preload) != 1 or html.count(expected_names[0]) != 2:
            raise ValueError("Exact authenticated Find preload mismatch")
    elif html.count(expected_names[0]) != 1:
        raise ValueError("Unexpected configuration preload/reference on " + route)
    if html.count(expected_names[1]) != 1:
        raise ValueError("Extra account core reference: " + route)
    if route == "favourites/index.html":
        if html.count(FRESH_NOTICE) != 1:
            raise ValueError("Fresh backend non-migration disclosure missing or duplicate")
    elif FRESH_NOTICE in html:
        raise ValueError("Unexpected migration notice: " + route)
    return True

class NoticeParagraphs(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.inside = False
        self.current = []
        self.paragraphs = []
        self.links = []
        self.current_links = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == "p":
            self.inside = True
            self.current = []
            self.current_links = []
        elif tag == "a" and self.inside:
            href = dict(attrs).get("href")
            if href:
                self.current_links.append(href)

    def handle_data(self, data):
        if self.inside:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag == "p" and self.inside:
            self.paragraphs.append(" ".join("".join(self.current).split()))
            self.links.append(tuple(self.current_links))
            self.inside = False

def validate_notice(html, route):
    parsed = NoticeParagraphs(html)
    expected = NOTICE_TEXT[route]
    if parsed.paragraphs.count(NOTICE_EFFECTIVE) != 1 or parsed.paragraphs.count(expected) != 1:
        raise ValueError("Exact approved migration disclosure or activation-effective label missing: " + route)
    if route == "legal/privacy/index.html":
        links = parsed.links[parsed.paragraphs.index(expected)]
        if tuple(urljoin(PRODUCTION_SITE + "legal/privacy/", href) for href in links) != (PRODUCTION_SITE + "legal/rights/",):
            raise ValueError("Approved migration notice must link to the rights centre")

def validate_site(site):
    site = Path(site)
    paths = (*PRODUCTION_ASSETS, *LEGACY_ASSETS)
    entries = validate_assets({p:(site/p).read_bytes() for p in paths})
    count = 0
    # Root is an exact account-free handoff, not an active account page.
    validate_living_home((site/"index.html").read_text(encoding="utf-8"))
    must = {"find/index.html", "favourites/index.html"}
    seen = set()
    for page in sorted(site.rglob("*.html")):
        route = page.relative_to(site).as_posix()
        if validate_page(page.read_text(encoding="utf-8"), entries, route, route in must):
            count += 1
            seen.add(route)
    if not must <= seen:
        raise ValueError("Missing required active account routes")
    for route in NOTICE_TEXT:
        validate_notice((site/route).read_text(encoding="utf-8"), route)
    worker = (site/"sw.js").read_text(encoding="utf-8")
    shell_match = re.search(r"^const SHELL = (\[[^\n]*\]);$", worker, re.M)
    if not shell_match:
        raise ValueError("Missing exact account worker shell inventory")
    shell = json.loads(shell_match[1])
    if any(shell.count(path) != 1 for path in paths):
        raise ValueError("Missing or duplicate old/new shell account member")
    account_match = re.search(r"^const ACCOUNT_BUNDLES = (\{[^\n]*\});$", worker, re.M)
    if not account_match or json.loads(account_match[1]) != entries:
        raise ValueError("Immutable worker account integrity map does not match exact pair")
    print(f"PASS exact production account pair, {count} routes, original aliases and worker shell")
    return count

if __name__ == "__main__":
    import sys
    if len(sys.argv) != 2 or not mode():
        raise SystemExit("Explicit active account gate and one site path required")
    validate_site(sys.argv[1])
