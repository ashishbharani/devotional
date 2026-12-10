// Festival-specific, city-bound publication data. Does not calculate times or
// derive timing from civil festival calendars. Clock injection makes gates testable.
const DAY = 864e5;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CIVIL = /^\d{4}-\d{2}-\d{2}$/;
const ISO_LOCAL = /^(\d{4}-\d{2}-\d{2})T((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d))?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const formatters = new Map();
const str = v => typeof v === 'string' && v.trim() !== '';
const id = v => typeof v === 'string' && ID.test(v);

function civilIndex(value) {
  if (!str(value) || !CIVIL.test(value)) throw Error('Invalid civil date');
  const time = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) throw Error('Invalid civil date');
  return time / DAY;
}

function instant(value) {
  if (!(value instanceof Date) && typeof value !== 'number' && !(str(value) && ISO_LOCAL.test(value))) throw Error('Clock must be an instant');
  if (typeof value === 'string') civilIndex(value.slice(0, 10));
  const time = +new Date(value);
  if (!Number.isFinite(time)) throw Error('Invalid clock');
  return time;
}

function localParts(time, zone) {
  if (!str(zone)) throw Error('Unknown time zone');
  if (!formatters.has(zone)) formatters.set(zone, new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  }));
  const p = Object.fromEntries(formatters.get(zone).formatToParts(time).map(part => [part.type, part.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
}

function localInstant(value, zone) {
  const match = typeof value === 'string' && value.match(ISO_LOCAL);
  if (!match) throw Error('Timing requires an explicit ISO offset');
  const time = instant(value), local = localParts(time, zone);
  if (local.day !== match[1] || local.time !== match[2] + ':' + (match[3] ?? '00')) throw Error('Timing offset does not match the source city');
  return time;
}

function evidence(source) {
  if (!source || !str(source.label) || !str(source.pinpoint)) return false;
  try {
    const url = new URL(source.url);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

// Any unverifiable artifact is omitted, never replaced with a nearby city or
// generic Panchang muhurta. Data is checked before dates are allowed to surface.
function validated(registry) {
  if (!registry || registry.schema !== 1 || !Array.isArray(registry.cities) || !Array.isArray(registry.records)) return [];
  const cities = new Map(), duplicates = new Set(), seen = new Set();
  for (const city of registry.cities) {
    if (!city || !id(city.id) || !str(city.label)) continue;
    if (cities.has(city.id)) duplicates.add(city.id);
    cities.set(city.id, city);
  }
  for (const record of registry.records) {
    if (!record || !id(record.id)) continue;
    if (seen.has(record.id)) duplicates.add(record.id);
    seen.add(record.id);
  }
  const result = [], identities = new Set(), repeated = new Set();
  for (const record of registry.records) {
    if (!record || !id(record.id) || duplicates.has(record.id) || duplicates.has(record.cityId) ||
        record.status !== 'source-verified' || !id(record.festivalId) || !id(record.traditionId) ||
        !str(record.festivalName) || !str(record.pujaName) || !str(record.tradition) ||
        !Array.isArray(record.sources) || !record.sources.length || !record.sources.every(evidence)) continue;
    const city = cities.get(record.cityId);
    if (!city) continue;
    try {
      const zone = city.timeZone;
      const start = localInstant(record.startAt, zone), end = localInstant(record.endAt, zone);
      const observance = civilIndex(record.observanceDate), puja = civilIndex(record.pujaDate), festivalEnd = civilIndex(record.festivalEnd);
      if (start >= end || end - start > DAY || puja < observance || puja > observance + 1 || festivalEnd < puja ||
          festivalEnd > observance + 45 || localParts(start, zone).day !== record.pujaDate ||
          civilIndex(localParts(end - 1, zone).day) > festivalEnd) continue;
      let recommendedStart = null;
      // A single recommendation is allowed only with an explicit separately
      // cited tradition rule or published recommendation, not a midpoint guess.
      if (record.recommendedStart != null) {
        const rec = record.recommendedStart;
        const time = localInstant(rec.at, zone);
        if (time < start || time >= end || !str(rec.rule) || !evidence(rec.source)) continue;
        recommendedStart = { at: rec.at, rule: rec.rule, source: { ...rec.source } };
      }
      const identity = JSON.stringify([city.id, record.festivalId, record.traditionId, record.pujaDate]);
      if (identities.has(identity)) repeated.add(identity);
      identities.add(identity);
      const { id, festivalId, festivalName, pujaName, cityId, traditionId, tradition,
        observanceDate, pujaDate, festivalEnd: endDate, startAt, endAt } = record;
      result.push({ identity, puja, festivalEnd, value: { id, festivalId, festivalName, pujaName,
        cityId, cityLabel: city.label, timeZone: zone, traditionId, tradition,
        observanceDate, pujaDate, festivalEnd: endDate, startAt, endAt, recommendedStart,
        sources: record.sources.map(({ url, label }) => ({ url, label })) } });
    } catch { /* Fail closed on inconsistent date / timezone evidence. */ }
  }
  return result.filter(record => !repeated.has(record.identity));
}

function eligible(record, moment) {
  const day = civilIndex(localParts(moment, record.value.timeZone).day);
  return day >= record.puja - 7 && day <= record.festivalEnd;
}

export function selectPujaMuhurta(registry, { now = new Date(), cityId, festivalId, traditionId } = {}) {
  if (!id(cityId)) return [];
  let moment;
  try { moment = instant(now); } catch { return []; }
  return validated(registry).filter(rec => rec.value.cityId === cityId &&
    (festivalId === undefined || rec.value.festivalId === festivalId) &&
    (traditionId === undefined || rec.value.traditionId === traditionId) &&
    eligible(rec, moment)).map(rec => rec.value).sort((a, b) => instant(a.startAt) - instant(b.startAt));
}

export function listPujaCities(registry, { now = new Date(), openOnly = false, festivalId } = {}) {
  let moment;
  try { moment = instant(now); } catch { return []; }
  const cities = new Map();
  for (const rec of validated(registry)) {
    const v = rec.value;
    if ((festivalId === undefined || v.festivalId === festivalId) && (!openOnly || eligible(rec, moment))) {
      cities.set(v.cityId, { id: v.cityId, label: v.cityLabel, timeZone: v.timeZone });
    }
  }
  return [...cities.values()].sort((a, b) => a.id.localeCompare(b.id));
}

// Coverage lists only validated city names and a count. It never exposes a
// date or ritual time outside the independent seven-day publication gate.
export function describePujaCoverage(registry) {
  const records = validated(registry);
  return { recordCount: records.length, cities: listPujaCities(registry) };
}

// Delay to the next local date, not 24 hours or browser midnight. Binary-search
// the transition rather than assuming an IANA zone has a constant offset.
export function nextPujaMidnightDelay(now = new Date(), timeZone = 'Asia/Kolkata') {
  try {
    const start = instant(now), current = localParts(start, timeZone).day;
    let lo = start, hi = start + DAY * 2;
    if (localParts(hi, timeZone).day === current) return null;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (localParts(mid, timeZone).day === current) lo = mid;
      else hi = mid;
    }
    return hi - start;
  } catch { return null; }
}
