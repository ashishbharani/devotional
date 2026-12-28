# Panchang maintenance

The Panchang is a client-side enhancement. Calculations never send a reader's
city or browser geolocation to a calculation service. Explicit online place
search sends the typed query to the configured geocoder; presets work offline. The
default location is Delhi, India, and preferences are stored in
`localStorage` under `abp-panchang-settings-v1`.

## Shared location workflow

Offline suggestions now use a compact shared local index (original Indian cities
plus three documented worldwide presets), token/whitespace normalization and
explicit well-established aliases. See LOCATION_DATA.md for provenance, limits
and attribution. `loadSavedSettings()` distinguishes the permanent city from the
effective GPS/manual session setting so Ephemeris Reset restores the saved city
and broadcasts it to Panchang. Device mode uses the browser IANA timezone with a
visible verification notice; coordinate-to-timezone inference is not attempted.

`location-controls.mjs` provides explicit Indian place search, device location
and manual-coordinate application for every Panchang view and Ephemeris.
Presets and explicitly selected search results persist through the existing
settings key and synchronize via custom/storage events. Device and explicitly
applied manual locations share the same state **in memory only**, across active
components and Material instant navigation. Reload/full navigation restores
the saved city; precise coordinates are not stored or propagated to other tabs.
Legacy persisted `device` locations are replaced with Delhi on load. Editing
Ephemeris fields alone and share URLs remain local overrides; the explicit
Apply button shares manual coordinates for this document session.

Unknown elevation is identified by `altitudeKnown: false`; engines receive a
documented neutral 0 m fallback, not a claimed measured elevation. Coordinates
cannot determine timezone: device/manual users must verify the visibly retained
IANA zone. Indian search results use Asia/Kolkata (+330 minutes); historical
calculation offsets still come from the original date-sensitive engines.
GPS is requested only on button press, with high accuracy, a 15-second timeout
and maximum age 60 seconds. Errors preserve the previous location; stale
callbacks/searches are discarded, removed views unsubscribe and abort searches.
Read coordinate properties explicitly: browser `GeolocationCoordinates` uses
WebIDL getters, so object spread does not reliably copy latitude/longitude.
Regression tests include non-enumerable getters and Playwright's real browser
geolocation API with synthetic coordinates; no real device location is tested.
Enter in the place field applies a known offline preset or submits an explicit
online search. Other searches still require choosing a result explicitly.

The default low-volume provider is public Nominatim. Its policy forbids network
autocomplete, so the selector requires an explicit Search click (minimum three
characters), limits to six Indian results, never automatically resolves
ambiguity, and caches up to 50 successful searches per document. Requests are
delayed/throttled within the document and abortable, with a rate-limit cooldown.
No bulk or background geocoding or reverse lookup occurs. Attribution and query
privacy disclosure are visible. The public service's **application-wide** limit
is one request/second; a static client cannot enforce that across all visitors.
For higher traffic switch `location-search.json` to a compatible hosted/proxied
service before enabling broader use. Endpoint and attribution can be changed
without changing JavaScript. Policy: https://operations.osmfoundation.org/policies/nominatim/.

Regression coverage is in `test_location_controls.mjs`, settings tests and
`test_location_workflow_browser.mjs` (called by the existing browser suite);
provider requests are mocked, never used for bulk automated tests.

## Architecture

- `hooks/generate.py` emits the homepage card and the three generated tool pages.
- `docs/javascripts/abp-panchang.js` is the small Material instant-navigation loader.
- `docs/assets/panchang/settings.mjs` owns the canonical site location and saved preferences under `abp-panchang-settings-v1`. City presets synchronize the complete coordinates, elevation and timezone across homepage/daily/monthly Panchang, the converter and Ephemeris. `subscribeSettings()` listens to same-document custom events and cross-tab storage events; removed views unsubscribe. Malformed storage falls back to Delhi. Location changes clear Panchang caches and invalidate older asynchronous runs.
- `docs/assets/panchang/date-time.mjs` is the canonical civil-date, IANA-timezone and Hindu-day utility layer.
- `docs/assets/panchang/panchang-adapter.mjs` validates and normalizes the bundled engine into daily/monthly models.
- `docs/assets/panchang/festival-rules.mjs` separates festival policy from astronomical calculations.
- `docs/assets/panchang/festival-links.mjs` is the curated mapping into the existing collection.
- `docs/assets/panchang/panchang-app.mjs` owns presentation, calendar and converter workflows.
- `docs/assets/panchang/panchang-engine.mjs` is the pinned, minified calculation bundle.

The engine bundle contains `@ishubhamx/panchangam-js` 3.0.0,
`astronomy-engine` 2.1.19 and `luxon` 3.6.1. All are MIT licensed; notices are
in `docs/assets/panchang/THIRD_PARTY_NOTICES.txt`. It is loaded only when a
Panchang element exists on the current page.

