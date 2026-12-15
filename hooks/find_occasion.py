"""Link Find to the catalogue's existing festival and observance groups."""

from html import escape


OCCASIONS = (
    ("AMBUBACHI MELA", "Ambubachi Mela"),
    ("ATTUKAL PONGALA", "Attukal Pongala"),
    ("DIWALI / DEEPAVALI CYCLE", "Diwali / Deepavali"),
    ("EKADASHI OBSERVANCE CYCLE", "Ekadashi"),
    ("GANESH CHATURTHI / VINAYAKA CHAVITHI", "Ganesh Chaturthi"),
    ("HOLI / DOL YATRA", "Holi / Dol Yatra"),
    ("KRISHNA JANMASHTAMI", "Krishna Janmashtami"),
    ("MAHA SHIVARATRI", "Maha Shivaratri"),
    ("NAVARATRI / DURGA PUJA", "Navaratri / Durga Puja"),
)


def occasion_panel(data):
    category = next((cat for cat in data["categories"] if str(cat["num"]) == "7"), None)
    if not category:
        return ""
    groups = {group["name"]: group["url"] for group in category["merged"]}
    choices = [
        f'<li><a href="../{escape(groups[name], quote=True)}">{escape(label)}</a></li>'
        for name, label in OCCASIONS if name in groups
    ]
    if not choices:
        return ""
    return (
        '<details class="hdc-find-occasion"><summary>Find by occasion</summary>'
        '<p id="find-by-occasion" class="abp-section-anchor">'
        'Browse catalogue entries for a festival or observance.</p>'
        f'<ul>{"".join(choices)}</ul>'
        f'<p><a href="../{escape(category["url"], quote=True)}">All festivals and observances</a></p>'
        '<p><a href="../guides/festivals-and-observances/">Guide to festivals, vratas and observances</a></p>'
        '</details>'
    )
