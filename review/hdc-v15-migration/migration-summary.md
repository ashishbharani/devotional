# HDC v15 migration review

**Status: source extraction and comparison only. Hold catalogue import and publication.**

The baseline is production commit `610b21989de7a4ea0a6bf6c7d38829f871b89af9` ([successful Pages deployment](https://github.com/ashishbharani/devotional/actions/runs/46551349418)). The PDF is the owner's local HDC v15 nine-column master, 94,384,490 bytes and 10,242 pages. SHA-256: `f4f150a168d6062383f3ff23ede1cf9457f525f2295a96670ae00c1bcdbf5713`. The importer reads catalogue pages 180–10,242 and stages the library from pages 19–28 separately. It reads the original PDF locally and does not write any site files.

## Reproducing the extraction

Use the existing Python 3.12 environment and the repository's optional `extract` dependency group. These examples assume the working directory is the isolated migration checkout and the staging folder is a sibling.

```powershell
uv sync --locked --group extract
uv run --group extract python scripts/extract_hdc_v15.py --input "path/to/HDC v15.pdf" --output ../hdc-v15-work/staged --dry-run
uv run --group extract python scripts/extract_hdc_v15.py --input "path/to/HDC v15.pdf" --output ../hdc-v15-work/staged
uv run --group extract python scripts/audit_hdc_v15_annotations.py --input "path/to/HDC v15.pdf" --staging ../hdc-v15-work/staged --output ../hdc-v15-work/annotations.json
uv run python scripts/reconcile_hdc_v15.py --staging ../hdc-v15-work/staged --baseline-commit 610b21989de7a4ea0a6bf6c7d38829f871b89af9 --output ../hdc-v15-work/audit
uv run --group extract python scripts/test_hdc_v15_migration.py -v
```

Use `--resume` with the same input, output and batch size to reuse matching checkpoints. Use `--resume --retry-rejected` for layout corrections confined to rejected pages. For changes that could affect accepted pages, extract into a new staging directory. Staged rows retain page, row label, annotation rectangle, section, verbatim cell text with whitespace folded, and the original URI. The original document, generated site, extracted data, and detailed work-level reports stay outside Git. No OCR was required.

## Source evidence and release gates

The visually checked master index includes the newer **19,542** and **8,862** figures for Categories 1 and 6 on page 29. Older painted-over text reports **19,511** and **8,161 / 8,282**. The parser preserves the competing source text in its summary. It identifies the two main table layouts by work-cell annotation geometry and uses the Form overlay in the footprint of the former Form and Tier columns. There is no visible v15 Tier field. A future candidate should retain historical Tiers on matched works and leave new works' Tier unspecified.

Counting distinct work-cell links independently of the extraction produces **100,325** rectangles across 43 categories. Extraction populated **100,325** staged rows with zero parser rejections, and all 43 per-category counts match the annotation audit. The master index states **99,293** works across the categories, a net difference of **1,032** affecting 12 categories. For Category 14, page 30 visibly states **9,073**, compared with **9,762** distinct work-cell rectangles on pages 7432–8120. For Category 1, the corresponding counts are **19,542** and **19,855**. For Category 43, *Astra, Shastra & Divyastra*, the count is **226** in both sources. A link rectangle can establish that a row exists on a table page. It cannot determine whether the owner intended every such occurrence to be published. The verifier does not reconcile the difference by deleting rows or generating records.

The reconciliation uses the site's actual build hook for historical CWIDs, corrections and additions. The checked baseline has zero active CSV overrides or insertions. Matches require unique scoped title and language, a uniquely matching subsection for repeated scoped titles, or a unique actual YouTube recording within the same category, group and language. A second v15 claim to the same historical CWID is quarantined. Generated search links and similar titles are insufficient identity evidence. The mapping is investigative and requires the publisher's row decisions before use.

| Row disposition | Count |
| --- | ---: |
| V15 rows matched to unique historical CWIDs | 17,210 |
| V15 rows with possible historical or same-edition overlap | 46,833 |
| Potential additions requiring verification | 36,282 |
| Historical IDs without a confirmed v15 match | 25,875 |
| Historical IDs deleted or altered in the website | 0 |

The first three rows total 100,325. The matched and unmatched historical counts total 43,085. All 17,210 matches have changed source page numbers and metadata. Of these, 2,336 also have different raw title text that normalizes to the same match key. The remaining historical IDs are still in the original catalogue. None of the proposed source changes or additions has been applied.

To unblock import, obtain an authoritative category-level and row-level export, or owner-reviewed dispositions for the mismatched rows and uncertain identities. The approved candidate must then pin old CWIDs before metadata changes, preserve historical work and section URLs including split parts, keep unresolved deletions out, validate new IDs, and run the actual candidate build and regression suite before opening a catalogue PR. No production-writing operation is implemented in these staging tools.

## Verified website baseline

| Metric | Production baseline |
| --- | ---: |
| Catalogue works and unique searchable IDs | 43,085 |
| Master categories | 42 |
| Groups | 2,112 |
| Group/form combinations | 7,812 |
| Navigable section anchors | 7,883 |
| Generated category and group routes | 2,244 |
| Base collection JSON | 15,547,546 bytes |
| Compact works index | 5,184,331 bytes |
| Universal search index | 7,810,272 bytes |
| Existing library entries | 24 |

The PDF staging dataset contains 2,570 category/group pairs, 11,513 category/group/subsection combinations and 12,584 category/group/visible-Form combinations. These are source labels. They are not candidate website routes or pagination counts. The separate library extraction contains 80 titled cards with link labels. All 24 baseline book titles have an exact normalized match in those cards.

The local production-mode strict MkDocs build passed in **656.22 seconds**. The site's smoke, canonical section navigation, SEO, stylesheet, translation, Reader, artwork, Panchang, ephemeris and universal search checks passed. Reader epics initially needed explicit UTF-8 mode in the Windows shell and passed on rerun. Search browser tests passed at 320, 768 and 1440 pixels across both themes. Baseline search p50/p95 were 14.4/41.3 ms over 30 measured queries. There is no candidate build or post-import performance comparison. No change is made to published data, Reader texts, styles, assets, authentication, astronomy, legal policies, translations, the PWA or deploy workflows.

Local audit files include `reconciliation-summary.json`, `cwid-mapping.json`, `modified-works.json`, `missing-works.json`, `potential-new-works.json`, `conflict-register.json`, `route-baseline.json`, `library-comparison.json`, `baseline-hashes.json`, and a separate annotation audit. Browser captures are retained under `baseline-search/` in the same local audit workspace. These reports contain source evidence and stay off the public branch.
