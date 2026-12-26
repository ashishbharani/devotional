import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INDIAN_CITIES } from "../docs/assets/panchang/settings.mjs";
import { referenceMonth, localRegionalReferences, withRegionalAgendaRows, renderRegionalReferencePanel } from "../docs/assets/panchang/regional-festival-references.mjs";
import { calculatePanchangDay } from "../docs/assets/panchang/panchang-adapter.mjs";
import { monthlyObservanceGroups, monthlyObservanceRows } from "../docs/assets/panchang/panchang-display.mjs";
const city = (id) => INDIAN_CITIES.find((row) => row.id === id);
const day = (date, festivals = []) => ({date, festivals, observances: []});
const at = (date, place, marks = [], festivals = []) =>
  localRegionalReferences(date, place, day(date, festivals), marks).map((row) => row.id);

test("January references use verified named region/site dates, not universal or Delhi claims", () => {
  const rows = referenceMonth(2027, 1);
  assert.equal(rows.length, 10);
  assert.deepEqual(at("2027-01-13", city("jammu")), []); // Conflicting source date remains source-list only.
  assert.deepEqual(at("2027-01-13", city("srinagar")), []);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  assert.deepEqual(at("2027-01-14", city("kolkata")), ["imd-2027-01-14-makara-wb"]);
  assert.deepEqual(at("2027-01-14", city("guwahati")), ["imd-2027-01-14-bihu-as"]);
  assert.deepEqual(at("2027-01-15", city("guwahati")), []);
  assert.deepEqual(at("2027-01-16", city("guwahati")), []);
  const bihu=rows.find(r=>r.id==="imd-2027-01-14-bihu-as");
  assert.match(bihu.note,/Uruka.*restricted holiday on Jan 14/);
  assert.match(bihu.note,/public holiday under the N.I. Act on Jan 15/);
  assert.match(bihu.note,/government-office closures.*Jan 15–16/);
  assert.equal(bihu.sources[0].locator,"Row 67");
  assert.ok(bihu.sources[1].url.startsWith("https://gad.assam.gov.in/"));
  const kaanum=rows.find(r=>r.id==="pongal-2027-chennai-kaanum-pongal");
  assert.equal(kaanum.sources.length,1);
  assert.equal(kaanum.sources[0].url,"https://www.drikpanchang.com/festivals/pongal/kaanum-pongal-date-time.html?geoname-id=1264527&year=2027");
  assert.deepEqual(at("2027-01-14", city("chennai")), ["pongal-2027-chennai-bhogi"]);
  assert.deepEqual(at("2027-01-15", city("chennai")), ["pongal-2027-chennai-thai-pongal"]);
  assert.deepEqual(at("2027-01-16", city("chennai")), ["pongal-2027-chennai-mattu-pongal"]);
  assert.deepEqual(at("2027-01-17", city("chennai")), ["pongal-2027-chennai-kaanum-pongal"]);
  assert.deepEqual(at("2027-01-15", city("kochi")), ["imd-2027-01-15-tai-pongal-kl"]);
  assert.deepEqual(at("2027-01-15", city("bengaluru")), ["event-2027-01-15-sannidhi-ka"]);
  assert.deepEqual(at("2027-01-15", city("kolkata")), []);
  assert.deepEqual(at("2027-01-14", city("delhi")), []);
  assert.deepEqual(at("2027-01-15", city("delhi")), []);
  assert.deepEqual(at("2027-01-15", city("coimbatore")), []); // City-specific Chennai source is not broadened.
  for (const row of rows) {
    assert.match(row.region, /^IN-[A-Z]{2}$/);
    assert.ok(row.sources.every(s => s.url.startsWith("https://") && s.locator && s.reviewedOn));
    for (const key of ["time", "start", "end", "muhurta", "pujaTime", "ritualDate"]) assert.equal(row[key], undefined);
  }
});

