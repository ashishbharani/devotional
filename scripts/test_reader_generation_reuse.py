"""Protect build-local Reader reuse, exact emission order, and fresh validation."""
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks import reader_books as rb, reader_translations as rt

def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()

def sha(value):
    return hashlib.sha256(value).hexdigest()

def expect_invalid(fn, expected):
    try:
        fn()
    except ValueError as exc:
        assert expected in str(exc), str(exc)
    else:
        raise AssertionError("Expected rejection: " + expected)

def book(slug, sizes):
    return {"id": slug, "title": slug, "language": "sa", "chapters": [
        {"number": ch, "title": f"Chapter {ch}", "passages": [
            {"id": f"{slug}-{ch}-{n}", "label": str(n), "text": f"Original fixture {ch}.{n}"}
            for n in range(1, size+1)]}
        for ch, size in enumerate(sizes, 1)]}

with TemporaryDirectory(prefix="reader-reuse-fixture-") as temp:
    root = Path(temp)
    source = root/"data"/"reader-books"
    translations = root/"data"/"reader-translations"
    source.mkdir(parents=True)
    translations.mkdir(parents=True)
    original = [book("fixture-a", (26, 1)), book("fixture-b", (1,))]
    raw = {f"{b['id']}.json": encoded(b) for b in original}
    for name, body in raw.items():
        (source/name).write_bytes(body)
    (source/"manifest.json").write_bytes(encoded({"outputs": {name: sha(body) for name, body in raw.items()}}))
    pack_path = translations/"fixture-a"/"en.json"
    pack_path.parent.mkdir()
    pid = "fixture-a-1-1"
    pack = {
        "schema": 1, "book": "fixture-a", "language": "en", "status": "reviewed",
        "sourceSha256": sha(raw["fixture-a.json"]),
        "review": {"reviewer": "Synthetic fixture", "reviewedOn": "2020-01-01",
                   "evidence": "https://example.invalid/fixture", "rightsNote": "Test only"},
        "translations": {pid: {"text": "Synthetic translation", "sourceSha256": sha(b"Original fixture 1.1")}},
    }
    pack_path.write_bytes(encoded(pack))
    with patch.dict(os.environ, {}, clear=True), patch.object(rb, "DATA", source), \
         patch.object(rt, "DATA", translations), patch.object(rt, "ROOT", root):
        books = rb.load_books()
        index, assets = rt.collect(books)
        before = encoded(books), encoded(assets), encoded(index)
        # Reference pre-change path, using the preserved list.index fallback and real renderer.
        expected = []
        for b in books:
            prefix = f"assets/reader-translations/{b['id']}/"
            meanings = {code: json.loads(assets[key]) for code in ("hi", "en")
                        if (key := prefix+code+".json") in assets}
            expected.append((f"reader/{b['id']}/index.md", b["title"], rb.contents(b)))
            bp = rb.pages(b)
            for page in bp:
                expected.append((page["path"]+"index.md", page["title"], rb.render(b, page, bp, meanings)))
        assert len(expected) == 6  # A overview+3 pages; B overview+1 page
        assert "Synthetic translation" in expected[1][2]
        with patch.object(rb, "load_books", side_effect=AssertionError("snapshot must not reload")), \
             patch.object(rt, "collect", side_effect=AssertionError("snapshot must not revalidate")):
            assert list(rb.generated_pages(books=books, assets=assets)) == expected
            assert (encoded(books), encoded(assets), encoded(index)) == before
            expect_invalid(lambda: list(rb.generated_pages(books=books)), "both books and assets")
            expect_invalid(lambda: list(rb.generated_pages(assets=assets)), "both books and assets")
            assert list(rb.generated_pages(books=[], assets={})) == []
        assert list(rb.generated_pages()) == expected  # standalone remains real validated path
        assert rb.render(books[0], rb.pages(books[0])[1], rb.pages(books[0])) == rb.render(
            books[0], rb.pages(books[0])[1], rb.pages(books[0]), page_index=1)
        # Ensure each new standalone invocation revalidates disk, not a persistent cached snapshot.
        (source/"fixture-a.json").write_bytes(raw["fixture-a.json"] + b" ")
        expect_invalid(lambda: list(rb.generated_pages()), "Reader text hash changed")
        (source/"fixture-a.json").write_bytes(raw["fixture-a.json"])
        bad_pack = dict(pack, sourceSha256="0"*64)
        pack_path.write_bytes(encoded(bad_pack))
        expect_invalid(lambda: list(rb.generated_pages()), "Unreviewed/stale/invalid Reader pack")
        pack_path.write_bytes(encoded(pack))
        assert list(rb.generated_pages()) == expected
print("PASS synthetic real Reader validator, exact bytes/path/order, input immutability, paired guard, fallback, fresh tamper rejection")

