"""Round 1 Reading Plans using exact existing Reader passage targets."""
from html import escape


def _panel(key, title, intro, rows):
    return (
        f'<section class="hdc-practice" data-reading-plan="{key}" aria-labelledby="{key}-plan-title">'
        f'<h2 id="{key}-plan-title">{escape(title)}</h2><p>{escape(intro)}</p>'
        '<p data-plan-status role="status" aria-atomic="true"></p>'
        '<div class="hdc-practice-controls" data-plan-actions hidden>'
        '<a class="abp-btn" data-plan-next>Open next passage</a>'
        '<button type="button" data-plan-mark>Mark next day read</button>'
        '<button type="button" data-plan-undo>Undo last day</button></div>'
        '<details class="hdc-practice-details" open><summary>All reading days</summary><ol>'
        + "".join(f'<li><a data-plan-day href="{escape(href, quote=True)}">'
                  f'Day {i}: {escape(label)}</a></li>'
                  for i, (label, href) in enumerate(rows, 1))
        + '</ol></details></section>'
    )


def plans():
    gita = [
        (f"Bhagavad Gita 1.{n}", f"../bhagavad-gita/chapter-1/#gita-1-{n}")
        for n in range(1, 31)
    ]
    chalisa = [
        ("Opening dohas", "doha-1"),
        ("Chaupais 1–7", "chaupai-1"), ("Chaupais 8–14", "chaupai-8"),
        ("Chaupais 15–21", "chaupai-15"), ("Chaupais 22–28", "chaupai-22"),
        ("Chaupais 29–35", "chaupai-29"), ("Chaupais 36–40 and closing doha", "chaupai-36"),
    ]
    chalisa = [(label, "../hanuman-chalisa/chapter-1/#chalisa-"+anchor) for label, anchor in chalisa]
    return (
        _panel("chalisa", "Seven days with Hanuman Chalisa",
               "Read the full hymn in seven sessions, from the opening dohas to the closing doha.", chalisa)
        + _panel("gita", "Thirty days in the Gita’s opening chapter",
                 "Read one of Chapter 1’s first thirty passages per session. This does not cover the complete chapter or Gita.", gita)
    )
