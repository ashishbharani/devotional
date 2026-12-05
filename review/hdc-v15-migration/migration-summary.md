# HDC v15 migration review

**Status: v15 supersedes the previous PDF. The release branch contains the complete replacement and historical bookmark compatibility.**

## Full replacement decision

The owner clarified that v15 is a new edition of the same collection. Use its independently counted **100,325 catalogue rows in 43 categories** as the edition. Do not add the old catalogue count on top. Repeated titles and listening links are retained as their actual PDF listings, including where the PDF lists a work under more than one group. This is a count of listings, not a claim that every row is a distinct composition.

`scripts/replacement_hdc_v15.py` writes a replacement `collection.json` outside the checkout and separate reports for historical ID matches and bookmarks. The full candidate has **zero PDF rows omitted and zero old rows appended**. A separate field-by-field comparison verified the candidate against all 100,325 extracted rows. The earlier 79,010-work additive candidate and its held-row dispositions are historical review artifacts. They do not define the scope of the replacement.

The full local preview passed a strict MkDocs build in 280.47 seconds. Search has 100,325 canonical entries and the same verified counts for every category. Desktop and 320px mobile checks passed, including the master index and all 226 Category 43 listings. The complete listing is also available as a CSV in the local replacement audit directory.

The release branch uses all 100,325 source listings and installs compatibility for the 43,085 historical work IDs and 7,883 historical section anchors. The 19,907 confirmed matches reuse their previous IDs. Old links to 6,114 moved matches still land at their previous anchors, with an explicit link to the new location. The 23,178 unmatched IDs preserve their historical titles and listening links in a separate archive, with on-demand lookup for saved routines. The archive does not enter the current catalogue count or work search. No old ID is assigned to an uncertain candidate.

The approved translation packs are retained. The v15 source introduces 206 distinct timing descriptors and 95 Jyotisha descriptors. The existing Hindi content pack contains one exact match among these descriptors. Other new descriptors use the site's existing source-text fallback. The translation audit continues to report unregistered content.

The native offline helpers now total about 5.49 MiB decoded and 622 KiB gzip-equivalent for the full edition. The release test checks both budgets (6 MiB decoded and 1 MiB compressed) and confirms the same offline helpers are cached.

```powershell
# --baseline points to a snapshot of the original data files at commit 610b219.
uv run python scripts/replacement_hdc_v15.py --staging ../hdc-v15-work/staged --annotation-audit ../hdc-v15-work/annotations.json --baseline ../hdc-v15-work/original-edition --output ../hdc-v15-work/full-replacement
uv run python scripts/install_hdc_v15_replacement.py --baseline ../hdc-v15-work/original-edition --replacement ../hdc-v15-work/full-replacement --apply
$env:HDC_PRACTICE_PREVIEW='1'
uv run mkdocs build --strict
uv run python scripts/test_legacy_catalogue.py
```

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

The owner confirmed that the PDF is the surviving source. Continue from the table rows, listening annotations, section labels and existing site evidence. Keep the printed index discrepancies in the record and separate ambiguous same-title or same-link occurrences for review. Do not treat unmatched historical rows as deletions. No production-writing operation is implemented in these staging tools.

## Earlier additive branch catalogue

The migration branch now contains a generated `data/collection.json` with **79,010 works in all 43 categories**. The candidate adds 35,925 source rows after checking titles, listening links and group identity, and updates metadata or provenance for 13,336 historical works with corroborating title, language, form, subsection and listening-link evidence. Published titles, listening URLs, language, form and Tier for existing entries carry forward. The separate library comparison stays staged, with the existing library and hosted Readers retained.

The branch preserves all 43,085 historical work IDs and their locations, 42 historical category routes, and 7,883 historical section targets. Appended edition entries use new page parts after the historical parts so changes to row counts do not renumber earlier work landings. New works have an unspecified Tier. The resulting catalogue has 2,765 groups, 10,344 section targets and 3,282 generated catalogue pages.

The expanded vocabulary introduced the complete token “Chal,” which previously caused autocomplete to stop before looking for “Chalisa.” Suggestions now expand the final token as a prefix even when an exact token exists. Exact search lookup retains its existing rule. A protected-files audit found 461 of 464 baseline files unchanged. The three reviewed differences were the catalogue, the page generator and autocomplete.

The generated-site audit checked 3,239 work pages and their anchors. The compact and universal search indexes are 9,877,929 and 12,903,899 bytes, compared with 5,184,331 and 7,810,272 at baseline. The rebuilt Node search tests verified all work titles, hierarchy postings and graph references. The local run measured 27.5 ms p50 and 53.6 ms p95 across 30 warmed queries. Cold engine setup was approximately 4.05 seconds on this machine during concurrent checks. Search indexes still load on demand.

