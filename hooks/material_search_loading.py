"""Content-addressed staging variant of Material's pinned 9.7.7 search startup."""
from hashlib import sha256
from pathlib import Path
import re

UPSTREAM = "assets/javascripts/bundle.d7400e89.min.js"
UPSTREAM_DIGEST = "f288ab99e197c406766aea4581ba6e902d7d0e28c013bdd3cd3fab6cc77fb7c8"
PATCHES = (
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
SITE_SCRIPT = re.compile(
    r'(<script src="[^"<>]*?assets/javascripts/)bundle[.]d7400e89[.]min[.]js("></script>)'
)


def prepare(source: bytes) -> tuple[str, bytes]:
    """Fail on upstream drift; never silently ship a partially patched bundle."""
    if sha256(source).hexdigest() != UPSTREAM_DIGEST:
        raise ValueError("Material lazy search needs review for the current upstream bundle")
    for before, after in PATCHES:
        if source.count(before) != 1:
            raise ValueError("Material lazy search patch site is not unique")
        source = source.replace(before, after, 1)
    digest = sha256(source).hexdigest()[:16]
    return f"bundle.hdc-lazy-{digest}.min.js", source


def rewrite_page(output: str, name: str) -> str:
    """Change the Material script URL, not text nor literal Home or worker URLs."""
    return SITE_SCRIPT.sub(lambda match: match[1] + name + match[2], output)


def publish(site: Path, variant: tuple[str, bytes]) -> None:
    name, data = variant
    if prepare((site / UPSTREAM).read_bytes()) != variant:
        raise ValueError("Generated Material bundle differs from the prepared source")
    (site / "assets" / "javascripts" / name).write_bytes(data)
