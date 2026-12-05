"""Focused regressions for the staging-only v15 migration tools."""
from __future__ import annotations

import unittest
from types import SimpleNamespace

from extract_hdc_v15 import GRIDS, HEADERS, Line, cell_text, extract_catalogue
from reconcile_hdc_v15 import generate, reconcile
from replacement_hdc_v15 import match_editions


def line(text, x, y, bold=False, color=0x2D2925):
    return Line(text, x - 1, y - 1, x + 1, y + 1, bold, color)


def sample_page(grid):
    cells = [(left + right) / 2 for left, right in zip(grid, grid[1:])]
    lines = [
        line("CATEGORY 43 - ASTRA, SHASTRA & DIVYASTRA", 421, 40, True),
        line("SECTION - SECTION NAME", 421, 82, True),
        line("STOTRAM - CONTINUED", 421, 110, True),
    ]
    lines.extend(line(header, x, 130, True) for header, x in zip(HEADERS, cells))
    lines.extend([
        line("4b", cells[0], 156),
        line("Śrī", cells[1], 151),
        line("Śrī", cells[1], 153),
        line("स्तोत्रम्", cells[1], 160),
        line("Sanskrit", cells[2], 156),
        line("T2", cells[3] + 22, 156, color=0x851010),
        line("Stotram", cells[3], 156),
        line("—", cells[-1], 156),
    ])
    uri = "https://www.youtube.com/results?search_query=stotram"
    link = {"uri": uri, "from": (grid[1], 144, grid[2], 170)}
    page = SimpleNamespace(number=200, rect=SimpleNamespace(width=841.89), get_links=lambda: [link, link])
    return page, lines, uri


class ExtractionTests(unittest.TestCase):
    def test_both_layouts_preserve_source_text_and_drop_hidden_tier(self):
        for grid in GRIDS.values():
            with self.subTest(grid=grid):
                page, lines, uri = sample_page(grid)
                parsed = extract_catalogue(page, lines, {43: {"title": "ASTRA, SHASTRA & DIVYASTRA"}}, {})
                self.assertEqual(parsed["rejected"], [])
                self.assertEqual(len(parsed["rows"]), 1)
                row = parsed["rows"][0]
                self.assertEqual((row["number"], row["title"], row["section"]), ("4b", "Śrī स्तोत्रम्", "STOTRAM"))
                self.assertEqual(row["form"], "Stotram")
                self.assertNotIn("tier", row)
                self.assertEqual((row["url"], row["affliction"], row["best_time"]), (uri, "—", ""))

    def test_multiple_row_targets_are_rejected(self):
        page, lines, _ = sample_page(next(iter(GRIDS.values())))
        links = page.get_links()
        links[1] = {**links[1], "uri": "https://example.org/a-different-work"}
        page.get_links = lambda: links
        result = extract_catalogue(page, lines, {43: {"title": "ASTRA, SHASTRA & DIVYASTRA"}}, {})
        self.assertFalse(result["rows"])
        self.assertEqual(result["rejected"][0]["reason"], "ambiguous or unsupported listening URI")

    def test_repeated_word_on_distinct_lines_is_preserved(self):
        self.assertEqual(cell_text([line("Nama", 30, 150), line("Nama", 30, 158)]), "Nama Nama")


class ReconciliationTests(unittest.TestCase):
    def test_historical_identifiers_stay_in_mapping_and_conflicts_do_not_merge(self):
        fields = dict(category=1, group="GROUP", section="PRAYER", title="Śrī Stotram", language="Sanskrit",
                      form="Prayer", singer="", purposes="", best_time="", jyotisha="", affliction="",
                      url="https://example.org/", page=100)
        old = {**fields, "cwid": "HDL2-CWID-OLD", "section_url": "categories/01/group/#prayer",
               "work_url": "categories/01/group/#work-HDL2-CWID-OLD"}
        new = {**fields, "page": 200, "number": "2", "box": (1, 2, 3, 4)}
        matched, added, missing, conflicts = reconcile([old], [new])
        self.assertFalse(added or missing or conflicts)
        self.assertEqual(matched[0]["old"]["cwid"], old["cwid"])
        self.assertEqual(matched[0]["changes"], {"page": [100, 200]})
        matched, added, missing, conflicts = reconcile([old], [new, {**new, "page": 201}])
        self.assertFalse(matched or added)
        self.assertEqual(missing[0]["cwid"], old["cwid"])
        self.assertEqual(len(conflicts), 2)
        self.assertTrue(all(row["exact_source_duplicate"] for row in conflicts))


class RouteTests(unittest.TestCase):
    def test_edition_additions_keep_historical_parts_and_form_routes(self):
        def make_form(name, count, extras=0):
            works = [{"cwid": f"{name}-{i}"} for i in range(count)]
            works.extend({"cwid": f"{name}-new-{i}", "v15_addition": True} for i in range(extras))
            return {"name": name, "anchor": name, "works": works}

        cat = {"dir": "categories/01-catalogue"}
        old = {"slug": "section", "forms": [make_form("aarti", 260), make_form("stotram", 70)]}
        updated = {"slug": "section", "forms": [
            make_form("aarti", 260, 17), make_form("stotram", 70), make_form("new-form", 0, 12),
        ]}
        generate.split_parts(cat, old)
        generate.split_parts(cat, updated)
        self.assertEqual(updated["parts"][:len(old["parts"])], old["parts"])
        self.assertEqual([form["url"] for form in old["forms"]], [form["url"] for form in updated["forms"][:2]])
        appended = updated["parts"][-1]
        self.assertEqual(appended["num"], 3)
        self.assertEqual(appended["count"], 29)
        self.assertTrue(appended["forms"][0]["continued"])
        self.assertEqual(updated["forms"][2]["url"], appended["url"])


class ReplacementTests(unittest.TestCase):
    def test_repeated_title_in_different_groups_does_not_remove_source_listings(self):
        row = {"category": 1, "group": "Ganesha", "section": "Aarti", "title": "Shared Title",
               "language": "Marathi", "form": "Aarti", "url": "https://example.org/recording"}
        old = [row]
        new = [row, {**row, "category": 2, "group": "Test community"}]
        pairs, unresolved = match_editions(old, new)
        self.assertEqual(set(pairs), {0})
        self.assertEqual(unresolved, set())

    def test_ambiguous_historical_id_is_left_for_review(self):
        row = {"category": 1, "group": "Ganesha", "section": "Aarti", "title": "Shared Title",
               "language": "Marathi", "form": "Aarti", "url": "https://example.org/recording"}
        pairs, unresolved = match_editions([row], [row, row.copy()])
        self.assertEqual(pairs, {})
        self.assertEqual(unresolved, {0})


if __name__ == "__main__":
    unittest.main()
