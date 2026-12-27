"""Metadata-only title differentiation and an indexable-only sitemap."""
from collections import Counter
from datetime import date, datetime, timezone
from hashlib import sha256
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



# These describe the existing visible content, not any promised outcomes or
# unreviewed editions. Keep authored descriptions unless they are the old
# shared legal-policy placeholder.
LEGAL_PLACEHOLDER = "Current operative policy of Divine Hindu Cosmos."
LEGAL_DESCRIPTIONS = {
    "legal/browser.md": "Browser data, local storage, location and sharing: see how Divine Hindu Cosmos uses device records and how to manage or erase them.",
    "legal/copyright.md": "Copyright, licensing and rights-holder policy: attribution, permitted access, permissions and the process for reporting claimed infringement.",
    "legal/disclaimer.md": "Read the devotional and Panchang disclaimer, including religious context, accuracy limits, external sources and non-professional-advice guidance.",
    "legal/editorial.md": "Editorial standards for Divine Hindu Cosmos: source provenance, translation and reading tools, AI use, cultural context and correction procedures.",
    "legal/grievance.md": "How to submit a grievance to Divine Hindu Cosmos, what information to provide and how routing, review, decisions and further remedies work.",
    "legal/privacy.md": "Divine Hindu Cosmos privacy policy: data categories, sign-in, processing choices, retention, deletion, rights requests and contact procedures.",
    "legal/security.md": "Security and accessibility policy: availability, responsible vulnerability reporting, incident response, inclusion and assistance.",
    "legal/terms.md": "Terms of use and acceptable use: permitted access, account and local-data responsibilities, submissions, service limitations and user rights.",
}
ROOT_DESCRIPTIONS = {
    "offline.md": "Offline access to Divine Hindu Cosmos: open saved or previously cached devotional pages, or reconnect to reach resources that are not on your device.",
    "panchang.md": "Explore the daily Hindu Panchang for your chosen date and location, including sunrise, tithi, nakshatra, timings and supported observances.",
    "hindu-calendar.md": "Browse the Hindu monthly calendar with tithi and supported observances by civil month; choose a date to open its daily Panchang.",
    "date-converter.md": "Convert between Gregorian and Hindu lunar dates by location and calendar convention, including Vikram Samvat, masa, paksha and tithi.",
    "legend.md": "Read the publication legend explaining how devotional collection entries are presented, then browse the catalogue.",
    "rules.md": "Read the reconciliation rules applied in compiling the devotional catalogue and consult the publication legend.",
    "library.md": "Browse the Scriptures and Books Library, with links to source editions and clearly distinguished text or recording searches.",
    "vrat-katha-parayan.md": "Browse Vrat Katha and Parayan within the devotional reference, with its catalogue entries and navigation.",
    "master-index.md": "Find devotional works by category, deity, tradition or form in the Divine Hindu Cosmos catalogue.",
    "find.md": "Search the devotional catalogue by work title, deity, tradition, form or language and open matching entries and source links.",
    "ask-library.md": "Use Ask Library to find existing devotional catalogue entries and their recorded references; it does not invent missing works.",
    "a-z.md": "Browse the alphabetical index of devotional works and named subjects in the Divine Hindu Cosmos catalogue.",
    "japa-counter.md": "Use the Japa Counter to keep track of devotional repetitions and manage your practice count.",
    "favourites.md": "Open saved devotional works and manage the favourites list, including optional account synchronization.",
    "tools/indian-ephemeris/index.md": "Calculate planetary positions for the current instant, a chosen date and time or monthly samples, with timezone and ayanamsha settings.",
    "tools/feedback/index.md": "Suggest a devotional work, report a correction or describe a technical problem to help improve Divine Hindu Cosmos.",
    "tools/art-gallery/index.md": "Browse devotional illustrations in the artwork gallery, opening each subject to view its artwork and associated details.",
    "reader/verse-index/index.md": "Choose a scripture, chapter and passage in the Sacred Reader verse index; numbering follows the hosted edition.",
}


