import {
  calculatePanchangam,
  astronomy,
  masaNames,
  nakshatraNames,
  tithiNames,
  varaNames,
  yogaNames,
} from "./panchang-engine.mjs";
import {
  daysInMonth,
  instantForLocalTime,
  localDateKey,
  localDayBounds,
  parseDateKey,
  timezoneOffsetForInstant,
} from "./date-time.mjs";
import { applyFestivalRules, isSankashti } from "./festival-rules.mjs";
import { solarEvents, moonEvents, longitudes, julianDate, normalize360, limbAngle } from "./astronomy.mjs";
import { limbSegments, nextTithi, tithiIndex, boundary } from "./tithi.mjs";
import { calculateShubhMuhurtas } from "./muhurta.mjs";

export const CALCULATION_VERSION = "sunrise-intervals-v6-chaitradi-era-lahiri-ae2.1.19";

const rawCache = new Map();
const dayCache = new Map();
const solarCache = new Map();
const moonCache = new Map();
const eraCache = new Map();

function locationKey(location) {
  return [
    Number(location.latitude).toFixed(6),
    Number(location.longitude).toFixed(6),
    Number(location.altitude || 0).toFixed(1),
    location.timezone,
  ].join("|");
}

function cacheKey(dateKey, settings) {
  return `${CALCULATION_VERSION}|${dateKey}|${locationKey(settings.location)}|${settings.convention}`;
}

function validLocation(location) {
  return location
    && Number.isFinite(Number(location.latitude)) && Number(location.latitude) >= -90 && Number(location.latitude) <= 90
    && Number.isFinite(Number(location.longitude)) && Number(location.longitude) >= -180 && Number(location.longitude) <= 180
    && typeof location.timezone === "string" && location.timezone
    && Number.isFinite(Number(location.altitude || 0));
}

function engineCall(dateKey, settings, localTime = { hour: 12 }) {
  if (!parseDateKey(dateKey)) throw new RangeError(`Invalid Panchang date: ${dateKey}`);
  if (!validLocation(settings.location)) throw new RangeError("Invalid Panchang location.");
  // Do not silently substitute a fixed offset for a corrupt saved IANA zone.
  new Intl.DateTimeFormat("en", { timeZone: settings.location.timezone });
  const fallback = Number(settings.location.timezoneOffset || 0);
  const instant = instantForLocalTime(dateKey, localTime, settings.location.timezone, fallback);
  const offset = timezoneOffsetForInstant(instant, settings.location.timezone, fallback);
  return calculatePanchangam(
    instant,
    Number(settings.location.latitude),
    Number(settings.location.longitude),
    Number(settings.location.altitude || 0),
    { timezoneOffset: offset, calendarType: settings.convention },
  );
}

function rawForDate(dateKey, settings) {
  const key = cacheKey(dateKey, settings);
  if (!rawCache.has(key)) rawCache.set(key, engineCall(dateKey, settings));
  return rawCache.get(key);
}

function solarForDate(dateKey, settings) {
  const key = cacheKey(dateKey, settings);
  if (!solarCache.has(key)) {
    const bounds = localDayBounds(dateKey, settings.location.timezone, settings.location.timezoneOffset);
    solarCache.set(key, solarEvents(dateKey, settings.location, bounds));
  }
  return solarCache.get(key);
}

function moonForDate(dateKey, settings) {
  const key = cacheKey(dateKey, settings);
  if (!moonCache.has(key)) moonCache.set(key, moonEvents(dateKey, settings.location));
  return moonCache.get(key);
}

function sankashtiForDate(dateKey, settings, tithis, moonrise, rawFestivals) {
  const previouslyLabelled = (Array.isArray(rawFestivals) ? rawFestivals : []).some(isSankashti);
  const ownEligible = moonrise && tithiIndex(limbAngle("tithi", moonrise)) === 18;
  let interval = tithis.find(segment => segment.index === 18);
  if (!interval && ownEligible) {
    const angleAt = instant => limbAngle("tithi", instant);
    interval = {start: boundary(moonrise, 216, -1, angleAt), end: boundary(moonrise, 228, 1, angleAt)};
  }
  if (!interval) return previouslyLabelled
    ? {status: "review", reason: "The bundled label could not be reconciled to a local Chaturthi interval."}
    : null;

  // The exact tithi interval may cross a civil or month/year boundary. Enumerate
  // only local civil dates touched by it; never borrow an adjacent day's event.
  const startDate = localDateKey(interval.start, settings.location.timezone);
  const endDate = localDateKey(interval.end, settings.location.timezone);
  const eligible = [];
  try {
    for (let d = startDate, count = 0; d <= endDate; d = localDateKey(localDayBounds(d, settings.location.timezone, settings.location.timezoneOffset).end, settings.location.timezone)) {
      if (++count > 4) throw new Error("Unusual Chaturthi civil date span.");
      const rise = moonForDate(d, settings).moonrise;
      if (rise && rise >= interval.start && rise < interval.end && tithiIndex(limbAngle("tithi", rise)) === 18) {
        eligible.push({date: d, rise, sunrise: solarForDate(d, settings).sunrise});
      }
    }
  } catch {
    return previouslyLabelled || ownEligible ? {status: "review", reason: "A complete local moonrise comparison is unavailable."} : null;
  }
  if (eligible.length === 1 && eligible[0].sunrise && eligible[0].rise >= eligible[0].sunrise) {
    return eligible[0].date === dateKey ? {status: "confirmed"} : null;
  }
  // The reference confirms the ordinary moonrise rule, not one universally
  // accepted exception rule. Do not choose between divergent traditions.
  if (!previouslyLabelled && !ownEligible && eligible.length > 0) return null;
  return {status: "review", reason: eligible.length > 1
    ? "Chaturthi prevails at two local moonrises; observance selection differs by tradition."
    : eligible.length === 1
      ? "The eligible moonrise precedes local sunrise or sunrise is unavailable; verify the Hindu-day convention."
      : "No local moonrise falls within this Chaturthi interval; verify the applicable exception rule."};
}

