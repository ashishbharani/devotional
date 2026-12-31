"""Post-build smoke checks for the generated static site."""

from __future__ import annotations

from collections import Counter
import html
import hashlib
import json
import math
import re
from pathlib import Path


SITE_NAME = "Divine Hindu Cosmos"
ROUTES = (
    "",
    "foreword",
    "disclaimer",
    "find",
    "a-z",
    "library",
    "vrat-katha-parayan",
    "master-index",
    "japa-counter",
    "favourites",
    "panchang",
    "hindu-calendar",
    "date-converter",
    "tools/indian-ephemeris",
    "tools/feedback",
    "offline",
)


def require(condition: bool, message: str, errors: list[str]) -> None:
    if not condition:
        errors.append(message)


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    site = root / "site"
    errors: list[str] = []

    for route in ROUTES:
        page = site / route / "index.html" if route else site / "index.html"
        require(page.is_file(), f"missing route /{route}/", errors)

    home = (site / "index.html").read_text(encoding="utf-8")
    require('<h1 id="udhc-title" tabindex="-1">DIVINE HINDU COSMOS</h1>' in home,
            "requested royal-homepage title is missing", errors)
    require(SITE_NAME in home, "canonical site branding is missing from the homepage", errors)
    require(f"<title>{SITE_NAME}</title>" in home, "homepage browser title is incorrect", errors)
    require('<meta name="author" content="Ashish Bharani">' in home, "public author metadata is incorrect", errors)
    require(f'<meta name="application-name" content="{SITE_NAME}">' in home, "application-name metadata is incorrect", errors)
    require(f'<meta name="apple-mobile-web-app-title" content="{SITE_NAME}">' in home, "Apple app title metadata is incorrect", errors)
    require(f'<meta property="og:site_name" content="{SITE_NAME}">' in home, "Open Graph site name is incorrect", errors)
    require(f'<meta property="og:title" content="{SITE_NAME}">' in home, "homepage Open Graph title is incorrect", errors)
    require(f'<meta name="twitter:title" content="{SITE_NAME}">' in home, "homepage Twitter title is incorrect", errors)
    require(home.count('<details class="abp-home-index') == 3, "homepage must have matching Today Panchang, Library and Devotional Works disclosures", errors)
    require("TODAY PANCHANG" in home and 'aria-expanded="false"' in home, "accessible Today Panchang disclosure is missing", errors)
    require('class="abp-home-index abp-home-library"' in home, "homepage Library disclosure is missing", errors)
    require('<details class="abp-home-index"' in home, "homepage index is not a native details element", errors)
    require('<details class="abp-home-index" open' not in home, "homepage Devotional Works control must start collapsed", errors)
    require('<details class="abp-home-index abp-home-library" open' not in home, "homepage Library control must start collapsed", errors)
    require('data-i18n="index">Devotional Works</span>' in home, "Devotional Works label is missing", errors)
    for route in ("foreword/", "disclaimer/", "find/", "a-z/", "library/", "master-index/"):
        require(f'href="{route}"' in home, f"homepage does not link to {route}", errors)
    require('href="japa-counter/"' in home, "homepage does not link to the Japa counter", errors)
    require('href="tools/indian-ephemeris/"' in home, "homepage does not link to Indian Ephemeris", errors)
    require('data-panchang-view="summary"' in home, "homepage Panchang summary is missing", errors)
    for event in ("sunrise", "sunset", "moonrise", "moonset"):
        require(f'data-panchang-field="{event}"' in home, f"homepage Panchang missing {event}", errors)
    for route in ("panchang/", "hindu-calendar/", "date-converter/"):
        require(f'href="{route}"' in home, f"homepage Panchang does not link to {route}", errors)
    require('class="abp-home-utility"' in home, "homepage Japa utility control is missing", errors)
    require("Save for Offline" not in home, "retired offline UI remains on the homepage", errors)

    for route in ROUTES:
        page_path = site / route / "index.html" if route else site / "index.html"
        rendered = page_path.read_text(encoding="utf-8")
        title_match = re.search(r"<title>(.*?)</title>", rendered, re.DOTALL)
        title = html.unescape(title_match.group(1).strip()) if title_match else ""
        require(title == SITE_NAME if not route else title.endswith(f" | {SITE_NAME}"), f"browser title convention is incorrect for /{route}/: {title!r}", errors)
        require(f'<meta property="og:site_name" content="{SITE_NAME}">' in rendered, f"Open Graph site name is incorrect for /{route}/", errors)
        require(f'<meta property="og:title" content="{html.escape(title, quote=True)}">' in rendered, f"Open Graph title is incorrect for /{route}/", errors)
        require(f'<meta name="twitter:title" content="{html.escape(title, quote=True)}">' in rendered, f"Twitter title is incorrect for /{route}/", errors)
        schema_match = re.search(r'<script type="application/ld\+json">\s*(.*?)\s*</script>', rendered, re.DOTALL)
        require(bool(schema_match), f"structured data is missing for /{route}/", errors)
        if schema_match:
            schema = json.loads(schema_match.group(1))
            require(schema.get("name") == title, f"structured data page name is incorrect for /{route}/", errors)
            require(schema.get("isPartOf", {}).get("name") == SITE_NAME, f"structured data site name is incorrect for /{route}/", errors)

    directory = (site / "a-z" / "index.html").read_text(encoding="utf-8")
    require('id="abp-directory-results"' in directory, "A-Z results region is missing", errors)
    require('data-index="../assets/works-index.json"' in directory, "A-Z does not use the canonical work index", errors)

    japa = (site / "japa-counter" / "index.html").read_text(encoding="utf-8")
    for element_id in (
        "abp-japa-count",
        "abp-japa-malas",
        "abp-japa-tap",
        "abp-japa-undo",
        "abp-japa-reset",
        "abp-japa-dialog",
    ):
        require(f'id="{element_id}"' in japa, f"Japa control #{element_id} is missing", errors)

    index_path = site / "assets" / "works-index.json"
    edition = json.loads((root / "data" / "hdc-v15-edition.json").read_text(encoding="utf-8"))
    overlay = json.loads((root / "data" / "worldwide-works.json").read_text(encoding="utf-8"))["records"]
    expected_extensions = {"HDL2-CWID-" + hashlib.sha256(("worldwide:" + row["id"]).encode()).hexdigest()[:20].upper():
                           (row["category"], [tag["code"] for tag in row["countries"]]) for row in overlay}
    expected_works = edition["work_count"] + len(overlay)
    require(hashlib.sha256((root / "data" / "collection.json").read_bytes()).hexdigest() == edition["candidate_sha256"],
            "catalogue bytes do not match the verified edition manifest", errors)
    require(index_path.is_file(), "canonical works index is missing", errors)
    if index_path.is_file():
        works = json.loads(index_path.read_text(encoding="utf-8"))
        require(len(works.get("works", [])) == expected_works, f"works index count is not {expected_works:,}", errors)
        require(bool(works.get("places")), "works index has no canonical locations", errors)
        ids = [work[6] for work in works.get("works", []) if len(work) > 6]
        require(len(ids) == expected_works, "not every indexed work has a canonical ID", errors)
        require(len(set(ids)) == len(ids), "canonical work IDs are not unique", errors)
        require(all(work_id.startswith("HDL2-CWID-") for work_id in ids), "canonical work ID format is invalid", errors)
        actual_counts = Counter(str(works["places"][work[5]][1]) for work in works["works"] if len(work) == 7)
        require(dict(actual_counts) == edition["verified_category_counts"],
                "indexed v15 works per category differ from the edition manifest", errors)
        require(works.get("countries", {}).get("baseline") == "IN", "verified v15 edition must be classified India", errors)
        actual_extensions = {work[6]: (works["places"][work[5]][1], work[7]) for work in works["works"] if len(work) > 7}
        require(actual_extensions == expected_extensions, "worldwide country extensions disagree with reviewed overlay", errors)
        for place, *_ in works.get("places", [])[:: max(1, len(works.get("places", [])) // 6)]:
            path = place.split("#", 1)[0].strip("/")
            require((site / path / "index.html").is_file(), f"canonical work location is missing: {path}", errors)

    worker = (site / "sw.js").read_text(encoding="utf-8")
    require("stylesheets/feedback.css" in worker, "feedback stylesheet missing from PWA shell", errors)
    require("addEventListener(\"fetch\"" in worker, "PWA worker has no fetch handler", errors)
    require('startsWith("abp-")' in worker, "worker does not retire only legacy abp-* caches", errors)
    require("assets/works-index.json" not in worker.split("const scopeUrl", 1)[0], "full works index was precached", errors)
    require("ephemeris/vendor" not in worker.split("const scopeUrl", 1)[0], "large ephemeris assets must not be precached", errors)
    ephemeris = (site / "tools" / "indian-ephemeris" / "index.html").read_text(encoding="utf-8")
    require("data-ephemeris" in ephemeris and "abp-ephemeris.js" in ephemeris, "ephemeris root or lazy loader missing", errors)
    for asset in (
        "assets/ephemeris/ephemeris-app.mjs", "assets/ephemeris/ephemeris-worker.mjs",
        "assets/ephemeris/vendor/swiss-0.2.2/wasm/swisseph.wasm",
        "assets/ephemeris/vendor/data-0.2.2/sepl_18.se1", "assets/ephemeris/vendor/data-0.2.2/semo_18.se1",
        "stylesheets/ephemeris.css",
    ):
        require((site / asset).is_file(), f"ephemeris asset missing: {asset}", errors)
    manifest_path = site / "manifest.webmanifest"
    require(manifest_path.is_file(), "PWA manifest was not generated", errors)
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        require(manifest.get("name") == SITE_NAME, "manifest full name is incorrect", errors)
        require(manifest.get("short_name") == "Divine Hindu Cosmos", "manifest short name is incorrect", errors)
        require(manifest.get("start_url") == "/devotional/", "manifest start_url is not /devotional/", errors)
        require(manifest.get("scope") == "/devotional/", "manifest scope is not /devotional/", errors)
        require(manifest.get("display") == "standalone", "manifest is not standalone", errors)
        for icon in manifest.get("icons", []):
            require((site / icon.get("src", "")).is_file(), f"manifest icon is missing: {icon.get('src')}", errors)
    require(not (site / "assets" / "offline-packs.json").exists(), "retired offline packs were generated", errors)

    favourites = (site / "favourites" / "index.html").read_text(encoding="utf-8")
    require('id="abp-favourites-page"' in favourites, "My Favourites application root is missing", errors)
    require('id="account"' in favourites, "My Favourites account section is missing", errors)
    from firebase_fresh_release_contract import mode as fresh_account_mode, validate_site as validate_fresh_account
    if fresh_account_mode():
        try:
            validate_fresh_account(site)
        except (OSError, ValueError, KeyError) as error:
            errors.append(f"Exact fresh account release contract: {error}")
    else:
        require("abp-firebase-config.js" in favourites, "Firebase configuration module is not loaded", errors)
        require("abp-favourites.js" in favourites, "favourites module is not loaded", errors)
        require(not re.search(r"firebase-account-(?:config|core)-[0-9a-f]{64}\.js", favourites), "Fresh Firebase entry must stay disabled without exact owner gate", errors)

    panchang = (site / "panchang" / "index.html").read_text(encoding="utf-8")
    require('data-panchang-view="full"' in panchang, "Full Panchang application root is missing", errors)
    require("abp-panchang.js" in panchang, "Panchang loader is not included", errors)
    require('data-date-shift="-1"' in panchang and 'data-date-shift="1"' in panchang, "Panchang day navigation is missing", errors)
    for page in (home, panchang):
        require("SHUBH MUHURTA" in page and "data-panchang-muhurtas" in page, "dedicated Shubh Muhurta section is missing", errors)
        require("data-panchang-tithis" in page, "full Tithi timeline is missing", errors)
    require('data-panchang-field="moonrise"' in home and 'data-panchang-field="moonset"' in home, "homepage Moonrise/Moonset tiles are missing", errors)
    calendar = (site / "hindu-calendar" / "index.html").read_text(encoding="utf-8")
    require('data-panchang-view="calendar"' in calendar, "Hindu calendar application root is missing", errors)
    require("data-calendar-grid" in calendar, "Hindu calendar grid is missing", errors)
    converter = (site / "date-converter" / "index.html").read_text(encoding="utf-8")
    require('data-panchang-view="converter"' in converter, "Date converter application root is missing", errors)
    require("data-convert-gregorian-button" in converter, "Gregorian converter is missing", errors)
    require("data-convert-hindu-button" in converter, "Hindu converter is missing", errors)
    for asset in (
        "assets/panchang/panchang-engine.mjs",
        "assets/panchang/panchang-app.mjs",
        "assets/panchang/panchang-adapter.mjs",
        "assets/panchang/date-time.mjs",
        "assets/panchang/festival-rules.mjs",
        "assets/panchang/settings.mjs",
        "assets/panchang/festival-links.mjs",
        "assets/panchang/astronomy.mjs",
        "assets/panchang/tithi.mjs",
        "assets/panchang/muhurta.mjs",
        "assets/panchang/panchang-display.mjs",
        "assets/panchang/regional-festival-references.mjs",
        "assets/panchang/regional-festival-references.retry.mjs",
        "assets/panchang/panchang-worker.mjs",
        "assets/panchang/panchang-client.mjs",
    ):
        require((site / asset).is_file(), f"Panchang asset is missing: {asset}", errors)
        require(asset in worker, f"Panchang asset not in versioned offline shell: {asset}", errors)

    # Some canonical section URLs are intentionally empty, and glob order can
    # differ by filesystem. Check an actual generated work section instead.
    sample_html = next((
        rendered for entry in sorted(site.glob("categories/*/*/index.html"))
        if 'class="abp-work-title"' in (rendered := entry.read_text(encoding="utf-8"))
    ), "")
    require(bool(sample_html), "no populated generated work group found", errors)
    require('data-work-id="HDL2-CWID-' in sample_html, "generated work rows do not emit canonical IDs", errors)
    require('class="abp-favourite"' in sample_html, "generated work rows have no favourite control", errors)

    rules = (root / "firestore.rules").read_text(encoding="utf-8")
    require("request.auth != null && request.auth.uid == uid" in rules, "Firestore rules do not isolate each user", errors)
    require("allow read, write: if false" in rules, "Firestore rules have no default deny", errors)

    # Validate the actual published launcher icon, not merely PNG dimensions.
    from pwa_icon import BACKGROUND, MASKABLE_FILL, decode_rgba_png, enlarge_maskable_icon
    brand = site / "assets" / "images" / "hdc-brand"
    source_icon = brand / "icon-512.png"
    enlarged_icon = brand / "icon-maskable-512-v2.png"
    require(source_icon.is_file() and enlarged_icon.is_file(),
            "approved PWA source or enlarged maskable icon is missing", errors)
    if source_icon.is_file() and enlarged_icon.is_file():
        generated = enlarged_icon.read_bytes()
        require(generated == enlarge_maskable_icon(source_icon.read_bytes()),
                "published Android maskable icon differs from reviewed 72% artwork", errors)
        width, height, pixels = decode_rgba_png(generated)
        require((width, height) == (512, 512), "maskable launcher icon must be 512x512", errors)
        require(pixels[:4] == bytes((*BACKGROUND, 255)),
                "maskable icon must retain the full-bleed burgundy background", errors)
    manifest = json.loads((site / "manifest.webmanifest").read_text(encoding="utf-8"))
    # Retain the original full-motif launcher bytes for compatibility. Active
    # v2 any/maskable variants retain the approved source in tested safe zones.
    from hashlib import sha256
    tab_asset = "assets/living-light/31adb186ec68cff4.png"
    tab_source = site / tab_asset
    require(tab_source.is_file(), "reviewed tab artwork is missing", errors)
    if tab_source.is_file():
        require(sha256(tab_source.read_bytes()).hexdigest() == "31adb186ec68cff43440efac1abaaec547d698dc8c8eb3a20de247ca7860171c",
                "browser-tab artwork changed, review launcher artwork", errors)
    legacy_icons = [
        ("pwa-sapphire-192-31adb186-v1.png", 192, "359337f74493aafa455f79e48e9ab2c0e54a76f38183174942903e29a388e804"),
        ("pwa-sapphire-512-31adb186-v1.png", 512, "214794dc2b6f2abeb2af0107a9d01901da0ef56ff9b4f426541c1fd7bc96a9cd"),
    ]
    require(all(manifest.get(key) == "/devotional/" for key in ("id", "start_url", "scope")),
            "PWA install identity changed", errors)
    worker = (site / "sw.js").read_text(encoding="utf-8")
    actual = [(icon.get("src"), icon.get("sizes"), icon.get("type"), icon.get("purpose", "any"))
              for icon in manifest.get("icons", [])]
    active_icons = [
        ("pwa-sapphire-192-31adb186-v2.png", 192, "any", "8f99ebbb163965b205185083b0663f2bc42712f248317300435573340f5f45ee"),
        ("pwa-sapphire-512-31adb186-v2.png", 512, "any", "920e0d0045fecddfa3373d00606cc34388bcad6dbb49d66e03240c42e28b0e9f"),
        ("pwa-sapphire-maskable-192-31adb186-v2.png", 192, "maskable", "f99cddf0d39c72a0bb3d12c2f4a7f36641cb7a2e5c2a38ba52f5c528a5b9c0f4"),
        ("pwa-sapphire-maskable-512-31adb186-v2.png", 512, "maskable", "7075d41c2f2087de9db071546accec3a56ff138024d73a519671959789a8488b"),
    ]
    require(actual == [(f"assets/images/hdc-brand/{name}", f"{size}x{size}", "image/png", purpose)
                       for name, size, purpose, _ in active_icons],
            "PWA manifest must point to the exact approved safe-zone sapphire variants", errors)
    icon_assets = active_icons + [
        ("apple-touch-sapphire-180-31adb186-v2.png", 180, "apple", "05afd22275a8f0fa1c4dc2bad50b2fccdcdb0a6ccdff18c184ad21310f658e7a"),
        ("favicon-sapphire-48-31adb186-v2.png", 48, "favicon", "5121de76c580fc50ba504512e7237d58db9745e1e80b276e6f7085ccca955e75"),
    ]
    for name, size, purpose, digest in icon_assets:
        file = brand / name
        require(file.is_file(), f"active PWA icon missing: {name}", errors)
        in_shell = f"assets/images/hdc-brand/{name}" in worker
        require(in_shell == (purpose != "maskable"),
                f"active icon cache policy differs from the reviewed shell/demand split: {name}", errors)
        if not file.is_file():
            continue
        data = file.read_bytes()
        width, height, pixels = decode_rgba_png(data)
        require((width, height) == (size, size), f"bad active PWA icon dimensions: {name}", errors)
        require(sha256(data).hexdigest() == digest and all(a == 255 for a in pixels[3::4]),
                f"active icon must match reviewed opaque sapphire rendition: {name}", errors)
        blue = sum(b > r and b > g and b-r > 20 for r,g,b in zip(pixels[::4],pixels[1::4],pixels[2::4]))/(width*height)
        require(blue > .68, f"active icon is no longer sapphire-dominant: {name}", errors)
    source_path = brand / "pwa-tab-512-31adb186-v1.png"
    require(source_path.is_file(), "approved original transparent emblem missing", errors)
    if source_path.is_file():
        source_bytes = source_path.read_bytes()
        require(sha256(source_bytes).hexdigest() == "f3f53797044176717ae598699fc5be4d574e07b682fe93c19d8cdc08228dbd6c",
                "approved source emblem bytes changed", errors)
        w,h,source = decode_rgba_png(source_bytes)
        radius = max(math.hypot(i%w+.5-w/2,i//w+.5-h/2)/w for i,alpha in enumerate(source[3::4]) if alpha)
        require((w,h)==(512,512) and radius*.76+2/512<.5 and radius*.64+2/512<.4,
                "approved scaled emblem fails conservative any/maskable safe circle", errors)
    for name, size, digest in legacy_icons:
        file = brand / name
        require(file.is_file(), f"legacy PWA icon missing: {name}", errors)
        require((brand / f"pwa-shrine-{size}-burgundy-v2.png").is_file(),
                f"previous launcher artwork must remain available: {size}", errors)
        if not file.is_file():
            continue
        data = file.read_bytes()
        width, height, pixels = decode_rgba_png(data)
        require((width, height) == (size, size), f"bad PWA icon dimensions: {name}", errors)
        require(sha256(data).hexdigest() == digest and all(a == 255 for a in pixels[3::4]),
                f"launcher image must match the reviewed opaque sapphire rendition: {name}", errors)
        foreground = brand / f"pwa-tab-{size}-31adb186-v1.png"
        require(foreground.is_file(), f"original transparent launcher must remain available: {size}", errors)
        if foreground.is_file():
            fw, fh, source = decode_rgba_png(foreground.read_bytes())
            require((fw, fh) == (size, size) and 0 in source[3::4] and 255 in source[3::4],
                    f"unexpected original launcher dimensions or alpha: {size}", errors)
            require((fw, fh) == (width, height) and all(
                        pixels[i:i+3] == source[i:i+3] for i in range(0,len(source),4) if source[i+3] == 255),
                    f"opaque emblem pixels changed rather than just the background: {size}", errors)
        require(pixels[2] > pixels[1] > pixels[0] and pixels[2] < 100,
                f"launcher backing is not dark sapphire at the corner: {size}", errors)
    require("assets/images/hdc-brand/pwa-shrine-maskable-512-v1.png" not in worker,
            "retired burgundy-backed shrine must not be in the offline install shell", errors)
    require(MASKABLE_FILL >= .7, "maskable artwork is still too small", errors)

    stylesheet = (site / "stylesheets" / "abp.css").read_text(encoding="utf-8")
    require(".md-header__title { display: none; }" not in stylesheet, "mobile CSS still hides the site name", errors)

    retired_public_patterns = (
        r"hindu (?:devotional|divine) collections?\b",
        r"hindu\s+divine\s+cosmos",
        r"hindu%20divine%20cosmos",
        r"hindudivinecosmos@gmail\.com",
        r"hindu devotional library",
        r"ultimate hindu devotional collections?",
        r"\budhc\b",
        r"\buhdc\b",
        "advocate ashish bharani",
        "aadvocte ashish bharani",
        "advovate ashish bharani",
        "adv. ashish bharani",
        "adv ashish bharani",
        "made with material for mkdocs",
    )
    for page in site.rglob("*.html"):
        rendered = page.read_text(encoding="utf-8").lower()
        if page == site / "index.html":
            # Homepage CSS/ARIA identifiers are not visitor-facing old branding.
            rendered = rendered.replace("udhc-", "homepage-")
        for retired in retired_public_patterns:
            if retired == retired_public_patterns[0] and page.relative_to(site).parts[0] == "development":
                continue
            require(not re.search(retired, rendered), f"retired public branding remains in {page.relative_to(site)}: {retired}", errors)

    if errors:
        print("Site smoke-check failures:")
        print("\n".join(f"- {error}" for error in errors))
        return 1
    print(f"Site smoke checks passed: {len(ROUTES)} routes, {expected_works:,} canonical work IDs, Panchang, favourites and scoped PWA shell")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
