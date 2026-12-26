# HDC original-language book translations — review-only authoring

## What can be translated

Four locally hosted public-domain ancient compositions are currently available
as original-language Reader data, with **separate electronic-witness/database
licences**: Bhagavad Gita (18 chapters, 701 source entries), Ramcharitmanas
(seven kandas, 1,087 reading units), Mahabharata (18 parvas, 1,995 chapters)
and Valmiki Ramayana (seven kandas, 645 sargas). Their individual source
editions are documented in `data/reader-books/README.md`. Source passage
counts, not chapter counts, determine book translation completeness.

The original Sanskrit/Awadhi remains permanently visible, unchanged,
searchable and linkable. Transliteration is not translation. A new original
revision invalidates an old translation pack. Translations are separate,
licensed derivatives as applicable, not replacements for the ancient verse.

External book-reader websites and linked PDFs cannot be silently copied,
proxied or machine-translated by this site's local language selector. Obtain
independent reuse rights and an authorized source corpus before importing an
additional text.

## Reviewed pack format

Bhagavad Gita 2.47 retains its original separate reviewed pack. The gated Chapter 2 historical cohort adds 66 owner-reviewed English passages with source and edition notes; the five unresolved passages remain original-only. The builder validates the pinned cohort and rejects overlap. No private review correspondence is published.

Place a JSON file at `data/reader-translations/<book-id>/<language>.json`
only after human review and source/rights clearance. The builder accepts
the ten codes `en,hi,mr,gu,bn,pa,te,kn,ml,ta`. English is a translation of
the Sanskrit/Awadhi originals too; the English interface is not a book
translation. Example below is **illustrative
syntax only** (hashes and text must be replaced with exact reviewed content):

```json
{
  "schema": 1,
  "book": "bhagavad-gita",
  "language": "hi",
  "sourceSha256": "<sha256 of original book file in the original manifest>",
  "status": "reviewed",
  "review": {
    "reviewer": "<real independent reviewer>",
    "reviewedOn": "YYYY-MM-DD",
    "evidence": "https://<actual auditable review decision URL>",
    "rightsNote": "<actual source permissions, attribution and derivative rights>"
  },
  "translations": {
    "gita-1-1": {
      "sourceSha256": "<sha256 of exact original passage text, UTF-8>",
      "text": "<faithful reviewer-approved translation>"
    }
  }
}
```

A pack can contain selected passages. An absent passage is **not**
represented as translated. The page displays a reviewed translation only if
book ID, language, full-source hash, individual passage hash, status and
review metadata match. An invalid pack blocks the build. This check **does
not** verify that the person named actually reviewed it; require independently
verifiable human approvals before public release.

If a book has no approved pack, the Reader says so and always offers the
original. Only the language/book pack requested is downloaded. Drafts must
stay in a separate review directory and must not be silently published.
Do not infer sacred-meaning correctness from dictionary counts or machine
translation, and do not copy copyrighted contemporary commentaries.

## Whole-site completion is a separate release gate

`python scripts/audit_reader_translations.py --require-complete` reports
**zero unresolved passages only when all ten languages for each book have every
source passage represented**. This is still not a linguistic certificate.
Record native-language reviews, Sanskrit/Awadhi subject-matter review,
legal/licence approval and owner approval for each entire edition.

The established site-text audit separately covers all hosted editorial and
catalogue text; book translations are in addition to it. The publication
default-OFF gate for unfinished Reader features remains unchanged.

## Owner-authorized provisional study reading

The separately linked Chapter 1 study edition is an explicitly authorized
publication of 94 provisional AI-assisted English and Hindi readings, with
the original Sanskrit witness and interpretive notes. It is not an approved
translation pack, is excluded from indexing, and never increases reviewed
translation coverage or changes the original Reader language selector.

## Śvetāśvatara Chapter 1 historical partial pack

Twelve numbered passages, four held, in the 1917 Sanskrit edition. Max Müller 1884 text and source locators are exact-pinned; standalone editions preserved, owner editorial approval only.

## Bhagavad Gita Chapters 5–8 historical partial packs

110 explicitly owner-approved historical English passages, 24 held; source-pinned 1922 Annie Besant edition with chapter-specific page/leaf locators and notes. Prior cohorts and Sanskrit sources unchanged. Historical English coverage 255/701, not whole-book completeness or independent scholarly certification.