// Chaitradi lunar-era numbering only; not the National Civil Shaka,
// Gujarati Kartikadi year, or the separate Brihaspati cycle.
// Preserve the existing MIT-licensed vendor's Shaka-cycle name sequence.
const shakaCycleNames = Object.freeze(["Prabhava","Vibhava","Shukla","Pramoda","Prajapati","Angira","Srimukha","Bhava","Yuva","Dhatru","Ishvara","Bahudhanya","Pramathi","Vikrama","Vrusha","Chitrabhanu","Subhanu","Tarana","Parthiva","Vyaya","Sarvajit","Sarvadhari","Virodhi","Vikriti","Khara","Nandana","Vijaya","Jaya","Manmatha","Durmukha","Hemalamba","Vilambi","Vikari","Sharvari","Plava","Shubhakrit","Shobhakrit","Krodhi","Vishvavasu","Parabhava","Plavanga","Kilaka","Saumya","Sadharana","Virodhikrit","Paridhavi","Pramadicha","Ananda","Rakshasa","Nala","Pingala","Kalayukti","Siddharthi","Raudra","Durmati","Dundubhi","Rudhirodgari","Raktakshi","Krodhana","Akshaya"]);
const ERA_CONVENTION = "Chaitradi lunar";
const eraHold = reason => ({ convention: ERA_CONVENTION, status: "review", reason, vikram: null, shaka: null, samvatsara: null });

function localEraStart(year, settings) {
  const key = `${CALCULATION_VERSION}|${year}|${locationKey(settings.location)}`;
  if (eraCache.has(key)) return eraCache.get(key);
  let value;
  try {
    const angle = instant => limbAngle("tithi", instant);
    const sign = instant => { const {sun, ayanamsha} = longitudes(instant); return Math.floor(normalize360(sun - ayanamsha) / 30); };
    const limit = new Date(Date.UTC(year, 5, 1));
    let cursor = new Date(Date.UTC(year, 1, 1));
    const candidates = [];
    for (let i = 0; i < 5 && cursor < limit; i += 1) {
      const found = astronomy.SearchMoonPhase(0, cursor, 35)?.date;
      if (!found || found >= limit) break;
      const start = boundary(new Date(+found + 120000), 0, -1, angle);
      if (sign(start) === 11) candidates.push(start);
      cursor = new Date(+start + 86400000);
    }
    if (candidates.length !== 1) throw new Error("Chaitra intercalation or month identification requires regional review.");
    const start = candidates[0];
    const following = astronomy.SearchMoonPhase(0, new Date(+start + 86400000), 35)?.date;
    if (!following || sign(boundary(new Date(+following + 120000), 0, -1, angle)) !== 0) throw new Error("Chaitra intercalation or omitted month requires regional review.");
    const end = boundary(new Date(+start + 120000), 12, 1, angle);
    // Enumerate physical local civil dates, as in the existing civil-boundary
    // repair. The exact tithi interval requires bounding consecutive sunrises.
    const zone = settings.location.timezone, fallback = settings.location.timezoneOffset;
    const startKey = localDateKey(start, zone);
    let date = localDateKey(new Date(+localDayBounds(startKey, zone, fallback).start - 1), zone);
    const rows = [];
    for (let index = 0; index < 5; index += 1) {
      const rise = solarForDate(date, settings).sunrise;
      if (!rise || (rows.length && rise <= rows.at(-1).rise)) throw new Error("Consecutive local sunrises unavailable for Chaitradi era selection.");
      rows.push({date, rise});
      if (rise >= end) break;
      date = localDateKey(localDayBounds(date, zone, fallback).end, zone);
    }
    const prior = rows.filter(row => row.rise < start).at(-1);
    const after = rows.find(row => row.rise >= end);
    const eligible = rows.filter(row => row.rise >= start && row.rise < end);
    if (!prior || !after || eligible.length > 1) throw new Error("Chaitra Pratipada sunrise selection requires review.");
    // Dharma Sindhu's skipped-Pratipada civil-day rule: when neither of
    // the enclosing consecutive sunrises lies within it, choose the earlier.
    value = { date: eligible[0]?.date || prior.date, rule: eligible.length ? "ordinary" : "skipped-pratipada" };
  } catch (error) {
    value = { reason: error.message || "Chaitradi era selection unavailable." };
  }
  eraCache.set(key, value);
  return value;
}

