"""Install the owner's HTML at the site entry point after MkDocs has built the working routes."""
from hashlib import sha256
from html.parser import HTMLParser
import json
import os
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
    # Owner requested the guided panel be removed. The regular animated
    # Ganesha shrine is unchanged; this optional link opens other approved art.
    marker = "<!-- DHC_ROUND1_GUIDED_DARSHAN -->"
    if new.count(marker) != 1:
        raise ValueError("Missing exact Darshan chooser insertion point")
    # Keep one compact artwork alternative inside the existing devotional row.
    # The same accessible chooser ID and original Gallery fallback remain intact.
    prayer_row = '<div class="shared-view"><a class="action" href="./categories/01-deities-sub-deities-and-divine-forms/ganesha/">Ganesha prayers</a></div>'
    if new.count(prayer_row) != 1:
        raise ValueError("Missing exact Darshan prayer row")
    artwork_link = '<a class="darshan-artwork-link" id="darshan-artwork" href="./tools/art-gallery/">Other deity artworks</a>'
    new = new.replace(marker, "").replace(prayer_row, prayer_row[:-6] + artwork_link + "</div>")
    # The actual live region remains the only status node. Reserve the longest
    # current offering announcement intrinsically in the same layout cell.
    status_region = '<span class="status" id="diya-status" role="status"></span>'
    if new.count(status_region) != 1:
        raise ValueError("Missing exact Darshan live status region")
    reserve = '<span class="darshan-status-reserve" aria-hidden="true">The flower offering is complete.</span>'
    new = new.replace(status_region, '<div class="darshan-status-slot">' + status_region + reserve + '</div>')
    chooser_css = "stylesheets/hdc-darshan-artwork.css"
    chooser_js = "javascripts/hdc-darshan-artwork.js"
    new = new.replace("</head>", f'<link rel="stylesheet" href="{chooser_css}"><script defer src="{chooser_js}"></script></head>', 1)
    if __package__:
        from scripts.darshan_gallery import write_inventory
    else:
        from darshan_gallery import write_inventory
    chooser_data = write_inventory(site)
    chooser_payload = b"".join((site / path).read_bytes() for path in (chooser_css, chooser_js)) + chooser_data
    p = Page(new)
    need = {"living-light-home", "ghat-home-title", "welcome", "udhc-title", "udhc-query", "diya", "temple-bell", "find", "reader", "library", "panchang"}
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
        target = (site / path).resolve()
        if not target.is_relative_to(site):
            raise ValueError(f"Homepage link escapes the public site: {u.path}")
        if path.endswith("/") or path == "":
            target = target / "index.html"
        if not target.is_file():
            raise ValueError(f"Homepage target not found: {u.path}")
    required = {"find/", "library/", "reader/", "panchang/", "hindu-calendar/", "tools/"}
    if not required.issubset(root_links):
        raise ValueError("Missing route handoff: " + repr(required - root_links))
    archived_reader = "assets/living-light/df0cf599e9ac2213.webp"
    reader_asset = "assets/images/dhc-reader-lamp-room.webp"
    if reader_asset not in root_links or not all(path in new for path in assets if path != archived_reader):
        raise ValueError("Missing the Reader replacement or another approved artwork")

    # Retain the compatibility URL, not the legacy homepage or its prose.
    alias = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><meta http-equiv="Content-Security-Policy" content="base-uri 'self'; object-src 'none'; form-action 'self'"><meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex,follow"><meta http-equiv="refresh" content="0;url=./tools/">
