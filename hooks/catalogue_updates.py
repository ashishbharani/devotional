"""Public changelog for published catalogue additions; never scan an archive PDF."""
from collections import defaultdict
from datetime import date
from html import escape

from hooks.catalogue_country import COUNTRY_NAMES, EDITION_ROWS

RELATIONS = {
    "tradition": "tradition",
    "edition": "edition",
    "composition": "composition",
    "documented-practice": "documented practice",
}


def display_date(value):
    d = date.fromisoformat(value)
    return f"{d.day} {d:%B %Y}"


def records_by_month(data):
    periods = defaultdict(list)
    for category in data["categories"]:
        for group in category["merged"]:
            for part in group["parts"]:
                for form in part["forms"]:
                    for work in form["works"]:
                        source = work.get("_worldwide")
                        if source:
                            published_on = source.get("published_on", "")
                            periods[published_on[:7]].append((published_on, work["cwid"], part["url"], source))
    return periods


def render_updates(data, work_anchors):
    periods = records_by_month(data)
    parts = [
        '<p>The original India catalogue of '
        f'<strong>{EDITION_ROWS:,} works</strong> is kept separate from later additions.</p>',
        '<p>Here you can see published additions, their source, and what the source establishes about country. '
        'A documented edition or practice does not establish where a work was composed.</p>',
        '<p><a href="../master-index/">Browse catalogue categories</a> · '
        '<a href="../find/">Find a work</a></p>',
    ]
    if not periods:
        parts.append('<h2>No published additions yet</h2><p>The monthly review checks possible additions. '
                     'A candidate does not appear here until its record is published.</p>')
        return "\n".join(parts)

    for month in sorted(periods, reverse=True):
        rows = sorted(periods[month], key=lambda r: (-int(r[0].replace("-", "") or 0), r[3]["title"].casefold(), r[1]))
        label = date.fromisoformat(month + "-01").strftime("%B %Y") if month else "Earlier additions without a recorded batch date"
        parts.append(f'<h2>{escape(label)}</h2><ul class="hdc-catalogue-update-list">')
        for published_on, cwid, url, row in rows:
            country = "; ".join(f'{COUNTRY_NAMES[item["code"]]} ({RELATIONS[item["relation"]]})' for item in row["countries"])
            link = escape("../" + url + ("#work-" + cwid if work_anchors else ""), quote=True)
            evidence = escape(row["evidence"])
            checked = row.get("verified_on")
            date_note = (f' · Verified <time datetime="{checked}">{display_date(checked)}</time>'
                         f' · Batch <time datetime="{published_on}">{display_date(published_on)}</time>') if checked else ""
            parts.append(
                f'<li><a href="{link}"><strong>{escape(row["title"])}</strong></a> · {escape(row["language"])}'
                f'<br>Country association: {escape(country or "Not verified")}{date_note}'
                f'<br>Source: <a href="{escape(row["source"], quote=True)}">{escape(row["source_title"])}</a>'
                f' · Source date <time datetime="{row["source_date"]}">{display_date(row["source_date"])}</time>'
                f'<br>{evidence}</li>'
            )
        parts.append("</ul>")
    return "\n".join(parts)
