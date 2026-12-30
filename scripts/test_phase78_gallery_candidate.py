"""Verify the reviewed artwork variants do not become an inferred mapping."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks.devotional_artwork import (  # noqa: E402
    CATEGORY_1_PROFILE_PREFIX, category_profile, category_profile_asset, pages,
)

NEW = (
    "goda-devi-andal", "bhudevi-bhumi", "ekadanta-ganapati", "mahaganapati",
    "padmanabha", "lakshmi-hayagriva", "lakshmi-narasimha-vishnu-vishnu-lakshmi-and-forms",
    "varadaraja-vishnu",
    "khandoba-malhari-martanda",
    "matsya-avatara",
    "kurma-avatara",
    "vamana-avatara",
    "navadurga-shailaputri",
    "navadurga-brahmacharini",
    "navadurga-chandraghanta",
    "navadurga-kushmanda",
    "navadurga-skandamata",
    "navadurga-katyayani",
    "navadurga-kalaratri",
    "navadurga-mahagauri",
    "navadurga-siddhidatri",
    "mayureshvara-ganapati",
    "padmavati-thayar-tiruchanur",
    "ranganayaki-thayar-srirangam",
    "rukmini",
)
VENK = "venkateshwara-balaji-srinivasa"
VARIANT = VENK + "-lifelike-2026-12-21"

class ApprovedGallery(unittest.TestCase):
    def test_exact_profiles_and_gallery(self):
        generated = {route: body for route, _, body in pages()}
        index = generated["tools/art-gallery/index.md"]
        for slug in (*NEW, VENK):
            row = category_profile(CATEGORY_1_PROFILE_PREFIX + slug + "/")
            self.assertEqual(row["gallery"], slug)
            selected = VARIANT if slug == VENK else slug
            self.assertEqual(category_profile_asset(row), selected)
            self.assertEqual(index.count(f'id="gallery-card-{slug}"'), 1)
            self.assertIn(f'/deity-gallery/{selected}-256.webp', index)
            detail = generated[f"tools/art-gallery/{slug}/index.md"]
            self.assertIn(f"../index.md#gallery-card-{slug}", detail)
            self.assertIn(f"/deity-gallery/{selected}-1254.webp", detail)
            self.assertIn("Devotional illustration.", detail)
            self.assertIn("../../../disclaimer.md", detail)
            self.assertNotIn("Owner-approved AI-generated devotional illustration", detail)
            if slug != VENK:
                self.assertEqual(detail.count("<figure"), 1)
                self.assertNotIn('data-gallery-edition="original"', detail)
            for width in (256, 640, 1254):
                self.assertTrue((ROOT / f"docs/assets/images/deity-gallery/{selected}-{width}.webp").is_file())
        # These formerly absent routes were explicitly approved in batches 4 and 5 on 26 December.
        for slug, title in (
            ("venkateshwara-vishnu-vishnu-lakshmi-and-forms", "Venkateshwara (Vishnu form)"),
            ("katyayani", "Katyayani"),
        ):
            row = category_profile(CATEGORY_1_PROFILE_PREFIX + slug + "/")
            self.assertEqual(row, {
                "catalogue": slug, "gallery": slug, "title": title,
                "original": None, "owner_generated": True,
            })
            self.assertEqual(category_profile_asset(row), slug)
            self.assertEqual(index.count(f'id="gallery-card-{slug}"'), 1)
            self.assertIn(f'/deity-gallery/{slug}-256.webp', index)
            separate_detail = generated[f"tools/art-gallery/{slug}/index.md"]
            self.assertIn(f"../index.md#gallery-card-{slug}", separate_detail)
            self.assertIn(f"/deity-gallery/{slug}-1254.webp", separate_detail)
            self.assertEqual(separate_detail.count("<figure"), 1)
            self.assertNotIn('data-gallery-edition="original"', separate_detail)
            for width in (256, 640, 1254):
                self.assertTrue((ROOT / f"docs/assets/images/deity-gallery/{slug}-{width}.webp").is_file())
        self.assertIsNone(category_profile(CATEGORY_1_PROFILE_PREFIX + "unapproved-test-identity/"))
        detail = generated[f"tools/art-gallery/{VENK}/index.md"]
        self.assertEqual(detail.count("<figure"), 3)
        self.assertIn('/deities/venkateswara-1254.webp', detail)
        self.assertIn('/deity-gallery/venkateshwara-balaji-srinivasa-1254.webp', detail)
        for value in ("original", "additional", "featured"):
            self.assertEqual(detail.count(f'<option value="{value}"'), 1)

if __name__ == "__main__":
    unittest.main()
