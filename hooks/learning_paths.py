"""Bounded guided learning: existing editions, new discussion sequence; no new texts."""
import base64
import hashlib
import json
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROUTE = "tools/learning-paths/"
PATH = ROOT / "data" / "learning-paths.json"
SCRIPT = "javascripts/hdc-learning-paths.js"
STYLE = "stylesheets/learning-paths.css"


def render():
    x = json.loads(PATH.read_text(encoding="utf-8"))
    def h(s): return escape(str(s), quote=True)
    def source(s):
        target = f"../../reader/{s['book']}/chapter-{s['chapter']}/#{s['anchor']}"
        return f'<li><a class="abp-btn" href="{h(target)}" target="_self">{h(s["label"])}</a> <a class="abp-btn" href="{h(s["citation"])}" rel="noopener noreferrer">Pinned source</a></li>'
    out = [
        f'<section class="hdc-practice" data-learning-path="{h(x["id"])}" aria-labelledby="learning-title">',
        f'<h2 id="learning-title">{h(x["title"])} <small lang="hi">{h(x["titleHi"])}</small></h2>',
        '<p>Three optional sessions. Read one story, discuss it or try a small act together. Children can listen; adults can read aloud; beginners can use the retellings; experienced readers can open the original texts. There is no age test, time limit, required ritual or spiritual assessment.</p>',
        '<p lang="hi">तीन वैकल्पिक सत्र। कहानी पढ़ें या सुनें, साथ में बात करें और चाहें तो छोटा सा काम करें। किसी परीक्षा, अनुष्ठान या समय-सीमा की आवश्यकता नहीं है।</p>',
        '<p>Discussion prompts are authored in English and Hindi. Linked stories are retellings, not translations; original texts keep their own languages. Hindi prompts are not a Hindi scripture edition.</p>',
        '<p data-learning-next-row hidden><a class="abp-btn" data-learning-next>Resume next session</a></p>',
        '<p data-learning-status role="status" aria-live="polite"></p>',
        '<div data-learning-controls hidden><p>Optional progress keeps only this path’s lesson IDs in your browser. It is not encrypted or synchronized. Do not use it to identify a child or household.</p>',
        '<label><input data-learning-consent type="checkbox"> Save my progress in this browser</label>',
        '<div class="hdc-practice-controls"><button type="button" data-learning-save disabled>Save selected lessons</button><button type="button" data-learning-reload>Reload saved progress</button></div>',
        '<details class="hdc-practice-details"><summary>Erase only this learning path’s progress</summary><label><input type="checkbox" data-learning-erase-consent> Erase this path’s saved marks only</label><button type="button" data-learning-erase disabled>Confirm erasure</button></details></div>',
        '<ol class="hdc-learning-lessons">'
    ]
    controls_start = next(i for i, item in enumerate(out) if item.startswith('<div data-learning-controls'))
    controls = out[controls_start:-1]
    del out[controls_start:-1]
    for lesson in x["lessons"]:
        identifier, r = lesson["id"], lesson["read"]
        out.extend([
            f'<li data-learning-lesson="{h(identifier)}" id="lesson-{h(identifier)}"><h3>{h(lesson["title"])} <small lang="hi">{h(lesson["titleHi"])}</small></h3>',
            f'<p><a class="abp-btn" href="../../{h(r["route"])}#{h(r["anchor"])}" target="_self">Read together: {h(r["label"])}</a></p>',
            f'<p><strong>Talk together:</strong> {h(lesson["prompt"])}</p><p lang="hi">{h(lesson["promptHi"])}</p>',
            '<details class="hdc-practice-details"><summary>Explore the original sources</summary><ul>',
            *[source(s) for s in lesson["sources"]], '</ul></details>',
            f'<label data-learning-mark-row hidden><input type="checkbox" data-learning-mark="{h(identifier)}"> Mark this session completed</label></li>'
        ])
    out.extend(['</ol>', *controls, '<h3>Explore another literary tradition</h3>',
                '<p>The Malayalam composition is a distinct literary tradition, not a line-by-line translation of the Sanskrit passages above. Compare a short opening passage if you wish, and use the source notes rather than assuming that family traditions have identical wording.</p>',
                '<ul>', source(x["compare"]), '</ul>',
                '<p><a class="abp-btn" href="../../categories/01-deities-sub-deities-and-divine-forms/rama/" target="_self">Explore Rama’s related traditions</a> <a class="abp-btn" href="../../reader/reading-plans/" target="_self">Other Sacred Reader plans</a> <a class="abp-btn" href="../../journeys/" target="_self">My Devotional Journey</a></p>',
                '<noscript>All stories, prompts and original-text links work without JavaScript. Optional saved progress is unavailable.</noscript></section>'])
    digest = base64.b64encode(hashlib.sha256((ROOT/"docs"/SCRIPT).read_bytes()).digest()).decode("ascii")
    style_digest = base64.b64encode(hashlib.sha256((ROOT/"docs"/STYLE).read_bytes()).digest()).decode("ascii")
    return f'<link rel="stylesheet" href="../../{STYLE}" integrity="sha256-{style_digest}" crossorigin="anonymous">\n' + "\n".join(out) + f'\n<script src="../../{SCRIPT}" integrity="sha256-{digest}" crossorigin="anonymous" defer></script>'
