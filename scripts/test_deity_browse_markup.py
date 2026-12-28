"""Fail closed on artwork inventory, page sizes, and thumbnail-only native fallback."""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks.devotional_artwork import (  # noqa: E402
    _artwork_collection, _unified_gallery, category_profile_asset,
    category_profile_thumbnail, defer_deity_thumbnail, deity_browse_controls,
)


class DeityBrowseMarkup(unittest.TestCase):
    def test_gallery_inventory_and_exact_lazy_fallback(self):
        rows = _artwork_collection()
        body = _unified_gallery(rows)
        self.assertEqual(body.count('data-gallery-name='), len(rows))
        self.assertEqual(body.count('data-deity-src='), len(rows))
        self.assertEqual(body.count('<noscript>'), len(rows))
        self.assertNotIn('-1254.webp', body)
        self.assertNotIn('srcset=', body)
        for row in rows:
            slug = row['gallery']
            card = re.search(rf'<figure id="gallery-card-{re.escape(slug)}".*?</figure>', body, re.S)
            self.assertIsNotNone(card)
            thumbnail = f'../../assets/images/deity-gallery/{category_profile_asset(row)}-{category_profile_thumbnail(row)}.webp'
            self.assertIn(f'data-deity-src="{thumbnail}"', card.group())
            self.assertIn(f'<noscript><img src="{thumbnail}"', card.group())
            self.assertEqual(card.group().count(f'href="{slug}/"'), 1)

    def test_26_december_accepted_portraits_in_compiled_gallery(self):
        import json
        manifests = [json.loads((ROOT / "data" / name).read_text()) for name in ("deity-artwork-approved-2026-12-26.json", "deity-artwork-approved-2026-12-26-batch2.json", "deity-artwork-approved-2026-12-26-batch3.json", "deity-artwork-approved-2026-12-26-batch4.json", "deity-artwork-approved-2026-12-26-batch5.json", "deity-artwork-approved-2026-12-26-batch6.json", "deity-artwork-approved-2026-12-26-batch7.json", "deity-artwork-approved-2026-12-26-batch8.json")]
        self.assertEqual([len(m["portraits"]) for m in manifests], [25, 24, 25, 25, 25, 25, 25, 25])
        site = ROOT / "site"
        gallery = site / "tools/art-gallery"
        category = site / "categories/01-deities-sub-deities-and-divine-forms"
        gallery_html = (gallery / "index.html").read_text(encoding="utf-8")
        category_html = (category / "index.html").read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r'id="gallery-card-[^"]+"', gallery_html)), 348)
        self.assertEqual(len(re.findall(r'id="deity-card-[^"]+"', category_html)), 348)
        self.assertEqual(category_html.count('class="dhc-deity-no-art"'), 0)
        self.assertEqual(category_html.count('<details class="dhc-deity-disclosure">'), 348)
        self.assertEqual(category_html.count('<summary class="dhc-deity-summary">'), 348)
        self.assertEqual(category_html.count('class="dhc-deity-artwork-link"'), 348)
        for card in re.findall(r'<section class="abp-group" id="deity-card-[^"]+".*?</section>', category_html, re.S):
            summary = re.search(r'<summary class="dhc-deity-summary">.*?</summary>', card, re.S).group()
            self.assertIn('data-deity-src=', summary)
            self.assertIn('<noscript>', summary)
            self.assertNotIn('abp-group__forms', summary)
            self.assertNotIn('<small>', summary)
            self.assertIn('class="abp-group__forms"', card.split('</summary>', 1)[1])
        for row in [row for manifest in manifests for row in manifest["portraits"]]:
            slug = row["catalogue"]
            gallery_card = re.search(rf'<figure id="gallery-card-{re.escape(slug)}".*?</figure>', gallery_html, re.S)
            category_card = re.search(rf'<section class="abp-group" id="deity-card-{re.escape(slug)}".*?</section>', category_html, re.S)
            self.assertIsNotNone(gallery_card, slug)
            self.assertIsNotNone(category_card, slug)
            for card in (gallery_card.group(), category_card.group()):
                self.assertIn(f'/deity-gallery/{slug}-256.webp', card)
                self.assertIn('data-gallery-variants="1"', card)
                self.assertNotIn('No artwork yet', card)
                self.assertNotIn('-1254.webp', card)
            profile = (category / slug / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'/tools/art-gallery/{slug}/', profile)
            detail = (gallery / slug / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'../#gallery-card-{slug}', detail)
            self.assertIn(f'/categories/01-deities-sub-deities-and-divine-forms/{slug}/', detail)
            self.assertEqual(detail.count('data-gallery-edition="additional"'), 1)
            self.assertNotIn('data-gallery-edition="original"', detail)
            self.assertIn(f'/deity-gallery/{slug}-640.webp', detail)
            self.assertIn(f'/deity-gallery/{slug}-1254.webp', detail)
            self.assertIn("Devotional illustration.", detail)
            self.assertIn("Disclaimer &amp; Terms of Access", detail)
            self.assertNotIn("Owner-approved AI-generated devotional illustration", detail)

    def test_central_artwork_provenance_and_quiet_captions(self):
        from hooks.devotional_artwork import pages, _ART_CREDIT
        legal = (ROOT / "docs/disclaimer.md").read_text()
        editorial = (ROOT / "docs/legal/editorial.md").read_text()
        rights = (ROOT / "docs/legal/copyright.md").read_text()
        registry = (ROOT / "DEITY_ARTWORK.md").read_text()
        footer = (ROOT / "theme/partials/abp-project-footer.html").read_text()
        self.assertIn("Digitally created and AI-assisted devotional illustrations are artistic representations", legal)
        self.assertIn("Editorial and AI Policy", legal)
        self.assertIn("generated or illustrative images must not be presented as verified portraits", editorial)
        self.assertIn("https://github.com/ashishbharani/devotional", rights)
        self.assertIn("artwork, covers and signatures are separate content", rights)
        self.assertIn("The artwork was generated with the built-in image tool", registry)
        self.assertIn("not a", registry)
        self.assertIn("not a photograph or certified reproduction", _ART_CREDIT)
        self.assertIn('disclaimer/">Disclaimer &amp; Terms', footer)
        self.assertIn('legal/">Legal &amp; Compliance Centre', footer)
        rendered = dict((path, body) for path, _, body in pages())
        for row in _artwork_collection():
            body = rendered[f"tools/art-gallery/{row['gallery']}/index.md"]
            figures = re.findall(r'<figure[^>]*class="dhc-art-view"[^>]*>.*?</figure>', body, re.S)
            self.assertTrue(figures, row["gallery"])
            self.assertIn("../../../disclaimer.md", body)
            for figure in figures:
                self.assertIn("Devotional illustration.", figure)
                self.assertNotIn("AI-generated", figure)
                self.assertNotIn("image generation tool", figure)
                self.assertNotIn("<details", figure)

    def test_exact_options_and_future_legacy_srcset_protection(self):
        for mode in ('gallery', 'category'):
            panel = deity_browse_controls(mode, **({"total": 348, "illustrated": 348} if mode == "category" else {}))
            sizes = re.search(r'<select data-browse-size(?: disabled)?>(.*?)</select>', panel).group(1)
            if mode == "category":
                self.assertIn('data-deity-pending>', panel)
                self.assertIn('348 of 348 deities · 348 illustrated', panel)
                self.assertIn('All 348 deities', panel)
                self.assertIn('data-deity-fallback', panel)
                self.assertEqual(len(re.findall(r'<(?:input|select|button)\b[^>]* disabled>', panel)), 7)
            else:
                self.assertIn('data-gallery-filter hidden>', panel)
                self.assertNotIn('data-deity-pending', panel)
            self.assertEqual(re.findall(r'value="(\d+)"', sizes), ['10', '15', '25', '30', '50'])
            self.assertIn('value="15" selected', sizes)
            self.assertIn('value="thumbnails"', panel)
            self.assertIn('value="list"', panel)
            self.assertEqual('value="missing"' in panel, mode == 'category')
            self.assertEqual('<details class="dhc-deity-filter-disclosure"><summary>Search and filters</summary>' in panel, mode == 'category')
            self.assertNotIn('<details open', panel)
        deferred = defer_deity_thumbnail('<img src="approved-640.webp" srcset="approved-640.webp 640w, approved-1254.webp 1254w" sizes="100vw" loading="lazy" alt="Original">')
        self.assertNotIn('1254', deferred)
        self.assertIn('data-deity-src="approved-640.webp"', deferred)
        self.assertIn('<noscript><img src="approved-640.webp" loading="lazy" alt="Original">', deferred)


if __name__ == '__main__':
    unittest.main()
