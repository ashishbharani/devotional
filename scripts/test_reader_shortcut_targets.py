"""Guard all generated Reading shortcut fragments, including silent editions."""
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.update(HDC_READER_ADDITIONS="1", HDC_CINEMATIC_REVIEW="1", HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import generated_pages

checked = 0
silent = 0
for path, _, body in generated_pages():
    nav = re.search(r'<nav aria-label="Reading shortcuts">(.+?)</nav>', body)
    if not nav:
        continue
    for target in re.findall(r'href="#([^"]+)"', nav[1]):
        assert body.count(f'id="{target}"') == 1, (path, target)
    offers_listening = 'href="#reader-listen-shortcut-target"' in nav[1]
    assert offers_listening == ('id="reader-listen-shortcut-target"' in body), path
    checked += 1
    silent += not offers_listening
assert checked > 0 and 0 < silent < checked
print(f"PASS all {checked:,} Reader shortcut sets, including {silent:,} without listening")
