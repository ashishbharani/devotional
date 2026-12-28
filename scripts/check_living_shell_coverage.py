"""Verify all generated Living Light routes share exact direct navigation targets."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
import argparse

SITE = "https://ashishbharani.github.io/devotional/"
NAV = ["#darshan", "find/", "library/", "reader/", "panchang/", "tools/"]


class Page(HTMLParser):
    def __init__(self, doc):
        super().__init__()
        self.on_rail = False
        self.on_mobile = False
        self.rails = 0
        self.mobile_rails = 0
        self.targets = []
        self.mobile_targets = []
        self.current = 0
        self.mobile_current = 0
        self.home = []
        self.sign_in = []
        self.feed(doc)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = a.get("class", "").split()
        if tag == "nav" and "ll-primary-rail" in classes:
            self.on_rail = True
            self.rails += 1
        if tag == "nav" and "ll-mobile-rooms" in classes:
            self.on_mobile = True
            self.mobile_rails += 1
        if tag == "a":
            if self.on_mobile:
                self.mobile_targets.append(a.get("href"))
                self.mobile_current += a.get("aria-current") is not None
            if "hdc-brand-home" in classes:
                self.home.append(a.get("href"))
            if self.on_rail:
                self.targets.append(a.get("href"))
                self.current += a.get("aria-current") is not None
            if "ll-header-sign-in" in classes:
                self.sign_in.append(a.get("href"))

    def handle_endtag(self, tag):
        if tag == "nav":
            self.on_rail = False
            self.on_mobile = False


def main(site):
    seen = 0
    for file in sorted(site.rglob("*.html")):
        raw = file.read_text(encoding="utf-8")
        if 'name="hdc-cinematic-review"' not in raw or file in (site / "index.html", site / "404.html"):
            continue
        url = urljoin(SITE, file.relative_to(site).as_posix()[:-len("index.html")])
        page = Page(raw)
        assert page.rails == 1 and len(page.targets) == 6 and page.current <= 1, file
        assert [urljoin(url, x) for x in page.targets] == [urljoin(SITE, x) for x in NAV], file
        assert page.mobile_rails == 1 and len(page.mobile_targets) == 6 and page.mobile_current <= 1, file
        assert [urljoin(url, x) for x in page.mobile_targets] == [urljoin(SITE, x) for x in NAV], file
        assert [urljoin(url, x) for x in page.home] == [SITE], file
        assert [urljoin(url, x) for x in page.sign_in] == [SITE + "favourites/#account"], file
        seen += 1
    assert seen > 5000, "Expected the complete generated website, not a preview subset"
    print(f"PASS one shared direct navigation and account path on all {seen:,} generated Living Light pages")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("site", type=Path, nargs="?", default=Path("site"))
    main(parser.parse_args().site)