test("canonical preset matching fails closed for unknown, manual, GPS, search, shared or changed location", () => {
  const date = "2027-01-14", place = city("kolkata");
  assert.equal(at(date, {...place}).length, 1);
  for (const source of ["manual", "geolocation", "search", "shared"]) assert.deepEqual(at(date, {...place, source}), []);
  assert.deepEqual(at(date, {...place, id: "manual"}), []);
  assert.deepEqual(at(date, {...place, latitude: place.latitude + .01}), []);
  assert.deepEqual(at(date, {...place, timezone: "Asia/Colombo"}), []);
  assert.deepEqual(at(date, null), []);
  assert.deepEqual(localRegionalReferences(date, place, {...day(date), error: true}, []), []);
  assert.deepEqual(localRegionalReferences(date, place, day("2027-01-15"), []), []);
});

test("existing point markers are preserved and known aliases do not create duplicate labels", () => {
  const p = city("kolkata"), date = "2027-01-14", markers = Object.freeze(["Makar Sankranti", "Ekadashi Tithi"]);
  assert.deepEqual(at(date, p, markers), []);
  assert.deepEqual(markers, ["Makar Sankranti", "Ekadashi Tithi"]);
  assert.deepEqual(at(date, p, ["Makara Samkranti"]), []);
  assert.deepEqual(at(date, p, [], [{id: "imd-2027-01-14-makara-wb", name: "Regional"}]), []);
  assert.equal(at(date, p, ["Ekadashi Tithi"]).length, 1);
  assert.deepEqual(at("2027-01-15", city("chennai"), ["Thai Pongal"]), []);
  assert.deepEqual(at("2027-01-16", city("chennai"), ["Mattu Pongal or Kanuvu"]), []);
  assert.deepEqual(at("2027-01-15", city("bengaluru"), ["Makar Sankranti"]), []);
});

test("month transitions are exact and optional references remain date/region/source-only", () => {
  class Element {
    constructor(tag) {this.tag = tag; this.children = []; this.dataset = {}; this.textContent = "";}
    append(...nodes) {this.children.push(...nodes);}
    setAttribute(name,value) {this[name]=value;}
  }
  const document = {createElement: tag => new Element(tag)};
  const panel = renderRegionalReferencePanel(document, 2027, 1, city("delhi"));
  assert.equal(panel.tag, "details");
  const text = JSON.stringify(panel);
  assert.match(text, /No locality-specific marker/);
  assert.match(text, /2027-01-14 · Makara Sankranti/);
  assert.match(text, /Bengal \(regional reference\)/);
  assert.match(text, /2027-01-15 · Pongal/);
  assert.match(text, /civil holiday corroboration only/);
  assert.match(text, /Checked 2026-12-24/);
  assert.doesNotMatch(text, /"tag":"button"|\.ics|21:06|21:14|data-follow/);
  assert.equal(renderRegionalReferencePanel(document, 2027, 2, city("delhi")), null);
  assert.equal(renderRegionalReferencePanel(document, 2026, 12, city("delhi")), null);
  assert.equal(renderRegionalReferencePanel(document, 2028, 1, city("delhi")), null);
  assert.deepEqual(referenceMonth(2027, 13), []);
  assert.deepEqual(referenceMonth("2027", 1), []);
  const selected = JSON.stringify(renderRegionalReferencePanel(document, 2027, 1, city("chennai")));
  assert.match(selected, /5 for Chennai, Tamil Nadu/);
  assert.match(selected, /Selected preset references/);
  assert.match(selected,/Drik Panchang — Chennai Kaanum Pongal date/);
  const assam=JSON.stringify(renderRegionalReferencePanel(document,2027,1,city("guwahati")));
  assert.match(assam,/1 for Guwahati, Assam/);
  assert.match(assam,/Assam GAD 2027 holiday notification — civil dates only/);
  assert.match(assam,/These civil dates do not create further calculated observance markers/);
  const groups = renderRegionalReferencePanel(document, 2027, 1, city("chennai")).children.filter(node => node.tag === "ul");
  assert.deepEqual(groups.map(group => [group.dataset.regionalReferenceGroup,group.children.length]), [["selected",5],["other",5]]);
  const jammu = renderRegionalReferencePanel(document, 2027, 1, city("jammu"));
  const jammuGroup = jammu.children.find(node => node.dataset.regionalReferenceGroup === "selected");
  assert.equal(jammuGroup.children.length,1);
  assert.match(JSON.stringify(jammuGroup), /Source list only/);
  const app = readFileSync(new URL("../docs/assets/panchang/panchang-app.mjs", import.meta.url), "utf8");
  assert.match(app, /const previousRegional = root.querySelector\("\[data-regional-festival-references\]"\)/);
  assert.match(app, /previousRegional.remove\(\)/);
  assert.match(app, /if \(!isCurrent\(\)\) return;/);
  assert.match(app, /const \{ festivals, markers \} = monthlyObservanceGroups\(result\)/);
  assert.match(app, /localRegionalReferences\(value, state\.location, result, \[\.\.\.festivals, \.\.\.markers\]\)/);
  assert.match(app, /withRegionalAgendaRows\(monthlyObservanceRows\(monthDays\), monthDays, state.location, monthlyObservanceGroups\)/);
  assert.match(text, /IMD lists Jan 13/);
  assert.match(text, /Source list only/);
});