The final clean, production-mode strict build passed in 593.34 seconds. The generated output preserved 43,085 historical index entries, 42 historical category routes and 7,883 historical section anchors. The audit checked all 35,925 additions. Search found a representative new work in each of the 43 categories, and the 320px and 1440px browser checks passed for Category 43 navigation, filtered search, work landings and a historical deep link. The previously missing Gaudiya Math preview page now serves its original anchors from the clean build.

Of the 100,325 staged source rows, **51,064 are held**: 46,833 for uncertain identity, 3,874 because their matching evidence was insufficient to update an existing entry, and 357 for an additional title, link or group overlap. These are source row occurrences, which may describe works already present. They have not been added as new works. Indexed master counts still disagree with the independently counted table rows in 12 categories, so the candidate is held for review rather than merged or deployed.

```powershell
# Run this from the verified pre-migration catalogue on data/hdc-v15-migration.
uv run python scripts/apply_hdc_v15.py --staging ../hdc-v15-work/staged --annotation-audit ../hdc-v15-work/annotations.json --output ../hdc-v15-work/branch-edition --apply
$env:HDC_PRACTICE_PREVIEW='1'
uv run mkdocs build --strict
uv run python scripts/check_site.py
uv run python scripts/check_hdc_v15_preview.py --edition ../hdc-v15-work/branch-edition --audit ../hdc-v15-work/audit --baseline-site ../hdc-v15-work/baseline-site
node scripts/test_universal_search.mjs
```

Omit `--apply` to write only the candidate and reports outside the checkout. The branch manifest `data/hdc-v15-edition.json` pins the edition hash, per-category counts and reconciliation totals. The candidate catalogue's SHA-256 is `a5f95a671a67ed5ea296709e0530fc4ac931448518e6217837b66591b94fdefc`.

## Limited preview from the PDF alone

The preview keeps all 43,085 existing works in the same catalogue locations. It fills previously unverified or empty Best Time and Jyotisha fields where the title, section, group, language, form and listening URL agree exactly. The source values fill 2,899 Best Time and 188 Jyotisha fields across 3,044 existing works. The generator stores their v15 provenance separately and pins a historical CWID before updating a work.

The only new category in the preview is Astra, Shastra & Divyastra. Of the 226 source rows, 165 passed the initial overlap checks. The other 61 stay in the local review file. Titles and listening links are compared across both editions, and the preview treats new works as Tier unspecified. These checks are a conservative inclusion screen, not an assertion that spelling variants or alternate compositions have been fully reconciled.

The preview contains **43,250** searchable works in **43** categories, with the other v15 categories' proposed additions still staged. Its data and rendered site live outside the checkout. The navigation and master-index count labels use the configured number of categories so the same site code works with the production baseline and local preview.

The strict preview build passed. Generated outputs retained all 43,085 baseline search entries, 42 category routes and 7,883 section anchors. The site audit visited 2,213 rendered work locations and verified every preview addition. Search returned all 165 additions under the Category 43 filter, and the T2 filter selected none of them. At 320px and 1440px, browser checks passed for the category index, filtered search, result destination, historical deep link and horizontal overflow. The compact and universal indexes grew by 21,865 and 37,222 bytes respectively. Repeating candidate generation reproduced identical catalogue bytes (SHA-256 `2870ab3b29afa024ff79ce73aaae8d033b1bfe40776e676e188aa639bbb1f25e4`).

```powershell
$env:HDC_PRACTICE_PREVIEW='1'
uv run python scripts/preview_hdc_v15.py --staging ../hdc-v15-work/staged --output ../hdc-v15-work/preview --build
uv run python scripts/check_hdc_v15_preview.py --preview ../hdc-v15-work/preview --audit ../hdc-v15-work/audit --baseline-site site
node scripts/check_hdc_v15_preview_browser.mjs ../hdc-v15-work/preview
```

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

The local production-mode strict MkDocs build passed in **656.22 seconds**. The site's smoke, canonical section navigation, SEO, stylesheet, translation, Reader, artwork, Panchang, ephemeris and universal search checks passed. Reader epics initially needed explicit UTF-8 mode in the Windows shell and passed on rerun. Search browser tests passed at 320, 768 and 1440 pixels across both themes. Baseline search p50/p95 were 14.4/41.3 ms over 30 measured queries. No change is made to published data, Reader texts, styles, assets, authentication, astronomy, legal policies, translations, the PWA or deploy workflows.

Local audit files include `reconciliation-summary.json`, `cwid-mapping.json`, `modified-works.json`, `missing-works.json`, `potential-new-works.json`, `conflict-register.json`, `route-baseline.json`, `library-comparison.json`, `baseline-hashes.json`, and a separate annotation audit. Browser captures are retained under `baseline-search/` in the same local audit workspace. These reports contain source evidence and stay off the public branch.
