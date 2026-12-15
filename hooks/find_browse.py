"""Render Find's small, no-script browse menu from actual catalogue sections."""

from html import escape

# Display descriptions only. Destinations are resolved from the canonical
# deity category and its exact existing section names, never inferred slugs.
FORMS = (
    ("AARTI", "Aartis"),
    ("BHAJAN", "Bhajans"),
    ("CHALISA", "Chalisas"),
    ("MANTRA", "Mantras"),
    ("STOTRAM", "Stotras"),
    ("ASHTAKAM", "Ashtakams"),
)
DEITIES = (
    ("GANESHA", "Ganesha"), ("HANUMAN", "Hanuman"), ("SHIVA / MAHESH", "Shiva"),
    ("DURGA", "Durga"), ("KRISHNA", "Krishna"), ("RAMA", "Rama"),
    ("LAKSHMI", "Lakshmi"), ("SARASWATI", "Saraswati"), ("VISHNU", "Vishnu"),
)


def browse_panel(data):
    deity_category = next((c for c in data["categories"] if str(c["num"]) == "1"), {})
    groups = {g["name"].casefold(): g for g in deity_category.get("merged", [])}
    choices = []
    for form_name, title in FORMS:
        links = []
        for group_name, label in DEITIES:
            group = groups.get(group_name.casefold())
            if not group:
                continue
            form = next((f for f in group["forms"] if f["name"] == form_name and f["works"]), None)
            if not form:
                continue
            destination = escape(f'../{form["url"]}#{form["anchor"]}', quote=True)
            links.append(f'<li><a href="{destination}">{label}<span class="abp-sr"> — {title}</span></a></li>')
        if links:
            choices.append(
                f'<details name="find-browse-form"><summary>{title}</summary>'
                f'<ul aria-label="{title} by deity">{"".join(links)}</ul></details>'
            )
    if not choices:
        return ""
    return (
        '<details class="hdc-find-browse"><summary>Browse without typing</summary>'
        '<p id="browse-without-typing" class="abp-section-anchor">'
        'Choose a devotional form, then a deity to open that section in the catalogue.</p>'
        f'<div class="hdc-find-browse__forms">{"".join(choices)}</div>'
        '<p><a class="hdc-find-browse__all" href="../master-index/">See all categories and traditions</a></p>'
        '</details>'
    )
