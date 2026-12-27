"""Verify approved artwork is mapped exactly, built and scoped to Category 1."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks.deity_art import APPROVED, PREVIEW_VERSIONS, LIFELIKE_PREVIEWS, V15_NAMES, portrait  # noqa: E402
from hooks import generate  # noqa: E402

assert len(APPROVED) == 55
assert PREVIEW_VERSIONS == {"chandra": 4, "brahma": 4, "rahu": 2, "shukra": 2}
assert len(LIFELIKE_PREVIEWS) == 20
assert LIFELIKE_PREVIEWS["bhairava"] == "bhairava-lifelike-corrected.png"
assert LIFELIKE_PREVIEWS["kamakshi"] == "kamakshi-lifelike-preview.png"
assert LIFELIKE_PREVIEWS["nataraja"] == "nataraja-lifelike-preview.png"
assert set(LIFELIKE_PREVIEWS) <= {slug for slug, _ in APPROVED.values()}
assert len(list((ROOT / "docs/assets/images/deities").glob("*.webp"))) == 110
for unapproved in ("JAGANNATH", "VARAHA", "SUDARSHANA", "VAISHNO DEVI", "SHIVA", "UNKNOWN"):
    assert portrait(unapproved) == "", unapproved
data = generate.load()
category = next(c for c in data["categories"] if c["num"] == 1)
html = generate.page_category(category)
assert html.count('class="abp-deity-portrait"') == len(APPROVED)
for c in data["categories"]:
    if c["num"] != 1:
        assert 'class="abp-deity-portrait"' not in generate.page_category(c)
groups = {g["name"]: g for g in category["merged"]}
for name, (slug, label) in APPROVED.items():
    labels = [label for label in groups if V15_NAMES.get(label, label) == name]
    assert len(labels) == 1, (name, labels)
    current = labels[0]
    group = groups[current]
    section = next(s for s in html.split('<section class="abp-group">')[1:] if f'>{current}</span>' in s)
    assert f"/{slug}-640.webp" in section, name
    assert section.count('class="abp-deity-portrait"') == 1
    for width in (640, 1254):
        source = ROOT / f"docs/assets/images/deities/{slug}-{width}.webp"
        built = ROOT / f"site/assets/images/deities/{slug}-{width}.webp"
        assert source.read_bytes() == built.read_bytes(), source
        # Nine detailed figures need a slightly larger large-image budget.
        assert source.stat().st_size < (800_000 if slug == "navagraha" else 700_000), source
    for part in (group["parts"][0], group["parts"][-1]):
        page = (ROOT / "site" / part["url"] / "index.html").read_text(encoding="utf-8")
        assert f"/{slug}-640.webp" in page, name
        assert f"3D devotional illustration of {label}" in page, name
home = (ROOT / "site/index.html").read_text(encoding="utf-8")
assert home.count('class="abp-deity-portrait"') == 10
assert "assets/images/deities/navagraha-640.webp" in home
assert home.count('class="udhc-guardian-portrait"') == 2
guardians = home.split('<div class="udhc-guardians"', 1)[1].split('</section>', 1)[0]
assert '<p class="udhc-plaque" lang="sa">श्री गणेश</p>' in home
assert '<figcaption lang="sa">॥ श्री गणेशाय नमः ॥</figcaption>' in guardians
assert '<figcaption>ॐ नमः शिवाय</figcaption>' in guardians
for slug in ("ganesha", "shiva"):
    assert f'assets/images/deities/{slug}-640.webp' in guardians
    assert f'assets/images/deities/{slug}-1254.webp' in guardians
    assert f'assets/images/royal-home/{slug}.webp' not in home
print("PASS approved deity art: 55 exact identities, 110 responsive assets, revised lifelike selections, all Category 1 mappings and section endpoints, ten homepage portraits; unavailable art excluded")

# 26 December review: verify exactly the accepted identities, asset digests and
# scoped insertion without treating names/aliases as visual permissions.
import hashlib
import json
import os
from unittest.mock import patch
from hooks.devotional_artwork import (  # noqa: E402
    CATEGORY_1_PROFILE_PREFIX, _artwork_collection, _unified_gallery,
    category_profile, category_profile_asset, category_profile_thumbnail, pages,
)
reviews = [
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch2.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch3.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch4.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch5.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch6.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch7.json").read_text()),
    json.loads((ROOT / "data/deity-artwork-approved-2026-12-26-batch8.json").read_text()),
]
# Owner-approved visual refinements are an exact overlay on immutable review records.
refinement_doc = json.loads((ROOT / "data/deity-artwork-refinements-2026-12-26.json").read_text())
assert refinement_doc["format"] == 1 and refinement_doc["approval_date"] == "2026-12-26"
refinements = refinement_doc["refinements"]
assert len(refinements) == 9
refined_by_slug = {row["catalogue"]: row for row in refinements}
assert sorted(refined_by_slug) == ['annanmar-swamigal-ponnar-shankar', 'bhramaramba', 'bhramari-devi', 'dhumravarna-ganapati', 'maihar-sharda-devi-madhya-pradesh', 'peddamma-thalli-jubilee-hills', 'pochamma-thalli-pochamma-gramadevi', 'vaishnavi-devi', 'viruddhachalam-periyanayaki-amman']
historical_by_slug = {row["catalogue"]: row for review in reviews for row in review["portraits"]}
for slug, revised in refined_by_slug.items():
    previous = historical_by_slug[slug]
    assert revised["superseded_original_sha256"] == previous["original_sha256"], slug
    assert revised["superseded_responsive_assets"] == previous["responsive_assets"], slug
    assert revised["revision_note"] and revised["owner_approval_date"] == "2026-12-26"
    assert revised["revised_original_sha256"] != previous["original_sha256"]
    assert len(revised["revised_original_sha256"]) == 64
    assert [(v["path"], v["width"]) for v in revised["responsive_assets"]] == [(v["path"], v["width"]) for v in previous["responsive_assets"]]
    assert all(a["sha256"] != b["sha256"] for a, b in zip(revised["responsive_assets"], previous["responsive_assets"])), slug
collection = _artwork_collection()
assert len(collection) == 348 == reviews[-1]["new_gallery_count"]
assert len(category["merged"]) == 348
assert len({row["catalogue"] for row in collection}) == 348
assert 348 - len(collection) == 0
assert [(r["previous_gallery_count"], r["new_gallery_count"], len(r["portraits"])) for r in reviews] == [(149, 174, 25), (174, 198, 24), (198, 223, 25), (223, 248, 25), (248, 273, 25), (273, 298, 25), (298, 323, 25), (323, 348, 25)]
for review in reviews:
    assert review["category_one_catalogue_count"] == 348
    start, end = review["previous_gallery_count"], review["new_gallery_count"]
    assert hashlib.sha256(json.dumps(collection[:start], sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest() == review["previous_gallery_prefix_sha256"]
    assert {row["catalogue"] for row in collection[start:end]} == {row["catalogue"] for row in review["portraits"]}
gallery_pages = {route: body for route, _, body in pages()}
index = gallery_pages["tools/art-gallery/index.md"]
category_by_slug = {g["slug"]: g for g in category["merged"]}
with patch.object(generate, "PRACTICE_PREVIEW", True), patch.dict(os.environ, {"HDC_ROUND1_PREVIEW": "1"}):
    for row in [row for review in reviews for row in review["portraits"]]:
        slug, title = row["catalogue"], row["title"]
        group = category_by_slug[slug]
        profile = category_profile(group["url"])
        assert group["name"] == row["catalogue_label"], slug
        assert profile == {"catalogue": slug, "gallery": slug, "title": title, "original": None, "owner_generated": True}, slug
        assert category_profile_asset(profile) == slug and category_profile_thumbnail(profile) == 256
        assert index.count(f'id="gallery-card-{slug}"') == 1
        assert f'/deity-gallery/{slug}-256.webp' in index
        assert f'/deity-gallery/{slug}-1254.webp' not in index
        assert f'/{slug}-256.webp' in generate.category_group_portrait(category, group)
        detail = gallery_pages[f"tools/art-gallery/{slug}/index.md"]
        assert detail.count("<figure") == 1 and 'data-gallery-edition="original"' not in detail
        assert f'/deity-gallery/{slug}-1254.webp' in detail
        assert "Devotional illustration." in detail
        assert "../../../disclaimer.md" in detail
        assert "Owner-approved AI-generated devotional illustration" not in detail
        assert f'../index.md#gallery-card-{slug}' in detail
        assert f'/categories/01-deities-sub-deities-and-divine-forms/{slug}/' in detail
        assert row["iconography_references"] and row["artistic_note"]
        for v in refined_by_slug.get(slug, row)["responsive_assets"]:
            asset = ROOT / "docs/assets/images/deity-gallery" / v["path"]
            built = ROOT / "site/assets/images/deity-gallery" / v["path"]
            assert asset.read_bytes() == built.read_bytes(), asset
            assert hashlib.sha256(asset.read_bytes()).hexdigest() == v["sha256"], asset
            assert asset.stat().st_size == v["size"], asset
            if v["width"] == 256:
                assert v["size"] <= 45_000, asset
            if v["width"] == 1254:
                assert v["size"] < 800_000, asset
print("PASS 26 December: 199 accepted new route placements in eight batches, 597 verified responsive assets, 348 gallery entries, 0 remaining; all prior prefixes unchanged.")

print("PASS owner-approved scoped visual refinements: 9 identities, exact active image hashes and immutable superseded approval records.")

# Tamraparni is an explicit alternate catalogue route, not a newly generated artwork.
assert historical_by_slug["tamraparni-river-devi"]["original_sha256"] == historical_by_slug["tamraparni-river-devi-tamil-nadu"]["original_sha256"]
for size in (256,640,1254):
    a=ROOT / "docs/assets/images/deity-gallery" / f"tamraparni-river-devi-{size}.webp"
    b=ROOT / "docs/assets/images/deity-gallery" / f"tamraparni-river-devi-tamil-nadu-{size}.webp"
    assert a.read_bytes() == b.read_bytes()
assert len({row["original_sha256"] for review in reviews for row in review["portraits"]}) == 198
print("PASS 348/348 assigned, 198 new unique originals plus one approved alias reuse.")
