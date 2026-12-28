"""Read-only exact byte comparison of the isolated shared-control production builds."""
from pathlib import Path
import gzip
import hashlib
import json
import re
import sys

from stylesheet_bundle import rebase_css

base, candidate = map(Path, sys.argv[1:3])
shared = "stylesheets/hdc-shared-control-depth.css"
manifest = "assets/stylesheet-bundle.json"
def files(root):
    return {p.relative_to(root).as_posix(): p for p in root.rglob("*") if p.is_file()}
def sha(data):
    return hashlib.sha256(data).hexdigest()
def exact_replace(data, old, new, label):
    assert data.count(old) == 1, label
    return data.replace(old, new, 1)

a, b = files(base), files(candidate)
am, bm = (json.loads(x[manifest].read_bytes()) for x in (a, b))
assert set(am) == set(bm) == {"schema", "bundle", "sitePath", "bytes", "sources"}
assert am["schema"] == bm["schema"] == 1
assert am["sitePath"] == bm["sitePath"] == "/devotional/"
old_bundle, new_bundle = am["bundle"], bm["bundle"]
assert old_bundle != new_bundle
assert set(a) - set(b) == {old_bundle}
assert set(b) - set(a) == {new_bundle, shared}
shared_bytes = b[shared].read_bytes()
assert sha(shared_bytes) == sys.argv[3]
assert shared_bytes == Path("docs", shared).read_bytes()
old_sources, new_sources = am["sources"], bm["sources"]
marker = "stylesheets/hdc-tools-chamber.css"
assert [x["path"] for x in old_sources].count(marker) == 1
pos = [x["path"] for x in old_sources].index(marker) + 1
expected = old_sources[:pos] + [{"path": shared, "sha256": sha(shared_bytes)}] + old_sources[pos:]
assert new_sources == expected
for fileset, m in ((a, am), (b, bm)):
    parts = []
    for item in m["sources"]:
        raw = fileset[item["path"]].read_bytes()
        assert sha(raw) == item["sha256"], item["path"]
        parts.append(rebase_css(raw.decode("utf-8"), item["path"]))
    rebuilt = "\n".join(parts).encode("utf-8")
    assert rebuilt == fileset[m["bundle"]].read_bytes()
    assert m["bundle"] == "stylesheets/hdc-preview-" + sha(rebuilt)[:16] + ".css"
    assert m["bytes"] == len(rebuilt)
    assert fileset[manifest].read_bytes() == json.dumps(m, separators=(",", ":")).encode()
expected_manifest = dict(am, bundle=new_bundle, bytes=bm["bytes"], sources=expected)
assert expected_manifest == bm

aw, bw = a["sw.js"].read_bytes(), b["sw.js"].read_bytes()
vp = br'const VERSION = "([0-9a-f]{12})";'
sp = br"const SHELL = (\[[^\n]*\]);"
av, bv = re.findall(vp, aw), re.findall(vp, bw)
ash, bsh = re.findall(sp, aw), re.findall(sp, bw)
assert len(av) == len(bv) == len(ash) == len(bsh) == 1 and av[0] != bv[0]
old_shell, new_shell = json.loads(ash[0]), json.loads(bsh[0])
assert old_shell.count(old_bundle) == 1 and shared not in old_shell
assert old_shell.count("stylesheets/hdc-home-room-cohesion.css") == 1
expect_shell = [new_bundle if x == old_bundle else x for x in old_shell]
expect_shell.insert(expect_shell.index("stylesheets/hdc-home-room-cohesion.css") + 1, shared)
assert new_shell == expect_shell, (old_shell, new_shell)
assert len(new_shell) == len(set(new_shell))
assert bsh[0] == json.dumps(expect_shell, separators=(",", ":")).encode()
expected_worker = exact_replace(aw, ash[0], bsh[0], "shell")
expected_worker = exact_replace(expected_worker,
    b'const VERSION = "' + av[0] + b'";',
    b'const VERSION = "' + bv[0] + b'";', "version")
assert expected_worker == bw, "Worker differs beyond exact shell/version"

old_link = ('<link rel="stylesheet" href="/devotional/' + old_bundle + '">').encode()
new_link = ('<link rel="stylesheet" href="/devotional/' + new_bundle + '">').encode()
version_re = br'<meta name="hdc-reader-release" content="(?:__HDC_READER_RELEASE__|[0-9a-f]{12})">'
old_stamp = b'<meta name="hdc-reader-release" content="' + av[0] + b'">'
new_stamp = b'<meta name="hdc-reader-release" content="' + bv[0] + b'">'
home_old = b'<link rel=stylesheet href=stylesheets/hdc-home-room-cohesion.css>'
home_new = home_old + b'\n<link rel=stylesheet href=stylesheets/hdc-shared-control-depth.css>'
changed_html = stamped = cinematic_spacing = 0
cinematic_meta = b'<meta name="hdc-cinematic-review" content="living-light">'
cinematic_indent = b'\n  '
other = []
for path in sorted(set(a) & set(b)):
    x, y = a[path].read_bytes(), b[path].read_bytes()
    if path in {manifest, "sw.js"}:
        continue
    if path == "index.html":
        assert exact_replace(x, home_old, home_new, path) == y
        continue
    if path.endswith(".html"):
        before = x
        if old_link in x:
            x = exact_replace(x, old_link, new_link, path)
            changed_html += 1
            # The bundler removes only link tag spans, leaving one exact newline
            # and two spaces from the approved appended shared link. No other
            # whitespace normalization is permitted.
            assert x.count(cinematic_meta) == 1, path
            blank_count = 4 if path == 'reader/index.html' else 5
            blank_anchor = cinematic_meta + cinematic_indent * blank_count
            expected_next = b'<link rel="stylesheet"' if path == 'reader/index.html' else b'<script defer src="'
            assert x.count(blank_anchor + expected_next) == 1, path
            x = exact_replace(x, blank_anchor + expected_next,
                              blank_anchor + cinematic_indent + expected_next, path)
            cinematic_spacing += 1
        else:
            assert new_link not in y, path
        if re.findall(version_re, before) or re.findall(version_re, y):
            assert path.startswith("reader/"), path
            assert re.findall(version_re, before) == [old_stamp], path
            assert re.findall(version_re, y) == [new_stamp], path
            x = exact_replace(x, old_stamp, new_stamp, path)
            stamped += 1
        else:
            assert b"hdc-reader-release" not in before and b"hdc-reader-release" not in y, path
        assert x == y, ("HTML changed beyond exact stylesheet and reader stamp", path)
    elif x != y:
        assert path == "sitemap.xml.gz" and gzip.decompress(x) == gzip.decompress(y), path
        other.append(path)
assert changed_html == 7054, changed_html
assert stamped == 3428, stamped
assert cinematic_spacing == 7054, cinematic_spacing
print(f"PASS exact generated inventory: {len(a)} baseline files, {len(b)} candidate files; "
      f"{changed_html} exact bundle href replacements and {cinematic_spacing} exact three-byte cinematic-link indentation insertions; {stamped} exact Reader marker replacements; "
      f"Home link insertion, new standalone CSS + ordered source manifest, precise bundle/shell/cache version; "
      f"all other bytes unchanged (gzip identity: {other}); approved art/content preserved.")