test("four existing Chennai member IDs stay aligned to reviewed registry without duplicate windows", () => {
  const registry = JSON.parse(readFileSync(new URL("../docs/assets/festivals/living-registry.json", import.meta.url), "utf8"));
  const existing = registry.members.filter(row => row.windowId === "pongal-2027-chennai");
  const candidates = referenceMonth(2027, 1).filter(row => row.id.startsWith("pongal-2027-chennai-"));
  assert.equal(existing.length, 4);
  assert.equal(candidates.length, 4);
  for (const row of candidates) {
    const match = existing.find(member => member.id === row.id);
    assert.ok(match);
    assert.equal(match.start, row.date);
    assert.equal(match.end, row.date);
    assert.equal(match.status, "verified");
    assert.equal(match.approval.approved, true);
    assert.equal(row.cities.length, 1);
    assert.equal(row.cities[0], "chennai");
  }
});

test("exact inherited agenda keeps complete festival/tithi groups, merges only source-specific rows and excludes unavailable days", () => {
  const days = [
    {date: "2027-01-13", festivals: [{name: "Festival A"}, {name: "Festival B"}, {name: "Festival C"}], observances: [{name: "Purnima Tithi"}]},
    {date: "2027-01-14", festivals: [{name: "Festival D"}], observances: [{name: "Ekadashi Tithi"}]},
    {date: "2027-01-15", festivals: [], observances: []},
    {date: "2027-01-16", festivals: [], observances: [], error: true},
    {date: "2027-01-17", festivals: [{name: "Kaanum Pongal"}], observances: []},
  ];
  const baseline = monthlyObservanceRows(days);
  const original = JSON.stringify(baseline);
  const rows = withRegionalAgendaRows(baseline, days, city("chennai"), monthlyObservanceGroups);
  assert.equal(JSON.stringify(baseline), original);
  assert.deepEqual(rows.map(row => row.date), ["2027-01-13", "2027-01-14", "2027-01-15", "2027-01-17"]);
  assert.deepEqual(rows[0], baseline[0]);
  assert.deepEqual(rows[1].festivals, ["Festival D"]);
  assert.deepEqual(rows[1].markers, ["Ekadashi Tithi"]);
  assert.equal(rows[1].regionalReferences[0].id, "pongal-2027-chennai-bhogi");
  assert.equal(rows[2].regionalReferences[0].id, "pongal-2027-chennai-thai-pongal");
  assert.equal(rows[3].regionalReferences, undefined);
  assert.deepEqual(withRegionalAgendaRows(baseline, days, city("delhi"), monthlyObservanceGroups), baseline);
  const grouped = monthlyObservanceGroups(days[0]);
  assert.deepEqual(grouped, {festivals: ["Festival A","Festival B","Festival C"], markers: ["Purnima Tithi"]});
});