Do not hand-edit `panchang-engine.mjs`. It is third-party generated code. Keep
project-specific corrections in the adapter and rebuild the vendor bundle only
when intentionally upgrading pinned dependencies.

## Calculation conventions

- **Astronomy:** Astronomy Engine 2.1.19 supplies apparent solar/lunar
  positions and rise/set searches. Its rise/set definition uses the first/last
  visible upper limb with standard atmospheric refraction.
- **Ayanamsha:** the bundled package's default `getAyanamsa()` implementation is
  Lahiri/Chitra Paksha. The UI does not currently expose another ayanamsha.
- **Hindu day:** the adapter models a day from location-local sunrise through
  the following location-local sunrise. Tithi, Nakshatra, Yoga and Karana shown
  as the day's primary state are the states prevailing at sunrise. Every
  transition returned inside that Hindu day is retained.
- **Civil date and timezone:** the selected Gregorian date is resolved with its
  location's IANA timezone. The numeric engine offset is calculated for that
  date; no calculation depends on the computer or build server timezone.
  The timezone is visible and editable. Geolocation retains that selected zone
  because coordinates alone do not resolve a timezone; verify it when travelling.
- **Moonrise/Moonset:** package 3.0.0 searches from location-local midnight and
  accepts only an event within that local civil date. The adapter verifies the
  date again without repeating the entire Panchang calculation. It never
  borrows an adjacent day's event. A null value is retained when the roughly
  24h50m lunar cycle produces no rise or set during that civil date.
- **Lunar month:** the package derives the Amanta month from the sidereal solar
  sign at the relevant new moon, detects Adhika Masa when consecutive new moons
  fall in the same sign, and applies its Purnimanta month adjustment. Switching
  convention must not change astronomical events.
- **Caching:** deterministic raw and normalized results are keyed by civil date,
  latitude, longitude, altitude, IANA timezone and calendar convention. Cache
  state is cleared when a user changes location or convention.

## Festival scope

Astronomical fields and festival rules are distinct. The UI shows only
point festivals emitted by the pinned rules engine, plus explicit Tithi markers
for Ekadashi, Purnima and Amavasya. Multi-day span labels are excluded because
independent checking found regional/day-number differences. The UI always warns that observance can vary by
region and tradition. Devotional links are curated separately and never alter
the canonical collection data.

Package festival output is labelled as rule-based and requiring regional review;
it is not presented as a universally authoritative festival ruling. The Tithi
markers describe astronomical sunrise state, not a complete vrata decision.

## Validation

The maintained golden fixture in `scripts/fixtures/panchang-golden.mjs` checks
2 October 2026 against small, manually transcribed Drik Panchang reference rows
for Delhi, Mumbai, Chennai and Guwahati. It compares sunrise, sunset,
Moonrise, Moonset, Tithi, Tithi end, Nakshatra, Nakshatra end, Paksha and Masa.
Sunrise/sunset and transition tolerances are two minutes; lunar rise/set uses a
seven-minute tolerance because observer coordinates and refraction models differ.
The fixture records each source URL and must not be changed merely to make a
failing implementation pass.

Regression coverage also includes genuine Delhi no-Moonrise/no-Moonset civil
dates, DST-sensitive IANA offset conversion, Adhika Masa, confirmed skipped and
repeated sunrise Tithis, twelve city presets, leap/year boundaries and complete
October 2026 monthly generation for seven geographically separated cities.
The new `moonrise-native.json` fixture independently checks 42 date/city cases
against official native Swiss Ephemeris 2.10.03 `swe_rise_trans`, not the browser
Panchang engine. Six cities and seven phase/season dates agree on absent events;
the maximum observed lunar-event difference was 6.658 seconds. A two-minute
cross-engine tolerance allows different standard refraction implementations;
no fitted offsets are applied. Regenerate with
`python scripts/generate_moon_reference.py --dll path/to/swedll64.dll`.

Run:

```powershell
node scripts/test_panchang.mjs
node scripts/validate_moonrise.mjs 2026-10-03
uv run mkdocs build --strict
uv run python scripts/check_site.py
```

When upgrading the vendored engine, review its API, browser behavior and
licence again; update this document, the third-party notice and the pinned
versions together. Do not replace the bundle from an unpinned CDN.

## Reversibility

The exact site before this feature is tagged `PRE-PANCHANG-STABLE`. The tag
must not be moved or deleted. See the pull request report for safe preview,
merge and restore commands.

## Moonrise observance and historical timezone correction (26 December 2026)

