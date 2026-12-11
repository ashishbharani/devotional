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


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.refs = set()
        self.base = None
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        for attr in ("id", "name") if tag == "a" else ("id",):
            if a.get(attr):
                self.ids.add(a[attr])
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


def audit(build):
    generated = {f.relative_to(build).as_posix(): f for f in build.rglob("*") if f.is_file()}
    if "index.html" not in generated:
        raise ValueError("Generated root page is missing")
    pages, refs = {}, {}
    for name, source in sorted(generated.items()):
        if not name.endswith(".html"):
            continue
        page = Page(source.read_text(encoding="utf-8"))
        base = ORIGIN + PREFIX + (name[:-len("index.html")] if name == "index.html" or name.endswith("/index.html") else name)
        refs[name] = (urljoin(base, page.base) if page.base else base, page.refs)
        pages[name] = page.ids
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
    return len(pages), sorted(problems)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    args = parser.parse_args()
    n, issues = audit(args.build)
    print(f"Checked {n:,} generated HTML pages; {len(issues):,} internal-reference violations.")
    for category, count in Counter(x[0] for x in issues).most_common():
        print(f"{category}: {count}")
    for reason, source, ref in issues[:35]:
        print(f"{reason}: {source} -> {ref!r}")
    if issues:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
