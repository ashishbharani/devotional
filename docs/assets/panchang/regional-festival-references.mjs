// Jan 2027 published references, deliberately distinct from astronomical and ritual rules.
// Source review: 2026-12-24. No new timing, calendar event, location inference, or network request.
import { INDIAN_CITIES } from "./settings.mjs";

const source = (label, url, locator, reviewedOn = "2026-12-24") =>
  Object.freeze({ label, url, locator, reviewedOn });
const imd = (row) => source("IMD Rashtriya Panchanga — festivals",
  "https://packolkata.imd.gov.in/panchang/en/festivals", "Row " + row);
const imdCalendar = source("IMD Rashtriya Panchanga — regional month tables",
  "https://packolkata.imd.gov.in/panchang/en/regional-calendars", "Tamil Nadu and Kerala");
const chennai = source("Reviewed 2027 Chennai calendar (existing site reference)",
  "https://www.drikpanchang.com/festivals/sankranti/sankranti-calendar.html?year=2027&geoname-id=1264527",
  "Pongal member dates", "2026-11-05");
const kaanum = source("Drik Panchang — Chennai Kaanum Pongal date",
  "https://www.drikpanchang.com/festivals/pongal/kaanum-pongal-date-time.html?geoname-id=1264527&year=2027", "Chennai · 17 January 2027");
const assamHoliday = source("Assam GAD 2027 holiday notification — civil dates only",
  "https://gad.assam.gov.in/sites/default/files/public_utility/Holiday%20List%202027%20Assam_0.pdf", "Pages 1, 3–4: office closures, N.I. Act holiday and restricted holiday");
const tamilHoliday = source("Tamil Nadu Gazette — civil holiday corroboration only",
  "https://stationeryprinting.tn.gov.in/extraordinary/2026/437_Ex_II_1_2026.pdf#page=1", "G.O.Ms. 613, 6 Oct 2026");
const bengaluru = source("Sadhguru Sannidhi Bengaluru — organizer's event",
  "https://isha.sadhguru.org/in/en/events/annual-events/makara-sankranti-bengaluru-sadhguru-sannidhi",
  "Named celebration on Jan 15");
const rows = [
  { id: "imd-2027-01-13-lohri-jk", date: "2027-01-13", region: "IN-JK", name: "Lohri",
    locality: "Jammu & Kashmir (regional reference; calendar-date difference)", cities: ["jammu", "srinagar"], listOnly: true,
    aliases: ["Lohri"], sources: [imd(66)] },
  { id: "imd-2027-01-14-makara-wb", date: "2027-01-14", region: "IN-WB", name: "Makara Sankranti",
    locality: "Bengal (regional reference)", cities: ["kolkata"],
    aliases: ["Makara Samkranti", "Makar Sankranti", "Makara Sankranti"], sources: [imd(67)] },
  { id: "imd-2027-01-14-bihu-as", date: "2027-01-14", region: "IN-AS", name: "Magha Bihu",
    locality: "Assam (IMD regional reference; civil dates differ)", cities: ["guwahati"],
    note: "IMD lists Magha Bihu on Jan 14. The Assam 2027 holiday notification separately lists Uruka of Magh Bihu as a restricted holiday on Jan 14, Magh Bihu as a public holiday under the N.I. Act on Jan 15, and government-office closures for Magh Bihu and Tusu Puja on Jan 15–16. These civil dates do not create further calculated observance markers or ritual timings.",
    aliases: ["Magha Bihu", "Magh Bihu"], sources: [imd(67), assamHoliday] },
  { id: "pongal-2027-chennai-bhogi", date: "2027-01-14", region: "IN-TN", name: "Bhogi Pandigai",
    locality: "Chennai, Tamil Nadu (IMD lists Southern India)", cities: ["chennai"],
    aliases: ["Bhogi", "Bhogi Pandigai"], sources: [chennai, imd(67)] },
  { id: "pongal-2027-chennai-thai-pongal", date: "2027-01-15", region: "IN-TN", name: "Pongal",
    locality: "Chennai, Tamil Nadu (IMD regional Pongal; Thai begins Jan 15)", cities: ["chennai"],
    aliases: ["Pongal", "Thai Pongal", "Tai Pongal"], sources: [chennai, imd(68), imdCalendar, tamilHoliday] },
  { id: "imd-2027-01-15-tai-pongal-kl", date: "2027-01-15", region: "IN-KL", name: "Tai Pongal",
    locality: "Kerala (regional reference)", cities: ["kochi", "thiruvananthapuram"],
    aliases: ["Pongal", "Thai Pongal", "Tai Pongal"], sources: [imd(68), imdCalendar] },
  { id: "event-2027-01-15-sannidhi-ka", date: "2027-01-15", region: "IN-KA", name: "Makara Sankranti at Sadhguru Sannidhi",
    locality: "Bengaluru (named organizer's celebration only)", cities: ["bengaluru"],
    // The named organizer's event is distinct but avoid repeating a generic day marker.
    aliases: ["Makara Sankranti at Sadhguru Sannidhi", "Makara Samkranti", "Makar Sankranti", "Makara Sankranti"], sources: [bengaluru] },
  { id: "pongal-2027-chennai-mattu-pongal", date: "2027-01-16", region: "IN-TN", name: "Mattu Pongal",
    locality: "Chennai, Tamil Nadu (reviewed city reference)", cities: ["chennai"],
    aliases: ["Mattu Pongal", "Kanuvu", "Mattu Pongal or Kanuvu"], sources: [chennai, imd(69)] },
  { id: "pongal-2027-chennai-kaanum-pongal", date: "2027-01-17", region: "IN-TN", name: "Kaanum Pongal",
    locality: "Chennai, Tamil Nadu (reviewed city reference)", cities: ["chennai"],
    aliases: ["Kaanum Pongal", "Kanum Pongal"], sources: [kaanum] },
];
const REFERENCES = Object.freeze(rows.map((row) => Object.freeze({
  ...row, cities: Object.freeze(row.cities), aliases: Object.freeze(row.aliases),
  sources: Object.freeze(row.sources),
})));