test("four approved regional civil-date references remain exact, source-backed and non-ritual", async () => {
  const fixtures = [
    ["2027-01-22", "chennai", "imd-2027-01-22-thai-poosam-tn", "Thaipusam", "2027-01-21", "2027-01-23", 70],
    ["2027-04-14", "delhi", "imd-2027-04-14-vaisakhi-dl", "Baisakhi", "2027-04-13", "2027-04-15", 94],
    ["2027-04-14", "chennai", "imd-2027-04-14-tamil-new-year-tn", "Puthandu", "2027-04-13", "2027-04-15", 94],
    ["2027-04-15", "guwahati", "imd-2027-04-15-bohag-bihu-as", "Bahag Bihu", "2027-04-14", "2027-04-16", 95],
  ];
  assert.equal(referenceMonth(2027, 4).length, 3);
  assert.equal(referenceMonth(2027, 1).length, 10);
  for (const [date, id, rowId, alias, before, after, imdRow] of fixtures) {
    const place = city(id);
    const row = referenceMonth(2027, Number(date.slice(5,7))).find(item => item.id === rowId);
    assert.ok(row);
    assert.deepEqual(row.cities, [id]);
    assert.equal(row.date, date);
    assert.match(row.locality, /published regional civil-date reference/);
    assert.equal(row.sources[0].locator, "Row " + imdRow);
    assert.ok(row.sources.length >= 2);
    assert.ok(row.sources.every(source => source.url.startsWith("https://") && source.locator && source.reviewedOn === "2026-12-26"));
    for (const key of ["time", "start", "end", "muhurta", "pujaTime", "ritualDate"]) assert.equal(row[key], undefined);
    assert.deepEqual(at(date, place), [rowId]);
    assert.deepEqual(at(date, place, [alias]), []);
    assert.deepEqual(at(before, place), []);
    assert.deepEqual(at(after, place), []);
    assert.deepEqual(at(date, {...place, source:"manual"}), []);
    assert.deepEqual(at(date, {...place, latitude: place.latitude + .01}), []);
    assert.deepEqual(at(date, city("mumbai")), []);
    for (const convention of ["amanta", "purnimanta"]) {
      const result = await calculatePanchangDay(date, {location: place, convention});
      const baseline = JSON.stringify(result);
      const grouped = monthlyObservanceGroups(result);
      const agenda = withRegionalAgendaRows(monthlyObservanceRows([result]), [result], place, monthlyObservanceGroups);
      assert.equal(agenda[0].regionalReferences[0].id, rowId);
      assert.deepEqual(agenda[0].festivals, grouped.festivals);
      assert.deepEqual(agenda[0].markers, grouped.markers);
      assert.equal(JSON.stringify(result), baseline);
      assert.ok(!result.festivals.some(festival => festival.id === rowId));
      assert.ok(!result.observances.some(observance => observance.id === rowId));
    }
  }
  // Conflicting IMD and Kerala civil dates do not become a definitive Vishu listing.
  assert.ok(referenceMonth(2027, 4).every(row => !/Vishu|Visu/i.test(row.name)));
  assert.deepEqual(at("2027-04-14", city("kochi")), []);
  assert.deepEqual(at("2027-04-15", city("kochi")), []);
  assert.deepEqual(at("2027-04-14", city("chennai")), ["imd-2027-04-14-tamil-new-year-tn"]);
  assert.deepEqual(at("2027-04-14", city("delhi")), ["imd-2027-04-14-vaisakhi-dl"]);
  class Element {
    constructor(tag) {this.tag = tag; this.children = []; this.dataset = {}; this.textContent = "";}
    append(...nodes) {this.children.push(...nodes);}
    setAttribute(name,value) {this[name]=value;}
  }
  const document = {createElement: tag => new Element(tag)};
  const april = renderRegionalReferencePanel(document, 2027, 4, city("delhi"));
  const groups = april.children.filter(node => node.tag === "ul");
  assert.deepEqual(groups.map(group => [group.dataset.regionalReferenceGroup, group.children.length]), [["selected",1],["other",2]]);
  const selected = JSON.stringify(groups[0]);
  assert.match(selected,/2027-04-14 · Vaisakhi/);
  assert.match(selected,/Delhi GAD 2027 restricted holiday schedule/);
  assert.doesNotMatch(selected,/Bohag Bihu|Tamil New Year|Vishu/);
  assert.doesNotMatch(JSON.stringify(april),/"tag":"button"|\.ics|data-follow|pujaTime|ritualDate/);
  const kochi = JSON.stringify(renderRegionalReferencePanel(document, 2027, 4, city("kochi")));
  assert.match(kochi,/No locality-specific marker/);
  assert.doesNotMatch(kochi,/Vishu/);
});
