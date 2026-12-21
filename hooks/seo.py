"""Metadata-only title differentiation and an indexable-only sitemap."""
from collections import Counter
from pathlib import Path
import json
from xml.etree import ElementTree as ET

from hooks.growth import ALTERNATES, CARD, SITE_UPDATES, alternates, generated_resources
import re


def noindex(meta):
    tokens = re.split(r"[\s,]+", str(meta.get("robots") or "").casefold())
    return any(token in {"none", "noindex"} for token in tokens)


def context_for(page, categories):
    parts = page.file.src_uri.split("/")
    if parts[0] == "categories" and len(parts) > 2:
        # Historical pages lack current navigation metadata, but retain the
        # category directory. Use the same authoritative context when possible.
        label = page.meta.get("abp_category") or categories.get(parts[1])
        label = label or parts[1].replace("-", " ").title()
        return label + (" · Previous edition" if noindex(page.meta) else "")
    if parts[0] == "reader" and len(parts) > 2:
        return parts[1].replace("-", " ").title() + " · Sacred Reader"
    if parts[0] == "development":
        return "Development notes"
    return "Site reference"


def on_env(env, *, config, files):
    """Leave page.title, headings, breadcrumbs and canonical URLs unchanged."""
    pages = [file.page for file in files.documentation_pages() if file.page is not None]
    brand = config["site_name"]
    for page in pages:
        if page.file.src_uri.startswith("development/"):
            # Public maintenance notes remain reachable and followable, but not
            # search-engine landings or Material devotional search results.
            page.meta["robots"] = "noindex,follow"
            page.meta["search"] = {"exclude": True}
    categories = {
        page.file.src_uri.split("/")[1]: page.meta["abp_category"]
        for page in pages
        if page.file.src_uri.startswith("categories/") and page.meta.get("abp_category")
    }
    base = {page.file.src_uri: (brand if page.is_homepage else page.title or "Page not found") for page in pages}
    repeated = Counter(base.values())
    qualified = {
        page.file.src_uri: (
            f"{base[page.file.src_uri]} · {context_for(page, categories)}"
            if repeated[base[page.file.src_uri]] > 1 and not page.is_homepage
            else base[page.file.src_uri]
        )
        for page in pages
    }
    counts = Counter(qualified.values())
    reserved = {title for title, count in counts.items() if count == 1} | {brand}
    for page in sorted(pages, key=lambda p: p.file.src_uri):
        src = page.file.src_uri
        title = qualified[src]
        if counts[title] > 1 and not page.is_homepage:
            # Same-context historical entries can share human labels; their
            # stable paths provide a final disambiguator without new IDs.
            route = page.url.rstrip("/").removesuffix(".html")
            detail = route.rsplit("/", 1)[-1].replace("-", " ").title()
            candidate = f"{title} · {detail}"
            if candidate in reserved:
                candidate = f"{title} · {route}"
            while candidate in reserved:
                candidate += " · Page"
            title = candidate
            reserved.add(title)
        if title != base[src]:
            page.meta["hdc_document_title"] = title
    for page in pages:
        if not page.is_homepage and not noindex(page.meta) and not page.meta.get("description"):
            title = page.title or ""
            category = page.meta.get("abp_category")
            if category and title:
                page.meta["hdc_search_description"] = f"Browse {title} in {category} on {brand}."
    public = {page.url: page.meta.get("hdc_author_language") for page in pages
              if page.canonical_url and not noindex(page.meta)}
    variants = alternates(json.loads(ALTERNATES.read_text(encoding="utf-8")), public)
    for page in pages:
        if page.url in variants:
            page.meta["hdc_language_editions"] = variants[page.url]
        if page.url == SITE_UPDATES and not noindex(page.meta):
            page.meta["hdc_social_card"] = CARD
    return env


def on_post_build(*, config):
    site = Path(config["site_dir"])
    base = str(config["site_url"])
    locs = ET.parse(site / "sitemap.xml").getroot().iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")
    publish_feed = any(loc.text == base + SITE_UPDATES for loc in locs)
    for path, content in generated_resources(base, publish_feed=publish_feed).items():
        target = site / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)


def on_template_context(context, *, template_name, config):
    if template_name == "sitemap.xml":
        # Stock MkDocs still writes XML, lastmod and the matching gzip.
        context["pages"] = [
            file for file in context["pages"]
            if file.page is not None and not noindex(file.page.meta)
        ]
    return context
