from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined

root = Path(__file__).resolve().parents[1]
env = Environment(loader=FileSystemLoader(root / "theme"), undefined=StrictUndefined)
template = env.get_template("partials/incident-notice.html")
route = "tools/example/"
fixture = {"route": route, "date": "2026-01-01", "message": "Synthetic notice <tag> & text."}


def render(url=route, meta=None, home=False):
    return template.render(page={"url": url, "meta": meta, "is_homepage": home})


def shows(meta, **kwargs):
    return "data-hdc-incident-notice" in render(meta=meta, **kwargs)


key = "hdc_incident_notice"
result = render(meta={key: fixture})
assert f'datetime="{fixture["date"]}"' in result
assert "Synthetic notice &lt;tag&gt; &amp; text." in result
assert not shows(None)
assert not shows({key: fixture}, url=route + "child/")
assert not shows({key: fixture}, home=True)
assert not shows({key: "invalid"})
for stamp in (
    None, "", "2026-99-99", "2026-AB-CD", "2026-1-01", "0000-01-01",
    "2026-02-29", "2024-02-30", "1900-02-29", "2100-02-29", "2026-04-31",
    "2026-01-00", "2026-0--01", "２０２６-01-01", "2026-٠١-01",
    "2026-01-0²",
):
    assert not shows({key: dict(fixture, date=stamp)})
for stamp in ("2024-02-29", "2000-02-29", "2400-02-29", "2026-02-28", "2026-04-30"):
    assert f'datetime="{stamp}"' in render(meta={key: dict(fixture, date=stamp)})
for msg in (None, " ", "x" * 301):
    assert not shows({key: dict(fixture, message=msg)})
assert 'include "partials/incident-notice.html"' in (root / "theme/main.html").read_text()
print("PASS incident notice exact route, date, escaping and silence by default")
