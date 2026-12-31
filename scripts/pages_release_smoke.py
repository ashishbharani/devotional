"""Record and independently verify exact public Pages release witnesses."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

PUBLIC = "https://ashishbharani.github.io/devotional/"
HANUMAN = "categories/01-deities-sub-deities-and-divine-forms/hanuman/"
HTML_WITNESSES = {
    "": ("ghat-home-title", "udhc-title", "udhc-query", "welcome", "reader"),
    "find/": ("abp-q", "catalogue-assist", "reader-first-line"),
    "tools/": (),
    "site-updates/": ("14-december-2026",),
    "tools/online-darshan/": ("pages-that-offer-live-darshan", "daily-darshan-media"),
    "tools/install-help/": ("android-chrome", "iphone-or-ipad-safari"),
    "reader/": (),
    "reader/source-explorer/": ("reader-source-list", "source-hanuman-chalisa"),
    "tools/recording-shelf/": ("recording-shelf-start",),
    "reader/bhagavad-gita/chapter-1/": ("gita-1-1",),
    "reader/bhagavad-gita/chapter-1-study/": ("study-gita-1-1", "study-gita-1-47"),
    "explore/": ("featured-devotion", "documented-pathways"),
    "ask-library/": ("ask-library-request",),
    "library/": ("hdc-library-query",),
    "panchang/": ("abp-panchang-location-full",),
    "reader/bhagavad-gita/chapter-2/": ("gita-2-47",),
    "reader/review/gita-2-47/": (),
    "reader/reading-plans/": (),
    "reader/compare-gita-editions/": (),
    "tools/todays-practice/": (),
    "works/hanuman-chalisa/": (),
    "reader/hanuman-chalisa/chapter-1/": ("chalisa-chaupai-1", "chalisa-chaupai-40"),
    "tools/puja-companion/": (),
    "tools/recitation-studio/": (),
    "reader/companion/": (),
    HANUMAN: ("work-HDL2-CWID-25F980F2BD34A2107382",),
}
REQUIRED_LINKS = (
    ("reader/bhagavad-gita/chapter-1/", "reader/bhagavad-gita/chapter-1-study/"),
    ("reader/bhagavad-gita/chapter-1-study/", "reader/bhagavad-gita/chapter-1/"),
    ("tools/", "site-updates/"),
    ("site-updates/", "find/#browse-without-typing"),
    ("site-updates/", "reader/source-explorer/"),
    ("tools/", "tools/online-darshan/"),
    ("tools/", "tools/install-help/"),
    ("tools/", "reader/source-explorer/"),
    ("reader/", "reader/source-explorer/"),
    ("reader/source-explorer/", "reader/hanuman-chalisa/"),
    ("ask-library/", "find/#catalogue-assist"),
    ("works/hanuman-chalisa/", "reader/hanuman-chalisa/chapter-1/"),
    ("works/hanuman-chalisa/", HANUMAN + "#work-HDL2-CWID-25F980F2BD34A2107382"),
)
ASSET = "javascripts/universal-search.js"
ROUND1_ASSETS = (
    "assets/reader-translations/bhagavad-gita/en.json",
    "javascripts/reader-translations.js",
)
ROUND2_ASSETS = (
    "assets/reader-first-lines.json",
    "javascripts/reader-first-line.mjs",
    "javascripts/dhc-recent-finds.mjs",
)
EXPECTED = (*HTML_WITNESSES, ASSET, *ROUND1_ASSETS, *ROUND2_ASSETS)
COMMIT = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")
MAX_BYTES = 8 * 1024 * 1024


class Elements(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.links = set()
        self.feed(html.decode("utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("href"):
            self.links.add(attrs["href"])


def witness_paths(fresh=False):
    if not fresh:
        return EXPECTED
    from firebase_fresh_release_contract import EXTRA_WITNESSES
    return (*EXPECTED, *EXTRA_WITNESSES)


def assert_witnesses(files, fresh=False):
    parsed = {path: Elements(files[path]) for path in HTML_WITNESSES}
    for path, ids in HTML_WITNESSES.items():
        missing = set(ids) - parsed[path].ids
        if missing:
            raise ValueError(f"/{path} missing expected anchors {sorted(missing)}")
    for source, destination in REQUIRED_LINKS:
        actual = {urljoin(PUBLIC + source, link) for link in parsed[source].links}
        if PUBLIC + destination not in actual:
            raise ValueError(f"/{source} missing link to /{destination}")
    if fresh:
        from firebase_fresh_release_contract import NOTICE_ROUTES, validate_assets, validate_page, validate_notice
        entries = validate_assets(files)
        for route in (*HTML_WITNESSES, "favourites/", *NOTICE_ROUTES):
            validate_page(files[route].decode("utf-8"), entries, route + "index.html", required=route in {"", "find/", "favourites/"})
        for route in NOTICE_ROUTES:
            validate_notice(files[route].decode("utf-8"), route + "index.html")
    else:
        if any(re.search(rb"firebase-account-(?:config|core)-[0-9a-f]{64}\.js", files[path]) for path in HTML_WITNESSES):
            raise ValueError("Fresh Firebase entry must stay disabled without exact owner gate")


def hash_files(files):
    return {path: sha256(data).hexdigest() for path, data in files.items()}


def capture(site, commit, fresh=False):
    if fresh:
        from firebase_fresh_release_contract import NOTICE_ROUTES
        html_paths = {*HTML_WITNESSES, "favourites/", *NOTICE_ROUTES}
    else:
        html_paths = set(HTML_WITNESSES)
    files = {
        path: (site / (path + "index.html" if path in html_paths else path)).read_bytes()
        for path in witness_paths(fresh)
    }
    assert_witnesses(files, fresh)
    return {"commit": commit, "witnesses": hash_files(files)}


class RejectRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Public witness unexpectedly attempted a redirect")


def read_exact(path, commit, attempt):
    # Fail before opening any live HTTP connection on an unqualified interpreter.
    from http_runtime_guard import require_patched_http_runtime
    require_patched_http_runtime()
    expected = PUBLIC + path
    url = expected + "?" + urlencode({"release_check": commit, "retry": attempt})
    request = Request(url, headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity"})
    with build_opener(RejectRedirects()).open(request, timeout=20) as response:
        final = urlsplit(response.geturl())
        if final._replace(query="", fragment="").geturl() != expected:
            raise ValueError(f"/{path} unexpectedly redirected")
        payload = response.read(MAX_BYTES + 1)
        if len(payload) > MAX_BYTES:
            raise ValueError(f"/{path} exceeds the witness size limit")
        return payload


def compare(files, expected, fresh=False):
    actual = hash_files(files)
    differing = sorted(path for path in witness_paths(fresh) if actual.get(path) != expected[path])
    if differing:
        raise ValueError("public bytes differ: " + ", ".join("/" + path for path in differing))
    assert_witnesses(files, fresh)


def verify(manifest, commit, reader=read_exact, attempts=5, sleep=time.sleep, fresh=False):
    expected = manifest.get("witnesses", {})
    paths = witness_paths(fresh)
    if (manifest.get("commit") != commit or set(expected) != set(paths)
            or any(not isinstance(v, str) or not DIGEST.fullmatch(v) for v in expected.values())):
        raise ValueError("witness manifest does not match the exact expected commit and paths")
    for attempt in range(attempts):
        try:
            # Verify a fresh complete batch. Never combine assets from separate attempts.
            with ThreadPoolExecutor(max_workers=4) as pool:
                files = dict(zip(paths, pool.map(lambda p: reader(p, commit, attempt), paths)))
            compare(files, expected, fresh)
            return
        except (OSError, ValueError) as exc:
            if attempt == attempts - 1:
                raise
            print(f"Public release check {attempt + 1} inconclusive: {exc}", file=sys.stderr)
            sleep(15)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("operation", choices=("capture", "verify"))
    cli.add_argument("--commit", required=True)
    cli.add_argument("--manifest", required=True, type=Path)
    cli.add_argument("--site", type=Path, default=Path("site"))
    args = cli.parse_args()
    if not COMMIT.fullmatch(args.commit):
        cli.error("--commit must be a full lowercase commit SHA")
    from firebase_fresh_release_contract import mode as fresh_account_mode
    fresh = fresh_account_mode()
    if args.operation == "capture":
        args.manifest.write_text(json.dumps(capture(args.site, args.commit, fresh=fresh), indent=2) + "\n", encoding="utf-8")
        print("Captured exact release hashes and checked critical routes, links and anchors.")
    else:
        verify(json.loads(args.manifest.read_text(encoding="utf-8")), args.commit, fresh=fresh)
        print(f"Verified {len(witness_paths(fresh))} exact bytes witnesses on live Pages for {args.commit}.")


if __name__ == "__main__":
    main()