def content_description(page, brand):
    src = page.file.src_uri
    title = page.meta.get("hdc_document_title") or page.title
    if src in ROOT_DESCRIPTIONS:
        return ROOT_DESCRIPTIONS[src]
    if page.meta.get("abp_category") and title:
        return f"Browse {title} in {page.meta['abp_category']} on {brand}."
    parts = src.split("/")
    if parts[0] == "reader" and len(parts) >= 3 and title:
        if len(parts) > 3 and parts[2].startswith("chapter-"):
            from hooks.reader_books import HISTORICAL_ENGLISH
            if parts[1] in HISTORICAL_ENGLISH:
                return f"Read {title} in Sacred Reader: historical English translation, edition notes and passage navigation."
            return f"Read {title} in Sacred Reader, with the hosted original-language text, edition attribution and passage navigation."
        if len(parts) == 3 and parts[2] == "index.md":
            return f"Explore {title} in Sacred Reader. Choose a reading section and consult the hosted edition details."
    if src.startswith("tools/art-gallery/") and title:
        return f"View {title} in the devotional artwork gallery, with the illustration, artwork details and reuse information."
    # Do not invent page-specific features for an unfamiliar new route.
    # The sitemap metadata regression will detect an unhandled generic route.
    return None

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
        if page.is_homepage or noindex(page.meta):
            continue
        src = page.file.src_uri
        description = page.meta.get("description")
        if description == LEGAL_PLACEHOLDER and src in LEGAL_DESCRIPTIONS:
            page.meta["description"] = LEGAL_DESCRIPTIONS[src]
        elif not description:
            generated_description = content_description(page, brand)
            if generated_description:
                page.meta["hdc_search_description"] = generated_description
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
    # Project-subdirectory robots.txt is an advisory sitemap pointer only.
    # Crawlers read governing robots rules from the origin root, which is not
    # controlled by this project Pages deployment. Do not add block rules.
    (site / "robots.txt").write_text(f"Sitemap: {base}sitemap.xml\n", encoding="utf-8")
    for path, content in generated_resources(base, publish_feed=publish_feed).items():
        target = site / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)


def sitemap_revision_date(page, *, today=None):
    """A reviewed significant content revision, not a build/publish timestamp.

    Require the declared canonical URL and exact rendered content body digest.
    The editorial review reference must substantiate the date of the significant
    change. No page metadata exists today that meets this explicit contract.
    Unknown, stale, malformed, or future evidence is held (no lastmod).
    """
    revision = page.meta.get("hdc_content_revision")
    if not isinstance(revision, dict) or page.is_homepage or page.is_link or noindex(page.meta):
        # The Living Light homepage is replaced after the normal MkDocs render;
        # its final content cannot be bound by this pre-install contract.
        return None
    if not page.canonical_url or revision.get("canonical_url") != page.canonical_url:
        return None
    evidence = revision.get("review_reference")
    digest = revision.get("body_sha256")
    body = page.content
    if not isinstance(evidence, str) or not evidence.strip():
        return None
    if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
        return None
    if not isinstance(body, str) or not body.strip() or sha256(body.encode("utf-8")).hexdigest() != digest:
        return None
    value = revision.get("date")
    if type(value) is date:
        revision_date = value
    elif isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        try:
            revision_date = date.fromisoformat(value)
        except ValueError:
            return None
    else:
        return None
    if revision_date > (today if today is not None else datetime.now(timezone.utc).date()):
        return None
    return revision_date.isoformat()


def on_template_context(context, *, template_name, config):
    if template_name == "sitemap.xml":
        # Preserve the exact stock page order and existing noindex filter.
        # The theme template emits only explicitly supported content dates;
        # stock MkDocs still writes XML and the matching gzip.
        context["pages"] = [
            file for file in context["pages"]
            if file.page is not None and not noindex(file.page.meta)
        ]
        context["sitemap_revision_dates"] = {}
        for file in context["pages"]:
            revision = sitemap_revision_date(file.page)
            if revision is not None:
                context["sitemap_revision_dates"][file.src_uri] = revision
    return context
