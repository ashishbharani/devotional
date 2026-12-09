# Festival presentation: reviewed seasonal release

This is not a new Panchang engine. No astronomical algorithms, dates returned by
the existing Panchang, devotional identities or canonical data are modified.

## Seasonal experience and puja timing (V2 public configuration)

- The theme's anticipation starts **14 Indian calendar days** before the reviewed
  start. The last three days are the approach stage. Celebration takes priority
  over competing anticipation, and the regular appearance returns after the
  final reviewed civil date, unless another applicable season is already open.
  Regional schedules keep their own documented dates and names.
- Atmosphere is visual and silent; collection artwork and reading surfaces are
  unchanged. Original appearance remains available in Festival settings; reduced motion, high
  contrast, lower-powered devices and data saver retain a still experience.
- The separate **Puja muhurta** panel on Home and Panchang opens **7 local civil
  days before each puja date** and is hidden after the last verified festival
  day. It never uses atmosphere or the selected regional theme as evidence for a
  time. The visitor explicitly chooses an available source city; no city is
  inferred from their device or another city's timing. After-midnight windows
  show their actual civil date and local time zone.
- Sources give an exact local window and earliest admissible start. A single
  recommended minute is shown only if the tradition has an explicitly cited rule
  or published recommendation; there is no unsourced midpoint. Current review
  examples are Maha Shivaratri (New Delhi and Mumbai) and Lakshmi Puja (New
  Delhi). Time data is authored reference data, not a new astronomical engine.
- This work leaves the deployment flag and administrative switch off. Test dates
  or local policy overrides are isolated to preview QA; they are not release
  evidence. Do not enable unsupported city, year, or tradition combinations.

## Legacy V1 behavior when the V2 release flag is off

The 2026 presentation registry remains empty. The owner approved one bounded 2027 reference civil day on 3 November 2026: **Maha Shivaratri, 6 March 2027**, India reference eligibility, priority 10, existing Shiva artwork and a seven-day preparation window. The approval/evidence is retained in `review/festivals/2027-candidates.json`; the actual record is in `docs/assets/festivals/2027.json`.

Automatic presentation begins on 27 February 2027 in Asia/Kolkata, labels 6 March as the published reference civil day, and returns to original on 7 March. It does **not** assert ritual timings or the end of Isha's overnight event. Regional calendars may differ. Original mode always overrides it. Unreviewed records remain ineligible; no Gregorian annual recurrence is guessed. All practice presentation still follows the default-OFF staging gate; this content approval is not deployment approval.

Manual Ganesha/Shiva previews use existing approved portraits and collection
routes. They are visibly labelled design previews, NOT festival announcements.
Only the scoped panel changes; approved hero, navigation and reading layouts
remain intact. There is no festival audio. Effects are optional and respect both
reduced motion and the existing accessibility no-motion preference.

## Adding reviewed year data

1. Establish the precise observance identity, region and tradition. Find current
   authoritative local-calendar evidence. A government holiday alone does not
   establish a ritual observance window. Record disagreements, do not guess.
2. A human maintenance review must approve the source-backed civil start/end
   dates. The schema checks evidence fields; it cannot prove sources are accurate.
3. Put records in `docs/assets/festivals/YEAR.json`, listing that year in
   `index.json`. Required reviewed fields: unique `id`, `name`, `theme` (one of
   the approved presentation presets), `status: reviewed`, `start`, `end`,
   `regions`, `tradition`, integer `priority` 0–100, `reviewer`, `reviewedOn`,
   and nonempty `sources` with HTTPS `url` and descriptive `label`.
4. A start date belongs to its file's year. An inclusive end may cross the year
   boundary, at most 366 days later. Civil dates must be real Gregorian dates.
   IDs must also be unique across adjacent-year registries.
5. Unreviewed records never activate. Malformed reviewed metadata fails closed
   to the original theme. Never enter a test fixture or example URL as evidence.
6. Run the validator/tests and review rendered banners before approval. Update
   the initial empty-registry guard test only together with a real evidence review.

Eligibility starts seven **calendar days** before `start` and ends after `end`
in Asia/Kolkata. Bundled adjacent-year files cover December/January boundaries.
The active region is explicit; IN means All-India scope only, not every regional
tradition. No device location is requested and the canonical city is not changed.

Overlaps sort deterministically: exact selected-region relevance, descending
reviewed priority, ascending start date, ID. Other eligible observances remain
linked; no legitimate overlap is silently removed. No event is selected while
the reviewed schedule is empty, unavailable or invalid.

## Preferences and lifecycle

`hdc-festival-preferences-v1` stores only mode, selected presentation region and
effects. Existing location, favourites and Japa stores remain untouched. Original
theme always overrides automatic presentation. Corrupt/blocked storage fails
safely, with a session-only explanation on failed saves. Storage events sync tabs.
Refresh is scheduled at the next India midnight, not continuous polling; Material
navigation/pageshow reinitializes, aborts stale requests and clears old timers.
Only successful manifest/year reads are cached in memory; no external API is used.

## Release gate and verification

The shared practice build keeps the original behavior unless a V2 flag is set.
Development uses `HDC_LIVING_FESTIVAL_PREVIEW=1` with the committed default-off
policy. Production uses `HDC_LIVING_FESTIVAL_RELEASE=1` with the reviewed
`releaseEnabled` marker. Its generated policy enables real reviewed periods,
disables design previews, and versions the changed offline shell. Only one
festival engine loads in each build. To roll back to the former appearance,
remove the V2 production flag and run the legacy practice gate; do not disable
the Reader, Panchang, or other practice features.

Tests: `node scripts/test_festival_themes.mjs` and
`node scripts/test_festival_browser.mjs` (after a preview strict build).
Fixtures use deliberately fictional dates and `example.invalid`; none are in
production registries. Cover seven-day boundaries, India midnight, overlaps,
regional scope, leap/year transitions, bad evidence, preference persistence,
manual preview, fallback and expiry. Screenshots: `work/festival-preview`.

Worldwide and comprehensive festival coverage remains incomplete; this is a
scoped, source-attributed reference release, not a universal ritual calendar.
