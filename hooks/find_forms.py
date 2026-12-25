"""Compact no-script gateways and complete section directories by recorded form."""
from html import escape
from urllib.parse import urlencode


FORM_SECTIONS = (
    ("Stotra / hymn", ("STOTRAM",), "stotra"),
    ("Aarti", ("AARTI",), "aarti"),
    ("Chalisa", ("CHALISA",), "chalisa"),
    ("Katha / vrat story", ("KATHA", "KATHA VRAT", "VRAT KATHA", "KATHA / VRAT KATHA"), "katha"),
    ("Scripture", ("GITA", "PURANA", "UPANISHAD", "RAMAYANA", "SCRIPTURE CHAPTER"), "scripture"),
    ("Bhajan", ("BHAJAN",), "bhajan"),
    ("Mantra", ("MANTRA",), "mantra"),
)


def form_panel(data, *, reader_available=False):
    choices = []
    for title, names, keyword in FORM_SECTIONS:
        by_category = {}
        seen = set()
        for cat in data["categories"]:
            matches = []
            for group in cat.get("merged", []):
                for form in group.get("forms", []):
                    if form.get("name") not in names or not form.get("works"):
                        continue
                    if not (form.get("url") and form.get("anchor")):
                        continue
                    link = f'../{form["url"]}#{form["anchor"]}'
                    if link in seen:
                        continue
                    seen.add(link)
                    matches.append((group["name"], form["name"], link))
            if matches:
                by_category[cat["num"]] = matches
        # Prefer one working doorway from each of several different parts of
        # the catalogue, instead of assigning all links to one collection.
        shortlist = [matches[0] for matches in by_category.values()][:8]
        if not shortlist:
            continue
        links = "".join(
            f'<li><a href="{escape(link, quote=True)}">{escape(group)}'
            f'<span class="abp-sr"> · {escape(form)}</span></a></li>'
            for group, form, link in shortlist
        )
        if keyword == "scripture":
            reader = '<a href="../reader/">Open Sacred Reader</a> · ' if reader_available else ""
            extra = f'<p>{reader}<a href="../library/">Open Scriptures and Books Library</a></p>'
        else:
            target = escape("?" + urlencode({"w": keyword, "full": "1"}), quote=True)
            extra = f'<p><a href="{target}">Search the full catalogue for {escape(title.lower())}</a></p>'
        full = (f'<p><a data-form-directory-link="{escape(keyword)}" href="forms/{escape(keyword)}/">'
                f'Browse all {escape(title.lower())} sections</a></p>')
        choices.append(f'<details name="find-devotional-form"><summary>{escape(title)}</summary><ul>{links}</ul>{full}{extra}</details>')
    if not choices:
        return ""
    return (
        '<details class="hdc-find-forms"><summary>Find by devotional form</summary>'
        '<p id="find-by-devotional-form" class="abp-section-anchor">'
        'Choose a form to open selected catalogue sections across traditions. These section links work without JavaScript.</p>'
        f'<div class="hdc-find-browse__forms">{"".join(choices)}</div></details>'
    )


def form_directory_sections(data, names, section_anchors):
    """Exact publication sections, not inferred work genre or duplicate editions.

    Include every emitted continuation part. The generator's own anchor
    resolver handles colliding form anchors rather than synthesising new IDs.
    """
    for category in data["categories"]:
        entries = []
        for group in category.get("merged", []):
            for part in group.get("parts", []):
                for form, anchor in zip(part["forms"], section_anchors(part)):
                    if form["name"] in names and form["works"]:
                        entries.append({
                            "group": group["name"], "form": form["name"],
                            "path": f'{part["url"]}#{anchor}',
                            "part": part["num"], "continued": form["continued"],
                            "count": len(form["works"]),
                        })
        if entries:
            yield category, entries


def form_directory_pages(data, section_anchors, titlebar, title_case):
    """Seven small demand-only static destinations; no catalogue fetch or JS."""
    for title, names, keyword in FORM_SECTIONS:
        sections = list(form_directory_sections(data, names, section_anchors))
        if not sections:
            continue
        section_count = sum(len(entries) for _, entries in sections)
        listing_count = sum(row["count"] for _, entries in sections for row in entries)
        heading = f"Browse {title} sections"
        body = [
            titlebar(heading, "Devotional Works · Find by form", "abp-titlebar--slate"),
            '<section class="hdc-find-forms hdc-form-directory" markdown="0" '
            f'data-form-directory="{escape(keyword)}" style="--hdc-find-link-width:14rem" '
            'aria-label="Catalogue sections grouped by category">',
            '<p><a href="../../#find-by-devotional-form">Back to Find by devotional form</a></p>',
            f'<p data-form-directory-count="{section_count}" data-form-directory-listings="{listing_count}">'
            f'{section_count:,} catalogue {"section" if section_count == 1 else "sections"} · '
            f'{listing_count:,} catalogue {"listing" if listing_count == 1 else "listings"} · '
            f'{len(sections)} {"category" if len(sections) == 1 else "categories"}</p>',
            '<p>Open a category, then choose a named section. These are exact recorded forms '
            'in the collection, including continuation pages. Counts describe catalogue listings, '
            'not unique recordings or verified scripture editions. No full catalogue download is needed.</p>',
            '<div class="hdc-find-browse__forms">',
        ]
        for category, entries in sections:
            label = f'{category["num"]}. {title_case(category["title"])}'
            category_count = sum(row["count"] for row in entries)
            body.append(f'<details data-form-directory-category="{category["num"]}">'
                        f'<summary>{escape(label)} · {len(entries):,} '
                        f'{"section" if len(entries) == 1 else "sections"}</summary>'
                        f'<p>{category_count:,} catalogue {"listing" if category_count == 1 else "listings"}</p>')
            # Keep large categories navigable on a phone. Sort this derivative
            # view by exact group name only; source IDs/order remain untouched.
            entries = sorted(entries, key=lambda row: (row["group"].casefold(), row["form"], row["part"]))
            for start in range(0, len(entries), 25):
                chunk = entries[start:start+25]
                grouped = len(entries) > 25
                if grouped:
                    low, high = chunk[0]["group"], chunk[-1]["group"]
                    span = low if low == high else f"{low} — {high}"
                    body.append('<details class="hdc-practice-details" data-form-directory-batch>'
                                f'<summary>{escape(span)} · sections {start+1}–{start+len(chunk)}</summary>')
                body.append("<ul>")
                for row in chunk:
                    continuation = f' — continued (part {row["part"]})' if row["continued"] else (
                        f' (part {row["part"]})' if row["part"] > 1 else '')
                    label = f'{row["group"]} · {row["form"]}{continuation} · {row["count"]:,} '
                    label += "listing" if row["count"] == 1 else "listings"
                    body.append(f'<li><a data-form-section="{escape(row["form"], quote=True)}" '
                                f'data-form-listings="{row["count"]}" href="../../../{escape(row["path"], quote=True)}">'
                                f'{escape(label)}</a></li>')
                body.append("</ul>")
                if grouped:
                    body.append("</details>")
            body.append("</details>")
        body.append('</div><p><a href="../../../master-index/">Browse all catalogue categories</a></p></section>')
        yield f"find/forms/{keyword}/index.md", heading, "\n".join(body)
