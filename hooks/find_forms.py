"""Small no-script collection gateways by exact recorded devotional form."""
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
        choices.append(f'<details name="find-devotional-form"><summary>{escape(title)}</summary><ul>{links}</ul>{extra}</details>')
    if not choices:
        return ""
    return (
        '<details class="hdc-find-forms"><summary>Find by devotional form</summary>'
        '<p id="find-by-devotional-form" class="abp-section-anchor">'
        'Choose a form to open selected catalogue sections across traditions. These section links work without JavaScript.</p>'
        f'<div class="hdc-find-browse__forms">{"".join(choices)}</div></details>'
    )
