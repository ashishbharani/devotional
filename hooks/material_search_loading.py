"""Content-addressed variants of Material's pinned 9.7.7 search startup."""
from hashlib import sha256
from pathlib import Path
import re

UPSTREAM = "assets/javascripts/bundle.d7400e89.min.js"
UPSTREAM_DIGEST = "f288ab99e197c406766aea4581ba6e902d7d0e28c013bdd3cd3fab6cc77fb7c8"
LAZY_PATCHES = (
    # Use the existing search toggle, including keyboard activation, instead of
    # initializing the index as soon as an HTTP(S) page loads.
    (b'L($(location.protocol!=="file:"),Je("search"))', b'Je("search")'),
    # Subscribe to the shared index only after a non-empty highlight parameter.
    (b'z([t,r.pipe(Q(we()),g(o=>!!o.searchParams.get("h")))])',
     b'r.pipe(Q(we()),g(o=>!!o.searchParams.get("h")),b(n=>t.pipe(m(o=>[o,n]))))'),
    # Origin-local root paths survive instant pushState. Reassigning a loaded
    # stylesheet's href would otherwise request the same shared CSS twice.
    (b't[r]=t[r];break}}return $(e)}function bs(e)',
     b'if(!(r==="href"&&t instanceof HTMLLinkElement&&t.rel==="stylesheet"&&o.startsWith("/")))t[r]=t[r];break}}return $(e)}function bs(e)'),
)
INPUT_PATCH = (
    # Material 9.7.7 observes keyup and focus but not input. A paste, speech
    # input or browser fill after the lazy worker is ready otherwise never
    # reaches native documentation search until another key is pressed.
    # Keep the original triggers and distinct-value filtering.
    (b'L(t.pipe(Re(zt)),h(e,"keyup"),o).pipe(m(()=>e.value),Y())',
     b'L(t.pipe(Re(zt)),h(e,"keyup"),h(e,"input"),o).pipe(m(()=>e.value),Y())'),
)
NAVIGATION_PATCH = (
    # Material 9.7.7's location subject is unseeded. Seed only the pathname
    # distinct operator and drop the seed emission, not actual history events.
    # Otherwise the first native fragment popstate fetches/replaces its own DOM.
    (b'let s=t.pipe(ne("pathname"),b(a=>xr(a,{progress$:o})', b'let s=t.pipe(Q(we()),ne("pathname"),g((a,c)=>c>0),b(a=>xr(a,{progress$:o})'),
    # Same-document nonempty fragment links retain native focus/scroll/history.
    # Cross-page and query navigation, modifier and target behavior are unchanged.
    (b'let o=new URL(r.href);return o.search=o.hash="",t.has(`${o}`)?(e.preventDefault(),$(r)):y',
     b'let o=new URL(r.href),n=we();if(o.hash&&o.origin===n.origin&&o.pathname===n.pathname&&o.search===n.search)return y;return o.search=o.hash="",t.has(`${o}`)?(e.preventDefault(),$(r)):y'),
    # After an instant document injection, the location-only scroll branch
    # otherwise re-clicks a native hash with null history state (duplicate
    # popstate). Let native fragments scroll/focus themselves; keep the real
    # injected-document branch, non-null history offsets and no-hash unchanged.
    (b's.pipe(b(()=>t),ne("hash"))',
     b's.pipe(b(()=>t),ne("hash"),g(a=>history.state!==null||!a.hash))'),
)
# Preserve all existing search patches in their original order.
PATCHES = LAZY_PATCHES[:2] + INPUT_PATCH + LAZY_PATCHES[2:] + NAVIGATION_PATCH
SITE_SCRIPT = re.compile(
    r'(<script src="[^"<>]*?assets/javascripts/)bundle[.]d7400e89[.]min[.]js("></script>)'
)


def prepare(source: bytes, *, lazy: bool = True) -> tuple[str, bytes]:
    """Fail on upstream drift; never silently ship a partially patched bundle."""
    if sha256(source).hexdigest() != UPSTREAM_DIGEST:
        raise ValueError("Material search needs review for the current upstream bundle")
    for before, after in (PATCHES if lazy else INPUT_PATCH + NAVIGATION_PATCH):
        if source.count(before) != 1:
            raise ValueError("Material search patch site is not unique")
        source = source.replace(before, after, 1)
    digest = sha256(source).hexdigest()[:16]
    profile = "lazy" if lazy else "input"
    return f"bundle.hdc-{profile}-{digest}.min.js", source


def rewrite_page(output: str, name: str) -> str:
    """Change the Material script URL, not text nor literal Home or worker URLs."""
    return SITE_SCRIPT.sub(lambda match: match[1] + name + match[2], output)


def publish(site: Path, variant: tuple[str, bytes], *, lazy: bool = True) -> None:
    name, data = variant
    if prepare((site / UPSTREAM).read_bytes(), lazy=lazy) != variant:
        raise ValueError("Generated Material bundle differs from the prepared source")
    (site / "assets" / "javascripts" / name).write_bytes(data)


# Find-only startup: bounded groups of existing contiguous classic scripts.
# Preload at their existing parser positions, preserving execution order, URLs
# and every DOMContentLoaded consumer. No speculative catalogue/remote traffic.
FIND_PRELOAD_GROUPS = (
    ("universal-search.js", "section-pager.js", "navigation.js", "dhc-room-resume.js", "abp-transliterate.js", "abp-i18n.js", "reader-translations.js", "abp-firebase-config.js"),
    ("hdc-personal-routine.js", "hdc-practice-time.js", "hdc-weekly-devotion.js", "hdc-private-notes.js", "hdc-saved-shelf.js", "hdc-reader-backup.js", "hdc-reading-plans.js", "hdc-offline-shelf.js", "hdc-artwork-detail.js"),
)

def preload_find_startup(output: str) -> str:
    """Only the complete, reviewed Find profile calls this helper."""
    for group in FIND_PRELOAD_GROUPS:
        tags = [f'<script src="../javascripts/{name}"></script>' for name in group]
        if any(output.count(tag) != 1 for tag in tags):
            raise ValueError("Find startup script group drifted")
        positions = [output.index(tag) for tag in tags]
        if any(end < start + len(tag) or output[start + len(tag):end].strip()
               for start, tag, end in zip(positions, tags, positions[1:])):
            raise ValueError("Find startup scripts must remain contiguous and ordered")
        prefix = ''.join(
            f'<link rel="preload" as="script" href="../javascripts/{name}" media="(scripting: enabled)">'
            for name in group
        )
        if any(f'rel="preload" as="script" href="../javascripts/{name}"' in output for name in group):
            raise ValueError("Find startup script already preloaded")
        output = output.replace(tags[0], prefix + tags[0], 1)
    return output
