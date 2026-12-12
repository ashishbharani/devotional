"""Build a small, per-book source-excerpt lookup from the verified Reader witnesses."""
from __future__ import annotations
import json
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from hooks.reader_books import load_books,pages  # noqa: E402
target=ROOT/'docs'/'assets'/'scripture-companion'
for book in load_books():
    rows=[]
    for page in pages(book):
        for passage in page['passages']:
            value=' '.join(passage['text'].split())
            excerpt=value[:220]+('…' if len(value)>220 else '')
            rows.append([passage['id'],passage['label'],page['path']+'#'+passage['id'],excerpt,passage.get('language',book['language'])])
    assert len(rows)==len({row[2] for row in rows})>0
    (target/(book['id']+'.json')).write_text(json.dumps({'edition':book.get('editionNote',''),'rows':rows},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