Sankashti Chaturthi is evaluated separately from the sunrise Tithi markers.
Sri Kanchi Kamakoti Peetham publishes V.D.N. Rao's condensed Dharma Sindhu,
[Chapter 5](https://www.kamakoti.org/kamakoti/dharmasindhu/bookview.php?chapnum=5),
which uses Chandrodaya (moonrise) vyapti for Sankata Chaturthi. The current
rule implements the **ordinary unique eligible local moonrise** only, not a
universal interpretation of competing tradition-specific exceptions. The
exact Krishna Chaturthi interval is compared with every local civil date it
touches, using the existing pinned rise/set and unrounded Tithi calculations.
The sole moonrise must occur on or after the selected local sunrise. Generic
bundled Sankashti sunrise labels are replaced, not combined or duplicated.
Other bundled observances (including Sakat Chauth and Karwa Chauth) retain
their previous status and require their own separate regional-rule review.

If two moonrises, no eligible moonrise, an eligible pre-sunrise moonrise, or an
unavailable complete comparison prevents selection, display an explicit
review marker distinct from astronomy and confirmed observances. Such a marker
has no follow/calendar export/reminder control. Published 2027 Delhi calendar
selects May 23 while a condensed Dharma Sindhu tie description may support
Chaturthi proper; no single date is asserted on either May 23/24. February
23/24 has no eligible moonrise; no exception is inferred automatically.
See [Delhi published references](https://www.drikpanchang.com/vrats/sankashti-chaturthi-dates.html?year=2027),
recorded only in development fixtures. Tests compare 14 ordinary published
date rows across Delhi, Mumbai, Chennai, Pune plus adjacent/civil/month
boundaries, both month conventions and explicit exception disclosures.
No external date list is imported by runtime, no changed astronomical engine
or acceptance tolerance.

Historical IANA offsets now retain their original whole-second precision,
represented as fractional minutes at the existing vendor interface, instead
of rounding to whole minutes. Historic 1850 Kolkata, New York, London and
Kathmandu exact offsets were independently cross-checked using Python
zoneinfo. Browser historical timezone data can vary; older regional time
records may still require professional review, geographic/timezone data
correction or explicit historical offsets. Date-line skipped dates and DST
gaps remain rejected without fabricating a civil date; 23/25-hour DST civil
day lengths remain supported. No full ancient-date or high-latitude
certification is asserted.

## Historical civil-day boundary qualification (28 December 2026)

A location-local day is its actual continuous physical interval, not a forced
midnight-to-midnight pair. The civil-bound adapter retains the ordinary midnight
path and resolves unusual boundary dates by bounded IANA date membership searches.
Explicit wall-time gap inputs remain rejected. A nonexistent civil date is
withheld rather than borrowing a neighbor's results. The previous and next
sunrise dates use actual civil-day boundaries. The Sankashti astronomical date
enumeration follows physical neighboring dates without altering its religious
selection rule. A skipped date appears separately in calendar/converter output
and deterministic rejection does not offer a retry.

Independent `zoneinfo` interval checks cover São Paulo's 2018 midnight DST
transition, Apia's 2011 skipped date and Lord Howe's 2026 half-hour transitions.
The new fixture `scripts/fixtures/usno-civil-boundary-reference.json` records
eight USNO API 4.0.1 source URLs and response SHA-256 hashes, with published
minute-resolution values normalized to IANA civil dates. The exact engine and
private civil-bound candidate agreed on the 22 comparable fields; maximum
difference from the rounded reference was 29.391 seconds. A single Apia
moonset remains a reference-membership HOLD: the engine places the event at
2011-12-30 09:59:51.381 UTC, the published reference rounds to 10:00 UTC,
exactly the skipped-date boundary. This precision cannot establish its
independent date membership. No reference tolerance, engine, religious
convention or assigned observance rule was changed. New tests retain the
original independent USNO and polar fixtures and exercise both calendar
conventions plus real calendar/converter browser paths. Historical very short
or discontinuous local dates remain outside certification; review unusual
geographic/date-line cases before relying on results.

## Chaitradi lunar era

The adapter derives the Chaitradi lunar Vikram and Shaka era numbers independently
of the selected Amanta/Purnimanta *month* convention. It locates the Pisces
sidereal new moon and exact Shukla Pratipada interval with the existing pinned
astronomy and selects the local sunrise date. The ordinary skipped-Pratipada
case selects the civil/Hindu day containing the whole interval between consecutive
sunrises. Reference: [Hindu Calendar, p.31](https://ignca.gov.in/Asi_data/34958.pdf#page=48)
and [Dharma Sindhu guidance](https://www.hindupriestcouncilofaustralia.com/panchang-calendar/hindu-new-year-determination).
The independently published New Delhi 2017 and 2026 skipped cases and 2027/2028
ordinary boundaries are recorded in the maintained regression tests. 
The exact vendor's Shaka-cycle name list remains unchanged. Raw year metadata
is retained for diagnostics; the new model does not assert the Indian National
Civil Shaka, Gujarati Kartikadi, or Brihaspati convention.

Ambiguous or intercalated Chaitra (including 2029), missing local sunrises,
repeated Pratipada, or unavailable boundary comparisons are explicitly held
for review, not computed by Gregorian heuristics. The converter reports an
incomplete search when a Chaitradi era is unavailable. No changed tithi,
masa, festival, or astronomical calculation is implied. Additional regional
and ancient-date validation remains necessary.
