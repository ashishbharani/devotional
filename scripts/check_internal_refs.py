"""Check same-site generated HTML navigation, fragments and emitted assets."""
import argparse
from collections import Counter
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ORIGIN = "https://ashishbharani.github.io"
HOST = "ashishbharani.github.io"
PREFIX = "/devotional/"
ASSETS = {"img": ("src",), "script": ("src",), "source": ("src",),
          "video": ("src", "poster"), "audio": ("src",), "track": ("src",),
          "link": ("href",), "iframe": ("src",), "object": ("data",)}
LINK_TAGS = {"a", "area"}

# These exact routes are useful by direct entry, not destinations to add to
# the ordinary navigation. Preserve them without waiving whole directories.
DIRECT_ENTRY_EXCEPTIONS = {
    "offline/index.html": "Service-worker fallback for unavailable navigation; not a menu destination.",
    "welcome/index.html": "Optional direct-entry dawn scene; Home is the normal landing page.",
}


def classify_orphans(unreachable):
    intentional, unexpected = {}, []
    for name in unreachable:
        if name in DIRECT_ENTRY_EXCEPTIONS:
            intentional[name] = DIRECT_ENTRY_EXCEPTIONS[name]
        else:
            unexpected.append(name)
    return intentional, unexpected



class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.refs = set()
        self.base = None
        self.indexable = True
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        for attr in ("id", "name") if tag == "a" else ("id",):
            if a.get(attr):
                self.ids.add(a[attr])
        if tag == "meta" and (a.get("name") or "").strip().lower() == "robots":
            directives = {part.strip().lower() for part in (a.get("content") or "").split(",")}
            if directives & {"noindex", "none"}:
                self.indexable = False
        if tag == "base" and a.get("href") and self.base is None:
            self.base = a["href"]
        if tag in LINK_TAGS and a.get("href"):
            self.refs.add(("link", a["href"]))
        for attr in ASSETS.get(tag, ()):
            if a.get(attr):
                self.refs.add(("asset", a[attr]))


@lru_cache(maxsize=65536)
def resolve(base, raw):
    if not raw.strip() or raw.strip() == "#":
        return None
    url = urlsplit(urljoin(base, raw.strip()))
    if url.scheme not in ("https", "http") or url.netloc.lower() != HOST:
        return None
    decoded = unquote(url.path)
    if decoded == PREFIX.rstrip("/"):
        decoded = PREFIX
    if not decoded.startswith(PREFIX):
        return None
    path = decoded[len(PREFIX):]
    if path == "" or path.endswith("/"):
        path += "index.html"
    return path, unquote(url.fragment).split(":~:text=", 1)[0]


def audit(build, *, unreachable=None):
    generated = {f.relative_to(build).as_posix(): f for f in build.rglob("*") if f.is_file()}
    if "index.html" not in generated:
        raise ValueError("Generated root page is missing")
    pages, refs = {}, {}
    indexable, edges = set(), {}
    for name, source in sorted(generated.items()):
        if not name.endswith(".html"):
            continue
        page = Page(source.read_text(encoding="utf-8"))
        base = ORIGIN + PREFIX + (name[:-len("index.html")] if name == "index.html" or name.endswith("/index.html") else name)
        refs[name] = (urljoin(base, page.base) if page.base else base, page.refs)
        pages[name] = page.ids
        if page.indexable:
            indexable.add(name)
        if unreachable is not None:
            edges[name] = set()
    problems = set()
    for source, (base, unresolved) in refs.items():
        for role, raw in unresolved:
            try:
                local = resolve(base, raw)
            except ValueError:
                problems.add(("invalid reference", source, raw))
                continue
            if local is None:
                continue
            target, fragment = local
            if target not in generated and target + "/index.html" in generated:
                target += "/index.html"
            if target not in generated:
                problems.add(("missing " + ("route" if role == "link" else "asset"), source, raw))
            elif (fragment and fragment.lower() != "top" and target in pages
                  and fragment not in pages[target]):
                problems.add(("missing HTML fragment", source, raw))
            elif unreachable is not None and role == "link" and target in pages and source != target:
                edges[source].add(target)
    if unreachable is not None:
        # Walk actual HTML links out from Home. Internal links from another
        # unreachable page, a self link, and asset references do not make a
        # page discoverable. A noindex page can still provide a real link.
        visited = {"index.html"}
        pending = ["index.html"]
        while pending:
            source = pending.pop()
            new = edges[source] - visited
            visited.update(new)
            pending.extend(new)
        unreachable.extend(sorted(indexable - visited))
    return len(pages), sorted(problems)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    parser.add_argument("--orphan-report", type=Path, help="Write the full sorted list of indexable pages without a static path from Home.")
    args = parser.parse_args()
    unreachable = []
    n, issues = audit(args.build, unreachable=unreachable)
    print(f"Checked {n:,} generated HTML pages; {len(issues):,} internal-reference violations.")
    for category, count in Counter(x[0] for x in issues).most_common():
        print(f"{category}: {count}")
    for reason, source, ref in issues[:35]:
        print(f"{reason}: {source} -> {ref!r}")
    print(f"Static Home-to-page navigation: {len(unreachable):,} indexable pages not reached by HTML links.")
    if args.orphan_report:
        args.orphan_report.write_text("".join(name + "\n" for name in unreachable), encoding="utf-8")
    intentional, unexpected = classify_orphans(unreachable)
    for name, reason in intentional.items():
        print(f"  deliberate direct entry: {name} ({reason})")
    for name in unexpected[:25]:
        print(f"  unexpected unreachable page: {name}")
    if len(unexpected) > 25:
        print(f"  ({len(unexpected) - 25:,} additional unexpected pages not shown; use --orphan-report for the full list.)")
    if issues or unexpected:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
