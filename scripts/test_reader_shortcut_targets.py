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
    navs = re.findall(r'<nav data-reader-shortcuts aria-label="Reading shortcuts" data-i18n-aria="readerShortcuts">(.+?)</nav>', body)
    # Every real chapter with actual passages must expose exactly one landmark.
    if 'data-reader-book=' in body and re.search(r'data-reader-passage(?:\s|=|>)', body):
        assert len(navs) == 1, (path, len(navs))
    if not navs:
        continue
    assert len(navs) == 1, path
    nav = navs[0]
    assert nav.count('data-i18n="readerShortcutFirst"') == 1, path
    assert nav.count('data-i18n="readerShortcutSources"') == 1, path
    for target in re.findall(r'href="#([^"]+)"', nav):
        assert body.count(f'id="{target}"') == 1, (path, target)
    offers_listening = 'href="#reader-listen-shortcut-target"' in nav
    assert nav.count('data-i18n="readerShortcutListen"') == int(offers_listening), path
    assert offers_listening == ('id="reader-listen-shortcut-target"' in body), path
    checked += 1
    silent += not offers_listening
assert checked > 0 and 0 < silent < checked
print(f"PASS all {checked:,} Reader shortcut sets, including {silent:,} without listening")
