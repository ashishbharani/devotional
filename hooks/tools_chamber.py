"""Adapt only the authored Tools directory to the approved room gateway."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
GROUPS = ("Find and listen", "Read scripture", "Plan an observance", "Practise and save", "Help with the site")


def render_tools_chamber(markdown, updates_enabled):
    """Retain the existing gated routes and all original working controls."""
    intro = re.search(r'^# Site tools\n\n<div class="abp-sacred-intro dhc-tools-intro" markdown="1">.*?</div>', markdown, re.M | re.S)
    if not intro:
        raise ValueError("Tools introduction contract changed")
    template = (ROOT / "templates/living-light/tools-chamber.html").read_text(encoding="utf-8")
    update_token = "<!-- DHC_CHAMBER_UPDATE_NAV -->"
    if template.count(update_token) != 1:
        raise ValueError("Tools chamber update placeholder changed")
    update_nav = ('<nav aria-label="Chamber updates"><a class="sc-enter-tool" href="../site-updates/">'
                  '<span>What’s new on Divine Hindu Cosmos</span><b aria-hidden="true">›</b></a></nav>')
    template = template.replace(update_token, update_nav if updates_enabled else "")
    markdown = markdown[:intro.start()] + template + "\n\n## Choose a tool\n" + markdown[intro.end():]
    nav = re.search(r'<nav aria-label="Site tools" class="ll-tools-grid" markdown="1">(.*?)</nav>', markdown, re.S)
    if not nav:
        raise ValueError("Tools group contract changed")
    content = nav.group(1)
    pieces = re.split(r'(?=^## )', content, flags=re.M)
    groups = [piece for piece in pieces if piece.strip()]
    headings = tuple(piece.splitlines()[0][3:] for piece in groups)
    if headings != GROUPS:
        raise ValueError("Tools group headings changed")
    organized = ['<nav aria-label="Site tools" class="ll-tools-grid dhc-tools-organized" markdown="1">']
    for heading, group in zip(GROUPS, groups):
        slug = heading.lower().replace(" ", "-")
        organized.extend((f'<section class="dhc-tools-group" aria-labelledby="{slug}" markdown="1">',
                          group.strip(), "</section>"))
    organized.append("</nav>")
    return markdown[:nav.start()] + "\n\n".join(organized) + markdown[nav.end():]