function lunarEra(dateKey, settings) {
  const {year} = parseDateKey(dateKey);
  const start = localEraStart(year, settings);
  if (!start.date) return eraHold(start.reason);
  const effective = year - (dateKey < start.date ? 1 : 0);
  // A prior-year boundary held for intercalation can still leave the prior
  // era number uncertain; do not assert it until that year is qualified.
  if (dateKey < start.date) {
    const prior = localEraStart(year - 1, settings);
    if (!prior.date) return eraHold(prior.reason);
  }
  const shaka = effective - 78;
  return { convention: ERA_CONVENTION, status: "calculated", vikram: effective + 57, shaka,
    samvatsara: shakaCycleNames[((shaka + 11) % 60 + 60) % 60], start: start.date, rule: start.rule };
}

function nameAt(names, index) {
  return names?.[index] || String(index ?? "Not available");
}

export async function calculatePanchangDay(dateKey, settings) {
  if (!parseDateKey(dateKey)) throw new RangeError(`Invalid Panchang date: ${dateKey}`);
  if (!validLocation(settings.location)) throw new RangeError("Invalid Panchang location.");
  new Intl.DateTimeFormat("en", { timeZone: settings.location.timezone });
  const key = cacheKey(dateKey, settings);
  if (dayCache.has(key)) return dayCache.get(key);
  const bounds = localDayBounds(dateKey, settings.location.timezone, settings.location.timezoneOffset);
  // Historical zone changes may skip a civil date or its midnight. Select
  // physical neighboring dates rather than guessing calendar arithmetic.
  const nextDateKey = localDateKey(bounds.end, settings.location.timezone);
  const previousDateKey = localDateKey(new Date(+bounds.start - 1), settings.location.timezone);
  const warnings = [];
  const { sunrise, sunset } = solarForDate(dateKey, settings);
  const { sunrise: nextSunrise } = solarForDate(nextDateKey, settings);
  const { sunrise: previousSunrise, sunset: previousSunset } = solarForDate(previousDateKey, settings);
  const missingBoundaries = Object.entries({sunrise, nextSunrise, sunset, previousSunset})
    .filter(([, value]) => !value).map(([field]) => field);
  if (missingBoundaries.length) {
    // Physical absence is not a network/worker failure. The sunrise-based
    // calendar convention is undefined, while civil astronomical events remain valid.
    const { moonrise, moonset } = moonForDate(dateKey, settings);
    const unavailable = {
      date: dateKey, location: { ...settings.location }, timezone: settings.location.timezone,
      state: "unsupported-sunrise-boundary", error: true, missingBoundaries,
      sunrise, sunset, nextSunrise, moonrise, moonset,
      warnings: ["Sunrise-based Panchang is unavailable: required solar boundary does not occur."],
    };
    dayCache.set(key, unavailable);
    return unavailable;
  }
  if (nextSunrise <= sunrise) throw new Error(`Invalid consecutive sunrises for ${dateKey}.`);
  const raw = rawForDate(dateKey, settings);
  const tithis = limbSegments("tithi", sunrise, nextSunrise, previousSunrise);
  const nakshatras = limbSegments("nakshatra", sunrise, nextSunrise, previousSunrise);
  const yogas = limbSegments("yoga", sunrise, nextSunrise, previousSunrise);
  const karanas = limbSegments("karana", sunrise, nextSunrise, previousSunrise);
  const shubhMuhurtas = calculateShubhMuhurtas(sunrise, sunset, previousSunset);
  // Calculate once for the selected civil date. Daily/monthly/home renderers
  // consume these same cached values; no whole-Panchanga fallback probes.
  const { moonrise, moonset } = moonForDate(dateKey, settings);
  if (!moonrise) warnings.push("No Moonrise occurs on this location-local civil date.");
  if (!moonset) warnings.push("No Moonset occurs on this location-local civil date.");
  const sankashti = sankashtiForDate(dateKey, settings, tithis, moonrise, raw.festivals);
  const rules = applyFestivalRules(raw.festivals, tithis[0].index, sankashti);
  const parts = parseDateKey(dateKey);
  const weekdayIndex = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const eighth = (part) => ({ start: new Date(+sunrise + (sunset - sunrise) * (part - 1) / 8), end: new Date(+sunrise + (sunset - sunrise) * part / 8) });
  const day = {
    date: dateKey,
    location: { ...settings.location },
    timezone: settings.location.timezone,
    weekday: nameAt(varaNames, raw.vara),
    locationDate: localDateKey(sunrise, settings.location.timezone),
    timezoneOffset: timezoneOffsetForInstant(sunrise, settings.location.timezone, settings.location.timezoneOffset),
    sunrise,
    sunset,
    nextSunrise,
    moonrise,
    moonset,
    panchangaDay: { start: sunrise, end: nextSunrise },
    sunriseTithi: tithis[0],
    tithiAtSunrise: tithis[0],
    tithis,
    tithiSegments: tithis,
    tithiTransitions: tithis,
    nextTithi: tithis[1] || nextTithi(tithis[0]),
    sunriseNakshatra: nakshatras[0],
    nakshatraTransitions: nakshatras,
    sunriseYoga: yogas[0],
    yogaTransitions: yogas,
    sunriseKarana: karanas[0],
    karanaTransitions: karanas,
    paksha: tithis[0].paksha,
    masa: {
      index: raw.masa?.index,
      name: raw.masa?.name || masaNames?.[raw.masa?.index] || "Not available",
      isAdhika: Boolean(raw.masa?.isAdhika),
    },
    samvat: lunarEra(dateKey, settings),
    rahuKalam: eighth([8, 2, 7, 5, 6, 4, 3][weekdayIndex]),
    yamaganda: eighth([5, 4, 3, 2, 1, 7, 6][weekdayIndex]),
    gulika: eighth([7, 6, 5, 4, 3, 2, 1][weekdayIndex]),
    abhijitMuhurta: shubhMuhurtas.abhijit,
    shubhMuhurtas,
    calculation: { version: CALCULATION_VERSION, astronomy: "Astronomy Engine 2.1.19", ayanamsha: "Lahiri", solarConvention: "apparent upper limb, standard atmospheric refraction, observer altitude; level horizon", rootPrecisionSeconds: 0.25 },
    festivals: rules.festivals,
    observances: rules.observances,
    warnings,
    raw,
  };
  dayCache.set(key, day);
  return day;
}

