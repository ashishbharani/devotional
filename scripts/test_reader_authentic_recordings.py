"""Fast metadata-only tests: never request or read an audio file."""
import subprocess
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import urlsplit
from hooks.reader_authentic_recordings import coverage_for_book, coverage_summary, coverage_badge, coverage_panel
from hooks.reader_single_verse_audio import RECORDINGS, recording_control

BOOK_IDS = ["bhagavad-gita","ramcharitmanas","mahabharata","valmiki-ramayana","hanuman-chalisa","ashtavakra-gita","patanjali-yoga-sutras","katha-upanishad","isha-upanishad","kena-upanishad","mundaka-upanishad","aitareya-upanishad","prashna-upanishad","taittiriya-upanishad","tiruppavai","manache-shlok","gunamala","yamuna-catuhshloki","yamuna-stotraratna","hatha-yoga-pradipika","devi-mahatmya","yajnavalkya-smriti","brahma-sutra","atharvaveda-paippalada","adhyatma-ramayanam-kilippattu","kaivalya-upanishad","narayana-upanishad","shvetashvatara-upanishad","paduka-panchaka","kaushitaki-upanishad-cowell-1861","shvetashvatara-upanishad-muller-1884","sanatsujatiya-telang-1882","maitri-upanishad-muller-1884","kena-upanishad-muller-1879","kaivalya-upanishad-aiyar-1914","chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"]

# Existing published source identities, not newly qualified recordings.
# Git blob IDs and sizes bind the committed entries; no audio payload is read,
# decoded, fetched, or hashed by this metadata-only test.
GITA_VERSE_ASSET_METADATA = {
    "gita-2-48": ("योगस्थः कुरु कर्माणि", "48", "465464107", "e4dd78769e12b36512e86b847cd81c78c8cb8518", 121669),
    "gita-2-49": ("दूरेण ह्यवरं कर्म", "49", "465452531", "60da3fb8912d42527d30118e95e09dc0f650c2c9", 120206),
    "gita-2-50": ("बुद्धियुक्तो जहातीह", "50", "942797198", "a9c003aed93d1514373630021935a4a01efddb13", 118743),
}
ROOT = Path(__file__).resolve().parents[1]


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
        self.assertEqual(len(BOOK_IDS), 38)
        self.assertEqual(len(set(BOOK_IDS)), 38)
        with mock.patch("builtins.open", side_effect=AssertionError("No file access in coverage projection")):
            rows = {slug: coverage_for_book(book if slug == "bhagavad-gita" else {"id": slug},
                          pages if slug == "bhagavad-gita" else [],
                          gita_chapter_available=True, gita_verses_available=True,
                          separate_witness_available=True)
                    for slug in BOOK_IDS}
            self.assertEqual(sum(r["state"] == "partial" for r in rows.values()), 1)
            self.assertEqual(sum(r["state"] == "separate" for r in rows.values()), 1)
            self.assertEqual(sum(r["state"] == "unavailable" for r in rows.values()), 36)
            self.assertIn("0 of 38 complete-book recordings", coverage_summary(rows.values()))
            self.assertIn("36 without an available", coverage_summary(rows.values()))
            self.assertEqual(rows["chandogya-upanishad"]["state"], "unavailable")
            self.assertEqual(rows["chandogya-upanishad"]["links"], [])
            self.assertEqual(rows["manache-shlok-1891"]["state"], "unavailable")
            self.assertEqual(rows["manache-shlok-1891"]["links"], [])
            self.assertEqual(rows["kaushitaki-upanishad"]["state"], "unavailable")
            self.assertEqual(rows["kaushitaki-upanishad"]["links"], [])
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

    def test_exact_committed_individual_verse_recording_metadata(self):
        self.assertEqual(set(RECORDINGS), set(GITA_VERSE_ASSET_METADATA))
        relative = lambda path: "/devotional/" + path + "/"
        for passage_id, (incipit, number, revision, git_blob, size) in GITA_VERSE_ASSET_METADATA.items():
            with self.subTest(passage_id=passage_id):
                self.assertEqual(RECORDINGS[passage_id], (incipit, number, revision))
                path = f"docs/assets/reader-audio/gita-verse/ch2-{number}.mp3"
                # Query the local committed Git tree, never the media object.
                result = subprocess.run(
                    ["git", "-C", str(ROOT), "ls-tree", "-l", "HEAD", "--", path],
                    check=True, capture_output=True, text=True,
                ).stdout.splitlines()
                self.assertEqual(len(result), 1, "Exactly one committed recording entry")
                identity, listed_path = result[0].split("\t", 1)
                mode, kind, object_id, object_size = identity.split()
                self.assertEqual((mode, kind, object_id, int(object_size), listed_path),
                                 ("100644", "blob", git_blob, size, path))
                local = ROOT / path
                self.assertFalse(local.is_symlink())
                self.assertTrue(local.is_file())
                self.assertEqual(local.stat().st_size, size, "Local file length metadata only")
                passage = {"id": passage_id, "text": incipit}
                control = recording_control({"id": "bhagavad-gita"}, passage, relative)
                self.assertIn(f'src="{relative("assets/reader-audio/gita-verse")}ch2-{number}.mp3"', control)
                self.assertIn(f'https://commons.wikimedia.org/wiki/Special:PermanentLink/{revision}', control)
                self.assertIn("Original recording by NehalDaveND", control)
                self.assertIn('https://creativecommons.org/licenses/by-sa/4.0/" rel="license">CC BY-SA 4.0', control)
                self.assertIn("Separate Sanskrit recording identified by the opening words", control)
                self.assertIn("individual words are not timed", control)
                self.assertIn("Re-encoded as mono MP3, with no excerpts or narration added", control)
                self.assertIn('controls preload="none"', control)
                self.assertNotIn("autoplay", control)
                self.assertEqual(recording_control({"id": "hanuman-chalisa"}, passage, relative), "")
                with self.assertRaises(ValueError):
                    recording_control({"id": "bhagavad-gita"},
                                      {"id": passage_id, "text": "synthetic wrong incipit"}, relative)
        self.assertEqual(recording_control({"id": "bhagavad-gita"},
                                           {"id": "gita-2-47", "text": "synthetic held example"}, relative), "")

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