function exactPreset(location) {
  if (!location || location.source || location.timezone !== "Asia/Kolkata") return null;
  const preset = INDIAN_CITIES.find((city) => city.id === location.id);
  return preset && Object.keys(preset).every((key) => location[key] === preset[key]) ? preset : null;
}
const normalized = (name) => String(name ?? "").normalize("NFKD").replace(/\p{M}/gu, "")
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function referenceMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return [];
  const prefix = String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-";
  return REFERENCES.filter((row) => row.date.startsWith(prefix));
}

export function localRegionalReferences(date, location, day, markers = []) {
  const preset = exactPreset(location);
  if (!preset || day?.error || day?.date !== date) return [];
  const observedNames = new Set(markers.map(normalized));
  const observedIds = new Set([...(day.festivals || []), ...(day.observances || [])].map((row) => row.id));
  return REFERENCES.filter((row) => row.date === date && !row.listOnly && row.cities.includes(preset.id) &&
    !observedIds.has(row.id) && !row.aliases.some((alias) => observedNames.has(normalized(alias))));
}

// Merge published references into the existing calculated month agenda without
// modifying rule/astronomy results or including unavailable days.
export function withRegionalAgendaRows(rows, days, location, grouping) {
  const byDate = new Map(rows.map(row => [row.date, {...row}]));
  for (const day of days) {
    if (day.error) continue;
    const groups = grouping(day);
    const regionalReferences = localRegionalReferences(day.date, location, day, [...groups.festivals, ...groups.markers]);
    if (!regionalReferences.length) continue;
    const existing = byDate.get(day.date) || {date: day.date, ...groups};
    byDate.set(day.date, {...existing, regionalReferences});
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Optional source list is independent of the calculated day cells. It reports
// named civil-date references only; it never adds calendar events or timings.
export function renderRegionalReferencePanel(document, year, month, location) {
  const references = referenceMonth(year, month);
  if (!references.length) return null;
  const make = (tag, value) => {
    const el = document.createElement(tag);
    if (value) el.textContent = value;
    return el;
  };
  const preset = exactPreset(location);
  const panel = make("details");
  panel.className = "hdc-practice-details abp-panchang-calendar__regional-panel";
  panel.dataset.regionalFestivalReferences = "";
  const selected = preset ? references.filter((row) => row.cities.includes(preset.id)) : [];
  const selectedIds = new Set(selected.map((row) => row.id));
  panel.append(make("summary", "Published regional festival references · " +
    (selected.length ? selected.length + " for " + preset.name + " · " : "") + references.length + " across India"));
  panel.append(make("p", "These named references are not a universal religious date, calculated muhurta or office holiday substitution. " +
    "No local reference is inferred from a manually entered, searched, shared or GPS location. Follow your family's convention and temple's latest notice."));
  if (!preset || !references.some((row) => !row.listOnly && row.cities.includes(preset.id))) {
    panel.append(make("p", "No locality-specific marker is assigned to the selected location by this reviewed cohort. Other India references are listed separately below."));
  }
  const renderList = (rows, heading, group) => {
    if (!rows.length) return;
    const label = make("p");
    label.append(make("strong", heading));
    const list = make("ul");
    list.dataset.regionalReferenceGroup = group;
    list.setAttribute("aria-label", heading);
    for (const row of rows) {
    const item = make("li");
    const title = make("strong", row.date + " · " + row.name);
    item.append(title, make("p", row.locality + (row.listOnly ? " · Source list only; existing calculated dates are not changed." : preset && row.cities.includes(preset.id) ? " · Selected preset reference" : " · Other locality")));
    if (row.listOnly) item.append(make("p", "The IMD lists Jan 13 for this regional Lohri reference; the existing generic calculation may use Jan 14. These dates are not interchangeable."));
    if (row.note) item.append(make("p", row.note));
    const sourceList = make("ul");
    for (const proof of row.sources) {
      const detail = make("li");
      const link = make("a", proof.label); link.href = proof.url;
      detail.append(link, make("small", " · " + proof.locator + " · Checked " + proof.reviewedOn));
      sourceList.append(detail);
    }
      item.append(sourceList); list.append(item);
    }
    panel.append(label, list);
  };
  renderList(selected, "Selected preset references (published civil dates)", "selected");
  renderList(references.filter((row) => !selectedIds.has(row.id)),
    selected.length ? "Other published India references" : "Published India references", "other");
  return panel;
}
