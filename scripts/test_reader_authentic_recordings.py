"""Fast metadata-only tests: never request or read an audio file."""
import unittest
from unittest import mock
from urllib.parse import urlsplit
from hooks.reader_authentic_recordings import coverage_for_book, coverage_summary, coverage_badge, coverage_panel

BOOK_IDS = ["bhagavad-gita","ramcharitmanas","mahabharata","valmiki-ramayana","hanuman-chalisa","ashtavakra-gita","patanjali-yoga-sutras","katha-upanishad","isha-upanishad","kena-upanishad","mundaka-upanishad","aitareya-upanishad","prashna-upanishad","taittiriya-upanishad","tiruppavai","manache-shlok","gunamala","yamuna-catuhshloki","yamuna-stotraratna","hatha-yoga-pradipika","devi-mahatmya","yajnavalkya-smriti","brahma-sutra","atharvaveda-paippalada","adhyatma-ramayanam-kilippattu","kaivalya-upanishad","narayana-upanishad","shvetashvatara-upanishad","paduka-panchaka","kaushitaki-upanishad-cowell-1861","shvetashvatara-upanishad-muller-1884","sanatsujatiya-telang-1882","maitri-upanishad-muller-1884","kena-upanishad-muller-1879","kaivalya-upanishad-aiyar-1914"]

def gita():
    chapters = [
        {"number": n, "passages": []} for n in range(1, 19)
    ]
    return {"id": "bhagavad-gita", "chapters": chapters}, [
        {"path": "reader/bhagavad-gita/chapter-1/", "chapter": chapters[0], "part": 1, "passages": []},
        {"path": "reader/bhagavad-gita/chapter-2/", "chapter": chapters[1], "part": 1,
         "passages": [{"id": "gita-2-48"}, {"id": "gita-2-49"}, {"id": "gita-2-50"}]},
    ]

class AuthenticCoverageTests(unittest.TestCase):
    def test_exact_live_inventory_truth(self):
        book, pages = gita()
        self.assertEqual(len(BOOK_IDS), 35)
        self.assertEqual(len(set(BOOK_IDS)), 35)
        with mock.patch("builtins.open", side_effect=AssertionError("No file access in coverage projection")):
            rows = {slug: coverage_for_book(book if slug == "bhagavad-gita" else {"id": slug},
                          pages if slug == "bhagavad-gita" else [],
                          gita_chapter_available=True, gita_verses_available=True,
                          separate_witness_available=True)
                    for slug in BOOK_IDS}
            self.assertEqual(sum(r["state"] == "partial" for r in rows.values()), 1)
            self.assertEqual(sum(r["state"] == "separate" for r in rows.values()), 1)
            self.assertEqual(sum(r["state"] == "unavailable" for r in rows.values()), 33)
            self.assertIn("0 of 35 complete-book recordings", coverage_summary(rows.values()))
            self.assertIn("33 without an available", coverage_summary(rows.values()))
            self.assertEqual(rows["narayana-upanishad"]["state"], "unavailable")
            self.assertEqual(rows["narayana-upanishad"]["links"], [])
            self.assertEqual(rows["shvetashvatara-upanishad"]["state"], "unavailable")
            self.assertEqual(rows["shvetashvatara-upanishad"]["links"], [])
            self.assertEqual(rows["paduka-panchaka"]["state"], "unavailable")
            self.assertEqual(rows["maitri-upanishad-muller-1884"]["state"], "unavailable")
            self.assertEqual(rows["kena-upanishad-muller-1879"]["state"], "unavailable")
            self.assertEqual(rows["paduka-panchaka"]["links"], [])
            self.assertIn("1 of 18 chapters + 3 individual verses", coverage_badge(rows["bhagavad-gita"]))
            for slug, row in rows.items():
                panel = coverage_panel(row, "reader/" + slug + "/")
                self.assertNotIn("<audio", panel)
                self.assertNotIn("<button", panel)
                self.assertNotIn("autoplay", panel)
                if row["state"] == "unavailable":
                    self.assertIn("No verified authentic recording available", panel)
                    self.assertNotIn("<a ", panel)
                for route, label, credit in row["links"]:
                    self.assertFalse(urlsplit(route).scheme)
                    self.assertIn("CC BY", credit)

    def test_exact_existing_targets_and_no_duplicate_track(self):
        book, pages = gita()
        row = coverage_for_book(book, pages, gita_chapter_available=True, gita_verses_available=True)
        self.assertEqual([r[0] for r in row["links"]], [
            "reader/bhagavad-gita/chapter-1/#reader-listen-shortcut-target",
            "reader/bhagavad-gita/chapter-2/#gita-2-48",
            "reader/bhagavad-gita/chapter-2/#gita-2-49",
            "reader/bhagavad-gita/chapter-2/#gita-2-50",
        ])
        panel = coverage_panel(row, "reader/bhagavad-gita/")
        self.assertIn('href="chapter-1/#reader-listen-shortcut-target"', panel)
        self.assertIn('href="chapter-2/#gita-2-50"', panel)
        self.assertIn("Soorya Hebbar, CC BY-SA 4.0", panel)
        self.assertEqual(panel.count("NehalDaveND, CC BY-SA 4.0"), 3)
        self.assertNotIn(".mp3", panel)
        isha = coverage_panel(coverage_for_book({"id": "isha-upanishad"}, [], separate_witness_available=True), "reader/isha-upanishad/")
        self.assertIn('href="../../tools/recitation-studio/transcripts/"', isha)
        self.assertIn("Separate source witness", isha)
        self.assertIn("no word timing", isha)
        self.assertIn("CC BY 4.0", isha)

    def test_failure_and_release_flags_are_honest(self):
        book, pages = gita()
        self.assertEqual(coverage_for_book(book, [])["state"], "unavailable")
        self.assertEqual(coverage_for_book({"id": "isha-upanishad"}, [])["state"], "unavailable")
        with self.assertRaises(ValueError):
            coverage_for_book(book, [], gita_chapter_available=True)
        with self.assertRaises(ValueError):
            coverage_for_book(book, pages[:1], gita_verses_available=True)
        with self.assertRaises(ValueError):
            coverage_for_book(book, pages + [pages[1]], gita_verses_available=True)

if __name__ == "__main__":
    unittest.main()
