"""Publish one immutable Reader/Journey controller graph; never alter saved records."""
import base64
from hashlib import sha256
from pathlib import Path
import re

NAMES = ("abp-local-state.js", "abp-practice-loader.js", "abp-practice.js", "abp-journeys.js")
SCRIPT = re.compile(r'<script\s+src="([^"]*javascripts/)(abp-local-state\.js|abp-practice-loader\.js)"\s*></script>')
ROOT = re.compile(r'(<[a-z][^<>]*?\s)(data-(?:reader|sanctuary|reader-hub-resume|reader-verse-index|reader-level-guide|recording-shelf-audio|journey|saved-shelf))(?=[\s=>])', re.I)

def sri(data):
    return "sha256-" + base64.b64encode(sha256(data).digest()).decode("ascii")

def publish(site):
    site = Path(site)
    assets = {name: (site / "javascripts" / name).read_bytes() for name in NAMES}
    digest = sha256()
    for name, data in assets.items():
        digest.update(name.encode()); digest.update(b"\0"); digest.update(sha256(data).digest())
    release = "practice-" + digest.hexdigest()
    directory = site / "javascripts" / release
    directory.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, data in assets.items():
        target = directory / name
        target.write_bytes(data)
        manifest[target.relative_to(site).as_posix()] = sri(data)
    def replace(match):
        prefix, name = match.groups()
        extra = ""
        if name == "abp-practice-loader.js":
            extra = (f' data-practice-integrity="{sri(assets["abp-practice.js"])}"'
                     f' data-journeys-integrity="{sri(assets["abp-journeys.js"])}"')
        return (f'<script src="{prefix}{release}/{name}" integrity="{sri(assets[name])}"'
                f' crossorigin="anonymous"{extra}></script>')
    for page in sorted(site.rglob("*.html")):
        # The user's literal Home is installed after this hook, and Darshan is
        # independently protected. Other MkDocs pages receive the exact graph.
        html = page.read_text(encoding="utf-8")
        updated, count = SCRIPT.subn(replace, html)
        if count:
            assert count == 2, (page, count)
            updated = ROOT.sub(lambda m: m[1] + f'data-hdc-practice-graph="{release}" ' + m[2], updated)
            page.write_text(updated, encoding="utf-8")
    return manifest