### Chapter 9 historical English cohort

26 explicitly owner-approved passages; eight remain held. Source-pinned 1922 Annie Besant edition with passage-specific source locators and notes. Cumulative Gita English coverage 281/701; prior reviewed cohorts and canonical Sanskrit unchanged. Not independent scholarly certification.

## Śvetāśvatara Chapters 2–3 historical cohort

21 numbered passages (8 + 13), 17 held, 4 ancillary units unmapped. The separate source-pinned cohort preserves Chapter 1 exact original pack bytes, all 21 edition notes and exact print references. Owner editorial approval only; no independent scholarly certification.

### Chapter 10 historical English cohort

37 explicitly owner-approved passages; five remain held. Source-pinned 1922 Annie Besant edition with passage-specific source locators and notes. Cumulative Gita English coverage 318/701; prior reviewed cohorts and canonical Sanskrit unchanged. Not independent scholarly certification.

## Śvetāśvatara Chapter 4 historical cohort

13 numbered passages, 9 held, 2 ancillary units unmapped. The separate source-pinned cohort preserves Chapter 1 and Chapters 2–3 pack bytes, 13 edition notes and exact print references. Owner editorial approval only; no independent scholarly certification.

## Bhagavad Gita Chapters 11–13 historical partial packs

92 explicitly owner-approved historical English passages (45 + 14 + 33); 18 held. Exact source-pinned Annie Besant 1922 edition, including 35-verse Chapter 13 numbering, with passage-specific page/leaf locators and explicit edition notes. Cumulative Gita English coverage 410/701; prior reviewed cohorts and canonical Sanskrit unchanged. Not independent scholarly certification.

## Śvetāśvatara Chapter 5 historical cohort

6 numbered passages, 8 held, 2 ancillary units unmapped. All earlier cohorts and original source bytes retained, with exact source-pinned historical English and edition notes. Owner editorial approval only; no independent scholarly certification.

### Chapters 14 and 16 historical English cohorts

36 explicitly owner-approved passages (20 + 16); 15 remain held. Chapter 15 is not included. Source-pinned 1922 Annie Besant edition with passage-specific source locators and notes. Cumulative Gita English coverage 446/701; prior reviewed cohorts and canonical Sanskrit unchanged. Not independent scholarly certification.

## Śvetāśvatara Chapter 6 historical cohort

16 numbered passages, 7 held, 4 ancillary units unmapped. All earlier cohorts and original source bytes retained, with exact source-pinned historical English and edition notes. Owner editorial approval only; no independent scholarly certification. This completes review of six chapters, not full translation coverage.

### Chapter 17 historical English cohort

21 explicitly owner-approved passages; seven remain held. Two material differences in the present canonical Sanskrit (17.23, 17.25) are documented without silent correction; source and passage IDs unchanged. Cumulative Gita English coverage 467/701, not independent scholarly certification.

### Chapter 15 historical English cohort

16 explicitly owner-approved passages; four remain held. Two line-end Sanskrit discrepancies (15.4, 15.5) and two print-legibility holds are documented without silent correction. Existing Sanskrit, colophon boundary, passage IDs and previous cohorts unchanged. Cumulative Gita English coverage 483/701, not independent scholarly certification.

### Chapter 18 historical English cohort and bibliographic correction

63 explicitly owner-approved numbered passages; 15 remain held, and unnumbered chapter closing matter is excluded. Cumulative Gita English coverage 546/701. Exact 1922 scan final imprint on printed p. 264 / PDF leaf 274 reads “Fourth Edition. 5000 Copies. November 1922.” The earlier month label was corrected in the current edition metadata and source pages only, including the separately reviewed 2.47 passage. All earlier translation strings, identifiers, approval dates, rights notes except the month, original Sanskrit, and draft-evidence hashes are preserved. No independent scholarly certification.

### Chapter 1 historical English cohort

36 explicitly owner-approved numbered passages; 11 remain held. Cumulative Gita English coverage 582/701 across all 18 chapters with actual holds, not full translation coverage. Unnumbered opening matter remains outside passage mapping. Existing Chapter 1 authentic recording and its unsynchronized status are unchanged. November 1922 imprint, prior cohort bytes and canonical Sanskrit retained. No independent scholarly certification.