<title>Site tools · Divine Hindu Cosmos</title>
<p><a href="./tools/">Open the new site tools</a></p></html>
"""
    # Bump the service worker's cache key because index.html changed after
    # MkDocs assembled its version. Keep live navigation network-first.
    match = re.search(r"const SHELL = (\[[^\n]*\]);", before)
    release_key = re.search(r'const VERSION = "([0-9a-f]{12})";', before)
    if not match or not release_key:
        raise ValueError("Could not verify existing service-worker version contract")
    shell = json.loads(match[1])
    ritual_script = "javascripts/living-light-ritual.js"
    if ritual_script not in root_links:
        raise ValueError("Missing Living Light interaction script")
    if ritual_script not in shell:
        shell.append(ritual_script)
    for path in (chooser_css, chooser_js):
        if path not in shell:
            shell.append(path)
    welcome_asset = "assets/images/royal-home/quiet-ghat-960.webp"
    if welcome_asset not in root_links:
        raise ValueError("Missing the Welcome homepage artwork")
    if welcome_asset not in shell:
        shell.append(welcome_asset)
    home_runtime = ['javascripts/hdc-home-hero-loader.js', 'javascripts/hdc-home-hero-motion.js', 'stylesheets/hdc-home-hero-motion.css', 'assets/panchang/hero-sky-state.mjs', 'javascripts/hdc-find-hero-loader.js', 'javascripts/hdc-find-hero-motion.js', 'stylesheets/hdc-find-hero-motion.css', 'assets/images/dhc-find-hero-960.webp', 'assets/images/royal-home/quiet-ghat.webp', 'assets/images/royal-home/quiet-ghat-960.webp', 'assets/images/royal-home/evening-aarti.webp', 'assets/images/royal-home/evening-aarti-960.webp', 'assets/images/royal-home/ghat-puja.webp', 'assets/images/royal-home/ghat-puja-960.webp', 'assets/images/royal-home/ghat-activities.webp', 'assets/images/royal-home/ghat-activities-960.webp', 'assets/images/royal-home/noon-ghat.webp', 'assets/images/royal-home/noon-ghat-960.webp']
    # The isolated approved room gate constructs exactly one loader path
    # from the explicit allowlist; validate its full expression and naming
    # contract instead of requiring now-obsolete individual string literals.
    room_gate = 'room=!h||h==="#welcome"?"home":h==="#find"?"find":h==="#library"?"library":h==="#reader"?"reader":h==="#panchang"?"panchang":null;if(room&&!loaded[room]){loaded[room]=1;const s=document.createElement("script");s.src="javascripts/hdc-"+room+"-hero-loader.js";'
    if new.count(room_gate) != 1:
        raise ValueError("Missing exact approved scoped hero loader allowlist")
    home_payload = [(site / path).read_bytes() for path in home_runtime]
    # Reader artwork is still the immutable native original. The four
    # canonical Sanskrit passages are a distinct, source-pinned ink layer.
    manuscript = json.loads((SOURCE.parents[1] / "data/reader-books/manuscript-ink.json").read_text(encoding="utf-8"))
    corpus = (SOURCE.parents[1] / manuscript["source"]).read_bytes()
    if sha256(corpus).hexdigest() != manuscript["sourceSha256"]:
        raise ValueError("Reader manuscript canonical source changed")
    passages = {item["id"]: item for chapter in json.loads(corpus)["chapters"] for item in chapter["passages"]}
    if [item["id"] for item in manuscript["passages"]] != [f"gita-2-{n}" for n in range(47, 51)] or any(passages.get(item["id"]) != item for item in manuscript["passages"]):
        raise ValueError("Reader manuscript verses differ from the verified canonical source")
    for entry in (manuscript["artwork"], manuscript["ink"]):
        if sha256((site / entry["path"]).read_bytes()).hexdigest() != entry["sha256"]:
            raise ValueError("Reader manuscript artwork or ink changed")
    ink_path = manuscript["ink"]["path"]
    reader_runtime = ("javascripts/hdc-reader-hero-loader.js", "javascripts/hdc-reader-light.js", "stylesheets/hdc-reader-light.css", "stylesheets/hdc-reader-hub-family.css", ink_path)
    if ink_path not in root_links or new.count(room_gate) != 1:
        raise ValueError("Missing scoped Reader artwork loader or static manuscript layer")
    reader_payload = [(site / path).read_bytes() for path in reader_runtime]
    # Approved Panchang hero has its own demand-only scoped loader/runtime.
    # The existing sky wrapper and original immutable native artwork are
    # already version-pinned by the Home/Find payload and offline graph.
    panchang_runtime = ("javascripts/hdc-panchang-hero-loader.js", "javascripts/hdc-panchang-hero-motion.js", "stylesheets/hdc-panchang-hero-motion.css", "assets/panchang/cloud-sourcegrade-640.webp", "assets/panchang/cloud-sourcegrade-1024.webp")
    if 'h==="#panchang"?"panchang"' not in new:
        raise ValueError("Missing explicitly scoped Panchang hero gate")
    panchang_payload = [(site / path).read_bytes() for path in panchang_runtime]
    library_runtime = ("javascripts/hdc-library-hero-loader.js", "javascripts/hdc-library-hero-motion.js", "stylesheets/hdc-library-hero-motion.css")
    tools_runtime = ("javascripts/hdc-tools-chamber-loader.js", "javascripts/hdc-tools-chamber-motion.js",
                     "stylesheets/hdc-tools-chamber.css", "assets/images/royal-vedic-chamber.webp",
                     "assets/images/royal-vedic-chamber-960.webp")
    library_payload = [(site / path).read_bytes() for path in library_runtime]
    tools_payload = [(site / path).read_bytes() for path in tools_runtime]
    frame_css = "stylesheets/hdc-room-frame.css"
    frame_bytes = (site / frame_css).read_bytes()
    cohesion_css = "stylesheets/hdc-home-room-cohesion.css"
    if cohesion_css not in root_links:
        raise ValueError("Missing approved room cohesion stylesheet")
    cohesion_bytes = (site / cohesion_css).read_bytes()
    if cohesion_css not in shell:
        shell.append(cohesion_css)
    control_depth_css = "stylesheets/hdc-shared-control-depth.css"
    if control_depth_css not in root_links:
        raise ValueError("Missing shared control depth stylesheet")
    control_depth_bytes = (site / control_depth_css).read_bytes()
    if control_depth_css not in shell:
        shell.append(control_depth_css)
    # The seasonal layer is a small, independently versioned offline payload.
    season_runtime = ("javascripts/hdc-seasonal-layer.mjs", "stylesheets/hdc-seasonal-layer.css",
                      "assets/panchang/hero-season-state.mjs")
    if any(path not in root_links for path in season_runtime[:2]):
        raise ValueError("Missing approved seasonal layer loader or stylesheet")
    season_payload = [(site / path).read_bytes() for path in season_runtime]
    season_entry_bytes = (site / "javascripts/hdc-cinematic-review.js").read_bytes()
    if b"/* Load optional season art only on the existing illustrated room routes." not in season_entry_bytes:
        raise ValueError("Missing guarded direct seasonal entrypoint")
    if sum(map(len, season_payload)) > 24 * 1024:
        raise ValueError("Seasonal layer exceeds its bounded offline shell budget")
    for path in season_runtime:
        if path not in shell:
            shell.append(path)
    demand_only = (set(home_runtime) | set(reader_runtime) | set(panchang_runtime) | set(library_runtime) | set(tools_runtime)) - {welcome_asset}
    shell = [path for path in shell if path not in demand_only]
    if reader_asset not in shell:
        shell.append(reader_asset)
    # A lightweight, uncropped derivative of the approved manuscript. Do not
    # precache the full-size Library picture for the cold Darshan route.
    library_thumb = "assets/images/dhc-library-atlas-cd4788ae874d7b78.webp"
    thumb_bytes = (site / library_thumb).read_bytes()
    if library_thumb not in root_links or sha256(thumb_bytes).hexdigest()[:16] != Path(library_thumb).stem.rsplit("-", 1)[-1] or len(thumb_bytes) > 48 * 1024:
        raise ValueError("Missing or incompatible lightweight Library atlas artwork")
    if library_thumb not in shell:
        shell.append(library_thumb)
    lettering_css = "stylesheets/living-light-readable-lettering-e2e42c6ab8762a13.css"
    lettering_bytes = (site / lettering_css).read_bytes()
    if lettering_css not in root_links or sha256(lettering_bytes).hexdigest()[:16] != Path(lettering_css).stem.rsplit("-", 1)[-1]:
        raise ValueError("Missing or incompatible chamber lettering stylesheet")
    if lettering_css not in shell:
        shell.append(lettering_css)
    # Atlas derivatives remain separate from the immutable artwork masters.
    atlas_script = "javascripts/living-light-atlas.js"
    atlas_bytes = (site / atlas_script).read_bytes()
    atlas_paths = sorted(set(re.findall(r'assets/images/dhc-atlas-(?:find|reader|panchang)-(?:320|480|640)-[0-9a-f]{16}\.webp', atlas_bytes.decode())))
    expected_pairs = {(room, str(width)) for room in ("find", "reader", "panchang") for width in (320, 480, 640)}
    if atlas_script not in root_links or len(atlas_paths) != 9 or {(Path(path).stem.split("-")[2], Path(path).stem.split("-")[3]) for path in atlas_paths} != expected_pairs:
        raise ValueError("Missing responsive atlas contract")
    atlas_payload = []
    for path in atlas_paths:
        data = (site / path).read_bytes()
        if sha256(data).hexdigest()[:16] != Path(path).stem.rsplit("-", 1)[-1] or len(data) > 128 * 1024:
            raise ValueError("Unrecognized responsive atlas derivative: " + path)
        atlas_payload.append(data)
    if sum(map(len, atlas_payload)) > 420 * 1024:
        raise ValueError("Atlas image variants exceed the offline shell budget")
    for path in [atlas_script, *atlas_paths]:
        if path not in shell:
            shell.append(path)
    # The original room art and emblem were meant to survive a first offline
    # session. Match the exact approved paths, not an HTML attribute-order regex.
    # The full Library manuscript stays demand-only as required.
    offline_art = (
        "assets/living-light/31adb186ec68cff4.png",
        "assets/living-light/c143acafc1a27244.webp",
        "assets/living-light/cba36562bab55481.webp",
        "assets/living-light/9c861220c8d146bc.webp",
    )
    if not all(path in assets and path in root_links for path in offline_art):
        raise ValueError("Missing approved offline emblem or room artwork")
    if sum((site / path).stat().st_size for path in offline_art) > 1536 * 1024:
        raise ValueError("Approved offline room artwork exceeds shell budget")
    for path in offline_art:
        if path not in shell:
            shell.append(path)
    render_key = sha256(new.encode() + (site / ritual_script).read_bytes() + (site / welcome_asset).read_bytes() + (site / reader_asset).read_bytes() + thumb_bytes + lettering_bytes + atlas_bytes + b"".join(atlas_payload) + b"".join(home_payload) + b"".join(reader_payload) + b"".join(panchang_payload) + b"".join(library_payload) + b"".join(tools_payload) + frame_bytes + cohesion_bytes + control_depth_bytes + b"".join(season_payload) + season_entry_bytes + chooser_payload + before.encode() + json.dumps(assets, sort_keys=True).encode() + json.dumps(shell, separators=(",", ":")).encode()).hexdigest()[:12]
    before = before[:match.start(1)] + json.dumps(shell, separators=(",", ":")) + before[match.end(1):]
    before = before.replace(release_key[0], f'const VERSION = "{render_key}";', 1)
    panchang_dispatch = '    if (url.pathname.includes("/assets/panchang/")) {'
    if before.count(panchang_dispatch) != 1:
        raise ValueError("Missing protected Panchang fetch dispatch")
    before = before.replace(panchang_dispatch, '    if (url.pathname.endsWith("/assets/panchang/hero-sky-state.mjs")) {\n      event.respondWith(networkFirst(request));\n      return;\n    }\n' + panchang_dispatch)
    # The decoration module, stylesheet and helper belong to one shell
    # generation. Do not mix them through background revalidation.
    season_dispatch = '    if (url.pathname.includes("/assets/panchang/")) {'
    if before.count(season_dispatch) != 1:
        raise ValueError("Missing protected seasonal fetch dispatch")
    before = before.replace(season_dispatch, '    if (["/javascripts/hdc-seasonal-layer.mjs", "/stylesheets/hdc-seasonal-layer.css", "/assets/panchang/hero-season-state.mjs"].some(path => url.pathname.endsWith(path))) {\n      event.respondWith(caches.open(SHELL_CACHE).then(async cache => (await cache.match(request)) || fetch(request)));\n      return;\n    }\n' + season_dispatch)
    # Retire archived editorial PDFs from the release artifact only. The
    # historically published documents remain intact in version control.
    for retired in ("assets/pdfs/about-me.pdf", "assets/pdfs/foreword.pdf", "assets/images/signature.png"):
        (site / retired).unlink(missing_ok=True)
    # MkDocs indexed the generated homepage before this installer replaced
    # it. Keep the Find catalogue intact and drop only stale homepage entries
    # from Material's separate navigation search index.
    navigation_index = site / "search" / "search_index.json"
    if navigation_index.exists():
        navigation = json.loads(navigation_index.read_text(encoding="utf-8"))
        navigation["docs"] = [entry for entry in navigation["docs"]
                              if urlsplit(entry["location"]).path not in {"", ".", "./", "index.html"}]
        navigation_index.write_text(json.dumps(navigation, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    fallback.write_text(alias, encoding="utf-8")
    root.write_text(new, encoding="utf-8")
    if __package__:
        from scripts.reader_release import stamp as stamp_reader_release
    else:
        from reader_release import stamp as stamp_reader_release
    stamp_reader_release(site, render_key)
    sw.write_text(before, encoding="utf-8")
    print(f"Installed the approved literal HTML homepage; {len(assets)} exact artworks, {len(root_links)} checked local targets, new tools directory, legacy homepage excluded")


if __name__ == "__main__":
    install(sys.argv[1] if len(sys.argv) > 1 else "site")