export async function calculatePanchangMonth(year, month, settings, onProgress) {
  const total = daysInMonth(year, month);
  const days = [];
  for (let day = 1; day <= total; day += 1) {
    const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    try {
      days.push(await calculatePanchangDay(dateKey, settings));
    } catch (error) {
      days.push({ date: dateKey, warnings: [error.message], error,
        ...(error.message.startsWith("Civil date does not exist: ") ? { state: "nonexistent-civil-date" } : {}) });
    }
    onProgress?.(day, total);
    if (day % 7 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return days;
}

export function clearPanchangCache() {
  rawCache.clear();
  dayCache.clear();
  solarCache.clear();
  moonCache.clear();
  eraCache.clear();
}

// Opt-in diagnostics; called only by developers, never rendered in the UI.
export function inspectPanchang(day) {
  const { sun, moon, ayanamsha } = longitudes(day.sunrise);
  return { ...day.calculation, sunrise: day.sunrise, sunset: day.sunset, timezone: day.location.timezone,
    localTimestamp: new Intl.DateTimeFormat("en-IN", { timeZone: day.location.timezone, dateStyle: "full", timeStyle: "long" }).format(day.sunrise),
    utcJulianDate: julianDate(day.sunrise), sunLongitude: sun, moonLongitude: moon, ayanamsha,
    elongation: normalize360(moon - sun), tithiIndex: day.sunriseTithi.index,
    transitions: day.tithis.map((item) => ({ targetAngle: item.targetAngle, utcJulianDate: julianDate(item.end), instant: item.end })) };
}

// Explicit developer-only invocation; never called by a production renderer.
export function printRiseSetValidation(day, log = console.table) {
  const time = (instant) => instant ? new Intl.DateTimeFormat("en-GB", {
    timeZone: day.location.timezone, dateStyle: "short", timeStyle: "long",
  }).format(instant) : "No event on this local civil date";
  const row = { date: day.date, location: day.location.name,
    latitude: day.location.latitude, longitude: day.location.longitude,
    elevation: day.location.altitude || 0, timezone: day.location.timezone,
    sunrise: time(day.sunrise), sunset: time(day.sunset),
    moonrise: time(day.moonrise), moonset: time(day.moonset) };
  log(row);
  return row;
}

export const engineNames = Object.freeze({ masaNames, nakshatraNames, tithiNames, varaNames, yogaNames });
