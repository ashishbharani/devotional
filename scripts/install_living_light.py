"""Install the owner's HTML at the site entry point after MkDocs has built the working routes."""
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

SOURCE = Path(__file__).resolve().parents[1] / "templates" / "living-light"
APPROVED = "d17e2eaa71a9949ea502640416cddd7d337b06c772c7773d468915e0985c586e"


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.ids = set()
        self.local = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        for key in ("href", "src", "action"):
            link = attrs.get(key)
            if not link:
                continue
            u = urlsplit(link)
            if not u.scheme and not u.netloc:
                self.local.append(u)


def install(site):
    site = Path(site).resolve()
    root = site / "index.html"
    fallback = site / "full-site-tools.html"
    sw = site / "sw.js"
    prior = root.read_text(encoding="utf-8")
    before = sw.read_text(encoding="utf-8")
    if fallback.exists() or 'id="living-light-home"' in prior:
        raise ValueError("Living Light is already installed or the full-tools address is in use")
    record = json.loads((SOURCE / "assets.json").read_text(encoding="utf-8"))
    if record.get("approvedSha256") != APPROVED:
        raise ValueError("Unrecognized original homepage approval fingerprint")
    assets = record["assets"]
    for url, digest in assets.items():
        if not re.fullmatch(r"assets/living-light/[0-9a-f]{16}\.(?:webp|png)", url):
            raise ValueError("Invalid homepage asset path")
        if sha256((site / url).read_bytes()).hexdigest() != digest or not Path(url).stem == digest[:16]:
            raise ValueError("Approved homepage image bytes changed: " + url)
    new = (SOURCE / "index.html").read_text(encoding="utf-8")
    p = Page(new)
    need = {"living-light-home", "udhc-title", "udhc-query", "diya", "temple-bell", "find", "reader", "library", "panchang"}
    if not need.issubset(p.ids) or "Private design preview" in new or "Design preview only." in new:
        raise ValueError(f"Unready homepage. Missing: {sorted(need - p.ids)}")
    if len(new.encode()) > 190_000:
        raise ValueError("Homepage must not embed the entire image payload")
    root_links = set()
    for u in p.local:
        if not u.path:
            if u.fragment and u.fragment not in p.ids:
                raise ValueError(f"Homepage fragment not found: #{u.fragment}")
            continue
        path = unquote(u.path).removeprefix("./")
        root_links.add(path)
        if path == "full-site-tools.html":
            continue
        target = (site / path).resolve()
        if not target.is_relative_to(site):
            raise ValueError(f"Homepage link escapes the public site: {u.path}")
        if path.endswith("/") or path == "":
            target = target / "index.html"
        if not target.is_file():
            raise ValueError(f"Homepage target not found: {u.path}")
    required = {"find/", "library/", "reader/", "panchang/", "hindu-calendar/", "full-site-tools.html"}
    if not required.issubset(root_links):
        raise ValueError("Missing route handoff: " + repr(required - root_links))
    if not all(path in new for path in assets):
        raise ValueError("Missing a reference to an approved artwork")

    # The old real homepage remains usable from the new footer with its intact
    # daily reads, sign-in and tools. Same directory keeps old relative URLs valid.
    alias = re.sub(r'<meta[^>]+name="robots"[^>]*>', '', prior, flags=re.I)
    alias = alias.replace('</head>', '<meta name="robots" content="noindex,follow"></head>', 1)

    # Bump the service worker's cache key because index.html changed after
    # MkDocs assembled its version. Keep live navigation network-first.
    match = re.search(r"const SHELL = (\[[^\n]*\]);", before)
    release_key = re.search(r'const VERSION = "([0-9a-f]{12})";', before)
    if not match or not release_key:
        raise ValueError("Could not verify existing service-worker version contract")
    shell = json.loads(match[1])
    render_key = sha256(new.encode() + before.encode() + json.dumps(assets, sort_keys=True).encode()).hexdigest()[:12]
    for url in re.findall(r'<figure class="temple-shot"><img src="([^"]+)"', new):
        if url in assets and url not in shell:
            shell.append(url)
    before = before[:match.start(1)] + json.dumps(shell, separators=(",", ":")) + before[match.end(1):]
    before = before.replace(release_key[0], f'const VERSION = "{render_key}";', 1)
    fallback.write_text(alias, encoding="utf-8")
    root.write_text(new, encoding="utf-8")
    sw.write_text(before, encoding="utf-8")
    print(f"Installed the approved literal HTML homepage; {len(assets)} exact artworks, {len(root_links)} checked local targets, legacy tools retained")


if __name__ == "__main__":
    install(sys.argv[1] if len(sys.argv) > 1 else "site")
