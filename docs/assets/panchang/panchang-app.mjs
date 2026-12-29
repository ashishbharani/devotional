import { INDIAN_CITIES, LOCATION_PRESETS, findCity, loadSettings, saveSettings, subscribeSettings, settingsEqual } from "./settings.mjs";
import { GENERAL_LINKS, devotionalContext } from "./festival-links.mjs";
import {
  calculatePanchangDay,
  calculatePanchangMonth,
  clearPanchangCache,
} from "./panchang-client.mjs";
import {
  dateKeyFromParts,
  localDateKey,
  localDateParts,
  parseDateKey,
  shiftDateKey,
} from "./date-time.mjs";
import { FESTIVAL_POLICY_NOTE, SANKASHTI_RULE_SOURCE, observanceNames } from "./festival-rules.mjs";
import { formatTime, formatMoonEvent, renderTimingSections, monthlyObservanceGroups, monthlyObservanceRows } from "./panchang-display.mjs";
import { festivalList, connectFestivalList } from "./festival-list.mjs";
import { festivalCalendar } from "./calendar-export.mjs";
import { attachLocationControls } from "./location-controls.mjs";
import { timezoneOffsetForInstant } from "./date-time.mjs";
import { localRegionalReferences, withRegionalAgendaRows, renderRegionalReferencePanel } from "./regional-festival-references.mjs";

const partsDate = (date, timeZone) => localDateKey(date, timeZone);

function longDate(value, location) {
  const parts = parseDateKey(value);
  if (!parts) return "Invalid date";
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12));
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(date);
}

function shortTime(value, location, baseDate = null) {
  return formatTime(value, location, baseDate);
}

function timeRange(value, location, baseDate = null) {
  if (!value?.start || !value?.end) return "Not available";
  return `${shortTime(value.start, location, baseDate)} – ${shortTime(value.end, location, baseDate)}`;
}

function transitionSequence(items, location, baseDate) {
  if (!items?.length) return "Not available";
  return items.map((item) => `${item.name} until ${shortTime(item.end, location, baseDate)}`).join("; then ");
}

function setText(root, field, value) {
  root.querySelectorAll(`[data-panchang-field="${field}"]`).forEach((element) => { element.textContent = value; });
}

function selectedDateFromURL() {
  const value = new URL(location.href).searchParams.get("date");
  return parseDateKey(value) ? value : null;
}

// Material can update location before replacing the old article. A connected
// Panchang root therefore owns a date URL only on its actual generated view.
// Path checks deliberately ignore query/hash, retaining native same-page history.
function ownsPanchangRoute(root) {
  const view = root.dataset.panchangView;
  const route = view === "full" ? "panchang/" : view === "calendar" ? "hindu-calendar/" : null;
  if (!route) return true;
  const expected = new URL(route, root._siteRoot);
  const actual = new URL(location.href);
  return actual.origin === expected.origin && (
    actual.pathname === expected.pathname ||
    actual.pathname === expected.pathname.slice(0, -1) ||
    actual.pathname === expected.pathname + "index.html"
  );
}

function replaceOwnCivilDate(root, date) {
  if (!root.isConnected || !["full", "calendar"].includes(root.dataset.panchangView) || !ownsPanchangRoute(root)) return;
  const url = new URL(location.href);
  url.searchParams.set("date", date);
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

function scopeContext(root, state, date) {
  const put = (field, value) => {
    root.querySelectorAll(`[data-panchang-setting="${field}"]`).forEach(node => { node.textContent = value; });
  };
  put("place", `${state.location.name} · ${state.location.timezone}`);
  put("convention", state.convention === "purnimanta" ? "Purnimanta" : "Amanta");
  for (const link of root.querySelectorAll("[data-panchang-route]")) {
    // Only a civil date crosses pages; no location or personal settings are
    // added to the URL. Existing device-only location state stays unchanged.
    const url = new URL(link.dataset.panchangRoute + "/", root._siteRoot);
    if (parseDateKey(date)) url.searchParams.set("date", date);
    link.href = url.href;
  }
}

function observances(result) {
  return [...new Set(observanceNames(result))];
}

function setStatus(root, message, state = "ready") {
  const status = root.querySelector("[data-panchang-status]");
  if (!status) return;
  status.textContent = message;
  status.dataset.state = state;
  // New operational messages retain an explicit English fallback in every
  // interface language until reviewed local translations become available.
  if (state === "unsupported" || state === "partial") status.setAttribute("lang", "en");
  else status.removeAttribute("lang");
}

function populateLocationControl(root, settings, refresh) {
  const input = root.querySelector("[data-panchang-location]");
  const list = root.querySelector("[data-panchang-cities]");
  const convention = root.querySelector("[data-panchang-convention]");
  const timezoneInput = root.querySelector("[data-panchang-timezone]");
  const applyLocation = (city) => {
    locationControls.cancel();
    settings.location = { ...city };
    if (input) { input.value = city.name; input.setCustomValidity(""); }
    if (timezoneInput) { timezoneInput.value = city.timezone; timezoneInput.setCustomValidity(""); }
    for (const key of ["latitude", "longitude", "altitude"]) root.querySelector(`[data-location-${key}]`).value = key === "altitude" && city.altitudeKnown === false ? "" : city[key];
    saveSettings(settings);
    locationControls.show(settings.location);
    clearPanchangCache();
    refresh();
  };
  const locationControls = attachLocationControls({ root, input,
    geolocate: root.querySelector("[data-panchang-geolocate]"),
    timezone: () => timezoneInput.value.trim(), apply: applyLocation,
    deviceTimezone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || timezoneInput.value.trim(),
    manual: () => Object.fromEntries(["latitude", "longitude", "altitude"].map((key) => [key, root.querySelector(`[data-location-${key}]`).value])),
  });
  root._locationControls = locationControls;
  for (const key of ["latitude", "longitude", "altitude"]) root.querySelector(`[data-location-${key}]`).value = key === "altitude" && settings.location.altitudeKnown === false ? "" : settings.location[key];
  locationControls.show(settings.location);
  if (timezoneInput) {
    timezoneInput.value = settings.location.timezone;
    timezoneInput.addEventListener("change", () => {
      const timezone = timezoneInput.value.trim();
      try { new Intl.DateTimeFormat("en-IN", { timeZone: timezone }).format(); }
      catch (_) {
        timezoneInput.setCustomValidity("Enter a valid IANA timezone, such as Asia/Kolkata.");
        timezoneInput.reportValidity();
        return;
      }
      timezoneInput.setCustomValidity("");
      settings.location = { ...settings.location, timezone, timezoneOffset: timezoneOffsetForInstant(new Date(), timezone) };
      saveSettings(settings);
      locationControls.show(settings.location);
      clearPanchangCache();
      refresh();
    });
  }
  if (list && !list.children.length) {
    for (const city of LOCATION_PRESETS) {
      const option = document.createElement("option");
      option.value = city.name;
      list.append(option);
    }
  }
  if (input) {
    input.value = settings.location.name;
    const commitCity = (reportInvalid = false) => {
      const city = findCity(input.value);
      if (!city) {
        if (reportInvalid) {
          input.setCustomValidity("");
        }
        return;
      }
      input.setCustomValidity("");
      if (settingsEqual(settings, { ...settings, location: city })) return;
      applyLocation(city);
    };
    input.addEventListener("input", () => commitCity(false));
    input.addEventListener("change", () => commitCity(true));
  }
  if (convention) {
    convention.value = settings.convention;
    convention.addEventListener("change", () => {
      settings.convention = convention.value === "purnimanta" ? "purnimanta" : "amanta";
      saveSettings(settings);
      clearPanchangCache();
      refresh();
    });
  }
}

function renderDevotionalLinks(root, result, siteRoot) {
  const region = root.querySelector("[data-panchang-devotional]");
  if (!region) return;
  const context = devotionalContext(result.festivals || [], result.sunriseTithi.name);
  const links = context.links.length ? context.links : GENERAL_LINKS;
  const list = region.querySelector("ul");
  if (list) {
    list.replaceChildren(...links.map((item) => {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = new URL(item.path, siteRoot).href;
      link.textContent = item.label;
      li.append(link);
      return li;
    }));
  }
  const significance = region.querySelector("[data-panchang-significance]");
  if (significance) {
    significance.hidden = !context.significance;
    significance.textContent = context.significance ? `Traditionally associated with ${context.significance}.` : "";
  }
  region.hidden = false;
}

function renderCommon(root, result) {
  root.querySelectorAll("[data-panchang-unsupported-fallback]").forEach(element => {
    element.removeAttribute("lang");
    element.removeAttribute("data-panchang-unsupported-fallback");
  });
  const events = observances(result);
  setText(root, "date", longDate(result.date, root._panchangSettings.location));
  setText(root, "location", `${result.location.name} · ${result.location.timezone}`);
  setText(root, "tithi", `${result.paksha} ${result.sunriseTithi.name}`);
  setText(root, "tithi-end", shortTime(result.tithiTransitions[0]?.end, root._panchangSettings.location, result.date));
  setText(root, "paksha", result.paksha);
  setText(root, "masa", `${result.masa.isAdhika ? "Adhika " : ""}${result.masa.name}`);
  setText(root, "nakshatra", result.sunriseNakshatra.name);
  setText(root, "nakshatra-end", shortTime(result.nakshatraTransitions[0]?.end, root._panchangSettings.location, result.date));
  const reviews = (result.observances || []).filter(item => item.validation === "unresolved-regional-rule");
  const eventText = events.join("; ") || "No major observance identified in the current ruleset.";
  setText(root, "festival", eventText + (reviews.length
    ? " · Unresolved observance dates: " + reviews.map(item => item.name).join("; ") : ""));
  setText(root, "sunrise-sunset", `${shortTime(result.sunrise, root._panchangSettings.location)} / ${shortTime(result.sunset, root._panchangSettings.location)}`);
  for (const field of ["sunrise", "sunset", "moonrise", "moonset"]) {
    setText(root, field, field.startsWith("moon")
      ? formatMoonEvent(result[field], field === "moonrise" ? "Moonrise" : "Moonset", result.location, result.date)
      : shortTime(result[field], root._panchangSettings.location));
  }
  setText(root, "convention", root._panchangSettings.convention === "purnimanta" ? "Purnimanta" : "Amanta");
  setText(root, "yoga", result.sunriseYoga.name);
  setText(root, "karana", result.sunriseKarana.name);
  setText(root, "next-tithi", `${result.nextTithi.paksha} ${result.nextTithi.name} · starts ${shortTime(result.nextTithi.start, root._panchangSettings.location, result.date)}`);
  renderTimingSections(root, result, root._panchangSettings.location);
  setStatus(root, "Panchang calculated for the selected date and location.");
}

const unsupportedDay = result => result?.state === "unsupported-sunrise-boundary";
const unsupportedMessage = "Sunrise-based Panchang unavailable: a required solar rise or set does not occur on this location/date. Civil astronomical events are shown when available. Sunrise-based Tithi, Muhurta and observances are not calculated.";

function civilRows(result) {
  const event = (value) => value ? shortTime(value, result.location, result.date) : "Does not occur on this civil date";
  return [
    ["Gregorian date", longDate(result.date, result.location)],
    ["Sunrise", event(result.sunrise)],
    ["Sunset", event(result.sunset)],
    ["Moonrise / Chandrodaya", event(result.moonrise)],
    ["Moonset / Chandrasta", event(result.moonset)],
  ];
}
function renderUnsupported(root, result) {
  clearCalendarObservanceIndex(root);
  root.querySelectorAll("[data-panchang-field]").forEach(element => {
    element.textContent = "Not available";
    element.lang = "en";
    element.dataset.panchangUnsupportedFallback = "";
  });
  for (const field of ["sunrise", "sunset", "moonrise", "moonset"]) {
    setText(root, field, result[field] ? shortTime(result[field], result.location, result.date) : "Does not occur on this civil date");
  }
  setText(root, "sunrise-sunset", [result.sunrise, result.sunset].map(value => value ? shortTime(value, result.location, result.date) : "Does not occur").join(" / "));
  setText(root, "date", longDate(result.date, result.location));
  setText(root, "location", `${result.location.name} · ${result.location.timezone}`);
  root.querySelectorAll("[data-panchang-tithis], [data-panchang-muhurtas], [data-panchang-details], [data-panchang-additional], [data-panchang-festivals]").forEach(element => element.replaceChildren());
  const details = root.querySelector("[data-panchang-details]");
  if (details) { renderRows(details, civilRows(result)); details.lang = "en"; details.dataset.panchangUnsupportedFallback = ""; }
  if (root.dataset.panchangView === "full") {
    replaceOwnCivilDate(root, result.date);
  }
  const devotional = root.querySelector("[data-panchang-devotional]");
  if (devotional) { devotional.hidden = true; devotional.querySelector("ul")?.replaceChildren(); }
  root._festivalShelf?.remove();
  root._festivalShelf = null;
  const converter = root.querySelector("[data-converter-output]");
  if (converter) { converter.querySelector("dl")?.replaceChildren(); converter.querySelector("[data-converter-matches]")?.replaceChildren(); converter.hidden = true; }
  setStatus(root, unsupportedMessage, "unsupported");
}

async function renderSummary(root, state, isCurrent = () => true) {
  setStatus(root, "Calculating today’s Panchang…", "loading");
  const today = partsDate(new Date(), state.location.timezone);
  const result = await calculatePanchangDay(today, state);
  if (!isCurrent()) return;
  if (unsupportedDay(result)) { renderUnsupported(root, result); return; }
  renderCommon(root, result);
  renderDevotionalLinks(root, result, root._siteRoot);
}

function detailRows(result, location, convention) {
  const rows = [
    ["Gregorian date", longDate(result.date, location)],
    ["Hindu day", `${shortTime(result.sunrise, location)} to ${shortTime(result.nextSunrise, location, result.date)}`],
    ["Sunrise", shortTime(result.sunrise, location)],
    ["Sunset", shortTime(result.sunset, location)],
    ["Moonrise / Chandrodaya", formatMoonEvent(result.moonrise, "Moonrise", location, result.date)],
    ["Moonset / Chandrasta", formatMoonEvent(result.moonset, "Moonset", location, result.date)],
    ["Vara / Weekday", result.weekday],
    ["Tithi at sunrise", `${result.paksha} ${result.sunriseTithi.name}`],
    ["Tithi starts", formatTime(result.sunriseTithi.start, location, result.date, true)],
    ["Tithi ends", formatTime(result.sunriseTithi.end, location, result.date, true)],
    ["Next Tithi", `${result.nextTithi.paksha} ${result.nextTithi.name}`],
    ["Next Tithi starts", formatTime(result.nextTithi.start, location, result.date, true)],
    ["Next Tithi ends", formatTime(result.nextTithi.end, location, result.date, true)],
    ["Tithi sequence (sunrise to sunrise)", transitionSequence(result.tithiTransitions, location, result.date)],
    ["Paksha", result.paksha],
    ["Masa", `${result.masa.isAdhika ? "Adhika " : ""}${result.masa.name}`],
    ["Calendar convention", convention === "purnimanta" ? "Purnimanta" : "Amanta"],
    ["Nakshatra at sunrise", result.sunriseNakshatra.name],
    ["Nakshatra sequence (sunrise to sunrise)", transitionSequence(result.nakshatraTransitions, location, result.date)],
    ["Yoga at sunrise", result.sunriseYoga.name],
    ["Yoga sequence (sunrise to sunrise)", transitionSequence(result.yogaTransitions, location, result.date)],
    ["Karana at sunrise", result.sunriseKarana.name],
    ["Karana sequence (sunrise to sunrise)", transitionSequence(result.karanaTransitions, location, result.date)],
    ["Vikram Samvat (Chaitradi lunar)", result.samvat?.vikram],
    ["Shaka Samvat (Chaitradi lunar)", result.samvat?.shaka],
    ["Chaitradi lunar era", result.samvat?.status === "review" ? `Unavailable: ${result.samvat.reason}` : null],
    ["Rahu Kalam", timeRange(result.rahuKalam, location, result.date)],
    ["Yamaganda", timeRange(result.yamaganda, location, result.date)],
    ["Gulika", timeRange(result.gulika, location, result.date)],
  ];
  return rows.filter(([, value]) => value !== undefined && value !== null && value !== "undefined");
}

function renderRows(container, rows) {
  container.replaceChildren(...rows.map(([label, value]) => {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = String(value);
    const eventField = { Sunrise: "sunrise", Sunset: "sunset", "Moonrise / Chandrodaya": "moonrise", "Moonset / Chandrasta": "moonset" }[label];
    if (eventField) description.dataset.panchangField = eventField;
    item.append(term, description);
    return item;
  }));
}

async function renderFull(root, state, isCurrent = () => true) {
  const input = root.querySelector("[data-panchang-date]");
  const selected = parseDateKey(input?.value) ? input.value : partsDate(new Date(), state.location.timezone);
  if (input) input.value = selected;
  scopeContext(root, state, selected);
  setStatus(root, "Calculating Panchang…", "loading");
  const result = await calculatePanchangDay(selected, state);
  if (!isCurrent()) return;
  if (unsupportedDay(result)) { renderUnsupported(root, result); return; }
  renderCommon(root, result);
  const rows = detailRows(result, state.location, state.convention);
  const additional = new Set(["Masa", "Calendar convention", "Vikram Samvat (Chaitradi lunar)", "Shaka Samvat (Chaitradi lunar)", "Chaitradi lunar era", "Rahu Kalam", "Yamaganda", "Gulika"]);
  renderRows(root.querySelector("[data-panchang-details]"), rows.filter(([label]) => !additional.has(label)));
  renderRows(root.querySelector("[data-panchang-additional]"), rows.filter(([label]) => additional.has(label)));
  const festivals = root.querySelector("[data-panchang-festivals]");
  const rowsByName = new Map(), followButtons = new Map();
  if (!root._festivalListState) {
    let storage;
    try { storage = localStorage; } catch { /* browser blocked storage */ }
    root._festivalListState = {store: festivalList(storage), filtered: false};
  }
  festivals.replaceChildren(...((result.festivals || []).map((festival) => {
    const item = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = festival.name;
    item.append(strong);
    if (festival.description) item.append(` — ${festival.description}`);
    const qualification = document.createElement("small");
    qualification.textContent = " Rule-based observance; verify the applicable regional tradition.";
    item.append(qualification);
    if (festival.source === "local-moonrise-chaturthi" && festival.sourceUrl === SANKASHTI_RULE_SOURCE) {
      const source = document.createElement("a");
      source.href = SANKASHTI_RULE_SOURCE;
      source.textContent = "Traditional rule reference";
      item.append(" ", source);
    }
    try {
      const source = new URL("panchang/", root._siteRoot);
      source.searchParams.set("date", selected);
      const ics = festivalCalendar({ date: selected, title: festival.name, city: state.location.name,
        timezone: state.location.timezone, source: source.href });
      const download = document.createElement("a");
      download.className = "abp-panchang__festival-export";
      download.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
      download.download = `observance-${selected}.ics`;
      download.textContent = "Download calendar event (.ics)";
      download.setAttribute("aria-label", `Download all-day calendar event for ${festival.name}`);
      item.append(download);
      if (state.location.timezone === "Asia/Kolkata" && shiftDateKey(selected, -1) >= localDateKey(new Date(), "Asia/Kolkata")) {
        const previousDay = shiftDateKey(selected, -1);
        const reminder = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = "Add a preparation reminder";
        const note = document.createElement("p");
        note.textContent = `Choose a time on ${previousDay} (India time, IST). Import the file into your calendar to use the reminder. Your calendar app may ignore imported alerts. The site does not send notifications.`;
        const label = document.createElement("label");
        label.textContent = "Reminder time (IST) ";
        const time = document.createElement("input");
        time.type = "time";
        time.value = "18:00";
        label.append(time);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "abp-btn";
        button.textContent = "Download event with reminder (.ics)";
        const status = document.createElement("p");
        status.setAttribute("role", "status");
        button.addEventListener("click", () => {
          status.textContent = "";
          try {
            const contents = festivalCalendar({date: selected, title: festival.name, city: state.location.name,
              timezone: state.location.timezone, source: source.href, reminderTime: time.value});
            const link = document.createElement("a");
            link.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(contents)}`;
            link.download = `observance-reminder-${selected}.ics`;
            reminder.append(link);
            link.click();
            link.remove();
          } catch {
            status.textContent = "Choose a future reminder time for the day before this observance.";
          }
        });
        reminder.append(summary, note, label, button, status);
        item.append(reminder);
      }
    } catch {
      // A malformed export must not hide the observance or the day calculation.
    }
    const follow = document.createElement("button");
    follow.type = "button";
    follow.className = "abp-btn";
    follow.textContent = "Follow observance";
    follow.setAttribute("aria-label", `Follow observance: ${festival.name}`);
    item.append(follow);
    rowsByName.set(festival.name, item);
    followButtons.set(festival.name, follow);
    return item;
  })));
  for (const marker of result.observances || []) {
    if (marker.validation !== "unresolved-regional-rule") continue;
    const item = document.createElement("li");
    item.textContent = marker.name + " — " + marker.description;
    festivals.append(item);
  }
  if (!festivals.children.length) {
    const item = document.createElement("li");
    item.textContent = "No major observance identified in the current ruleset.";
    festivals.append(item);
  }
  const policy = document.createElement("li");
  policy.className = "abp-panchang__policy";
  policy.textContent = FESTIVAL_POLICY_NOTE;
  festivals.append(policy);
  const open = root._festivalShelf?.open;
  root._festivalShelf?.remove();
  root._festivalShelf = connectFestivalList(festivals, rowsByName, followButtons, root._festivalListState);
  root._festivalShelf.open = Boolean(open);
  renderDevotionalLinks(root, result, root._siteRoot);
  replaceOwnCivilDate(root, selected);
}

function clearCalendarObservanceIndex(root) {
  const previous = root.querySelector("[data-calendar-observance-index]");
  if (previous) {
    root._calendarObservanceIndexOpen = previous.open;
    previous.remove();
  }
}

function renderCalendarObservanceIndex(root, monthDays, state) {
  const rows = withRegionalAgendaRows(monthlyObservanceRows(monthDays), monthDays, state.location, monthlyObservanceGroups);
  const index = document.createElement("details");
  index.className = "abp-panchang-calendar__observance-index";
  index.dataset.calendarObservanceIndex = "";
  index.open = Boolean(root._calendarObservanceIndexOpen);
  const summary = document.createElement("summary");
  summary.textContent = `Festivals & observances this month · ${rows.length} dates`;
  const policy = document.createElement("p");
  policy.textContent = `${FESTIVAL_POLICY_NOTE} Tithi markers are astronomical markers, not festival rulings. Published regional references are source-specific civil dates, not calculated observances.`;
  index.append(summary, policy);
  if (monthDays.some((day) => day.error)) {
    const warning = document.createElement("p");
    warning.textContent = "Some dates could not be calculated; this list is incomplete.";
    index.append(warning);
  }
  if (rows.length) {
    const list = document.createElement("ul");
    list.setAttribute("aria-label", "Monthly festivals, astronomical markers, unresolved observance dates and published regional references by date");
    for (const row of rows) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = new URL(`panchang/?date=${row.date}`, root._siteRoot).href;
      link.textContent = longDate(row.date, state.location);
      item.append(link);
      for (const [label, values] of [["Festivals & vratas", row.festivals], ["Astronomical tithi markers", row.markers], ["Unresolved observance dates", row.reviews || []]]) {
        if (!values.length) continue;
        const group = document.createElement("p");
        const title = document.createElement("strong");
        title.textContent = `${label}: `;
        group.append(title, values.join(" · "));
        item.append(group);
      }
      if (row.regionalReferences?.length) {
        const group = document.createElement("p");
        const title = document.createElement("strong");
        title.textContent = "Published regional references: ";
        group.append(title, row.regionalReferences.map(ref => ref.name + " (" + ref.locality + ")").join(" · "));
        item.append(group);
      }
      list.append(item);
    }
    index.append(list);
  } else {
    const empty = document.createElement("p");
    empty.textContent = "No supported festivals or tithi markers identified for the calculated dates.";
    index.append(empty);
  }
  (root.querySelector(".abp-panchang-calendar__weekdays") || root.querySelector("[data-calendar-grid]")).before(index);
}

async function renderCalendar(root, state, isCurrent = () => true) {
  const monthInput = root.querySelector("[data-calendar-month]");
  const yearInput = root.querySelector("[data-calendar-year]");
  const todayKey = partsDate(new Date(), state.location.timezone);
  const now = parseDateKey(todayKey);
  const month = Math.min(12, Math.max(1, Number(monthInput.value) || now.month));
  const year = Math.min(2200, Math.max(1800, Number(yearInput.value) || now.year));
  monthInput.value = month;
  yearInput.value = year;
  const incoming = selectedDateFromURL(), parts = parseDateKey(incoming);
  const selected = parts?.year === year && parts.month === month ? incoming : dateKeyFromParts({ year, month, day: 1 });
  scopeContext(root, state, selected);
  replaceOwnCivilDate(root, selected);
  setStatus(root, "Calculating the monthly Hindu calendar…", "loading");
  const grid = root.querySelector("[data-calendar-grid]");
  clearCalendarObservanceIndex(root);
  const previousRegional = root.querySelector("[data-regional-festival-references]");
  if (previousRegional) {
    root._regionalReferencePanelOpen = previousRegional.open;
    previousRegional.remove();
  }
  grid.replaceChildren();
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const monthDays = await calculatePanchangMonth(year, month, state, (complete, total) => {
    if (isCurrent()) setStatus(root, `Calculating the monthly Hindu calendar… ${complete}/${total}`, "loading");
  });
  if (!isCurrent()) return;
  for (let blank = 0; blank < first.getUTCDay(); blank += 1) {
    const spacer = document.createElement("span");
    spacer.className = "abp-panchang-calendar__blank";
    spacer.setAttribute("aria-hidden", "true");
    grid.append(spacer);
  }
  for (const result of monthDays) {
    const value = result.date;
    const day = parseDateKey(value).day;
    if (!result.error) {
      const link = document.createElement("a");
      link.className = "abp-panchang-calendar__day";
      if (value === todayKey) link.classList.add("is-today");
      link.href = new URL(`panchang/?date=${value}`, root._siteRoot).href;
      const number = document.createElement("b");
      number.textContent = day;
      const tithi = document.createElement("span");
      tithi.textContent = `${result.paksha} ${result.sunriseTithi.name} · At sunrise`;
      link.append(number, tithi);
      const { festivals, markers } = monthlyObservanceGroups(result);
      const reviews = (result.observances || []).filter(item => item.validation === "unresolved-regional-rule").map(item => item.name);
      for (const [names, className, attribute] of [
        [festivals, "abp-panchang-calendar__festival", "data-calendar-festival"],
        [markers, "abp-panchang-calendar__astronomical-marker", "data-calendar-tithi-marker"],
        [reviews, "abp-panchang-calendar__astronomical-marker", "data-calendar-review-marker"],
      ]) {
        for (const name of names) {
          const marker = document.createElement("small");
          marker.className = className;
          marker.setAttribute(attribute, "");
          marker.textContent = name;
          link.append(marker);
        }
      }
      const references = localRegionalReferences(value, state.location, result, [...festivals, ...markers]);
      for (const row of references) {
        const marker = document.createElement("small");
        marker.className = "abp-panchang-calendar__regional-reference";
        marker.dataset.regionalReferenceMarker = "";
        marker.textContent = "Regional reference: " + row.name;
        link.append(marker);
      }
      const firstNakshatra = result.sunriseNakshatra.name;
      for (const segment of result.tithis) {
        const transition = document.createElement("small");
        transition.className = "abp-panchang-calendar__transition";
        transition.textContent = `${segment.name}: ${segment.presentAtSunrise ? "until" : `from ${shortTime(segment.start, state.location, value)}; ends`} ${shortTime(segment.end, state.location, value)}${segment.skippedAtSunrise ? " · Kshaya" : ""}${segment.repeatedAtSunrise ? " · Vriddhi" : ""}`;
        link.append(transition);
      }
      link.setAttribute("aria-label", `${longDate(value, state.location)}: ${result.sunriseTithi.name} at sunrise; ${firstNakshatra} Nakshatra${festivals.length ? `; Festivals and vratas: ${festivals.join(", ")}` : ""}${markers.length ? `; Astronomical tithi markers: ${markers.join(", ")}` : ""}${reviews.length ? `; Unresolved observance dates: ${reviews.join(", ")}` : ""}${references.length ? `; Published regional references: ${references.map(row => row.name + " (" + row.locality + ")").join(", ")}` : ""}`);
      const card = document.createElement("div");
      card.className = "abp-panchang-calendar__card";
      card.append(link);
      const detail = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Timings & Muhurtas";
      summary.setAttribute("aria-label", `Timings and Muhurtas for ${longDate(value, state.location)}`);
      const timing = document.createElement("dl");
      renderRows(timing, detailRows(result, state.location, state.convention));
      const timeline = document.createElement("ol");
      timeline.dataset.panchangTithis = "";
      const heading = document.createElement("h2");
      heading.textContent = "SHUBH MUHURTA";
      const muhurtas = document.createElement("dl");
      muhurtas.dataset.panchangMuhurtas = "";
      detail.append(summary, timing, timeline, heading, muhurtas);
      card.append(detail);
      renderTimingSections(card, result, state.location);
      grid.append(card);
    } else {
      const unsupported = unsupportedDay(result);
      const skipped = result.state === "nonexistent-civil-date";
      const unavailable = document.createElement(unsupported ? "a" : "div");
      unavailable.className = "abp-panchang-calendar__day is-unavailable";
      unavailable.setAttribute("lang", "en");
      unavailable.setAttribute("aria-label", `${longDate(value, state.location)} unavailable: ${result.warnings.join(" ")}`);
      const number = document.createElement("b");
      number.textContent = String(day);
      const note = document.createElement("small");
      note.textContent = unsupported ? "Sunrise-based calendar unavailable" : skipped ? "Civil date does not exist" : "Calculation failed";
      if (skipped) unavailable.dataset.panchangSkippedDay = "";
      unavailable.append(number, note);
      if (unsupported) {
        // Open the day to see civil Sun/Moon events without crowding the
        // seven-column calendar or inventing a ritual-day convention.
        unavailable.dataset.panchangPolarDay = "";
        unavailable.href = new URL(`panchang/?date=${value}`, root._siteRoot).href;
      } else unavailable.setAttribute("role", "group");
      grid.append(unavailable);
    }
  }
  renderCalendarObservanceIndex(root, monthDays, state);
  const regionalPanel = renderRegionalReferencePanel(document, year, month, state.location);
  if (regionalPanel) {
    regionalPanel.open = Boolean(root._regionalReferencePanelOpen);
    (root.querySelector(".abp-panchang-calendar__weekdays") || grid).before(regionalPanel);
  }
  const monthLabel = new Intl.DateTimeFormat("en-IN", {month: "long", year: "numeric"}).format(first);
  const unsupported = monthDays.filter(unsupportedDay).length;
  const skipped = monthDays.filter(day => day.state === "nonexistent-civil-date").length;
  const failed = monthDays.filter(day => day.error && !unsupportedDay(day) && day.state !== "nonexistent-civil-date").length;
  const calculated = monthDays.length - unsupported - failed - skipped;
  if (unsupported || failed || skipped) {
    const skippedNote = skipped ? `; ${skipped} nonexistent local civil date${skipped === 1 ? "" : "s"}` : "";
    setStatus(root, `${monthLabel}: ${calculated}/${monthDays.length} dates calculated; ${unsupported} sunrise-based dates unavailable; ${failed} calculation errors${skippedNote}. Calendar incomplete for ${state.location.name}.`, calculated ? "partial" : unsupported || skipped ? "unsupported" : "error");
  } else setStatus(root, `${monthLabel} calculated for ${state.location.name}.`);
}

function converterOutput(root, rows) {
  const output = root.querySelector("[data-converter-output]");
  output.querySelector("[data-converter-matches]").replaceChildren();
  output.hidden = false;
  renderRows(output.querySelector("dl"), rows);
}

async function convertGregorian(root, state, current = () => true) {
  const input = root.querySelector("[data-convert-gregorian]");
  if (!parseDateKey(input.value)) {
    input.setCustomValidity("Choose a valid Gregorian date.");
    input.reportValidity();
    return;
  }
  input.setCustomValidity("");
  setStatus(root, "Converting Gregorian date…", "loading");
  const result = await calculatePanchangDay(input.value, state);
  if (!current()) return;
  if (unsupportedDay(result)) { renderUnsupported(root, result); return; }
  converterOutput(root, detailRows(result, state.location, state.convention).filter(([label]) => ["Gregorian date", "Vara / Weekday", "Tithi at sunrise", "Tithi sequence (sunrise to sunrise)", "Paksha", "Masa", "Calendar convention", "Nakshatra at sunrise", "Nakshatra sequence (sunrise to sunrise)", "Vikram Samvat (Chaitradi lunar)", "Shaka Samvat (Chaitradi lunar)", "Chaitradi lunar era"].includes(label)));
  setStatus(root, result.samvat?.status === "review" ? "Astronomical date calculated; Chaitradi lunar era requires review." : "Date conversion complete.", result.samvat?.status === "review" ? "partial" : undefined);
}

async function convertHindu(root, state, current = () => true) {
  const year = Number(root.querySelector("[data-hindu-year]").value);
  const month = Number(root.querySelector("[data-hindu-month]").value);
  const paksha = root.querySelector("[data-hindu-paksha]").value;
  const day = Number(root.querySelector("[data-hindu-tithi]").value);
  const adhika = root.querySelector("[data-hindu-adhika]").checked;
  if (!Number.isInteger(year) || year < 1500 || year > 3000 || !Number.isInteger(month) || month < 0 || month > 11 || !Number.isInteger(day) || day < 1 || day > 15) {
    setStatus(root, "Enter a valid Vikram Samvat year, month and Tithi (1–15).", "error");
    return;
  }
  const wantedTithi = paksha === "Krishna" ? day + 14 : day - 1;
  const expectedGregorianYear = year - 57;
  const center = new Date(Date.UTC(expectedGregorianYear, 3, 1 + Math.round(month * 29.53), 12));
  const centerKey = dateKeyFromParts({ year: center.getUTCFullYear(), month: center.getUTCMonth() + 1, day: center.getUTCDate() });
  const start = shiftDateKey(centerKey, -110);
  const matches = [];
  let checked = 0;
  let unavailableDates = 0;
  let skippedDates = 0;
  let eraHeldDates = 0;
  setStatus(root, "Searching possible Gregorian dates…", "loading");
  const output = root.querySelector("[data-converter-output]");
  output.hidden = true;
  output.querySelector("dl").replaceChildren();
  output.querySelector("[data-converter-matches]").replaceChildren();
  for (let index = 0; index <= 220; index += 1) {
    const value = shiftDateKey(start, index);
    let result;
    try { result = await calculatePanchangDay(value, state); }
    catch (error) {
      if (!error.message.startsWith("Civil date does not exist: ")) throw error;
      if (!current()) return;
      skippedDates += 1; checked += 1;
      if (checked % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      continue;
    }
    if (!current()) return;
    if (unsupportedDay(result)) { unavailableDates += 1; checked += 1; if (checked % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0)); continue; }
    if (result.samvat?.status === "review") { eraHeldDates += 1; checked += 1; if (checked % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0)); continue; }
    if (result.samvat?.vikram === year && result.masa.index === month && result.paksha === paksha && result.sunriseTithi.index === wantedTithi && result.masa.isAdhika === adhika) {
      matches.push({ value, result });
    }
    checked += 1;
    if (checked % 20 === 0) {
      setStatus(root, `Searching possible Gregorian dates… ${checked} days checked`, "loading");
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  output.hidden = false;
  const list = output.querySelector("[data-converter-matches]");
  output.querySelector("dl").replaceChildren();
  list.replaceChildren();
  if (!matches.length) {
    const item = document.createElement("li");
    item.textContent = unavailableDates || skippedDates || eraHeldDates ? "No match in the calculated subset; some dates were unavailable or nonexistent, so the search is incomplete." : "No matching civil date was found in the supported search window. Check the convention, month and Adhika setting.";
    list.append(item);
  } else {
    for (const match of matches) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = new URL(`panchang/?date=${match.value}`, root._siteRoot).href;
      link.textContent = longDate(match.value, state.location);
      item.append(link, ` — ${match.result.sunriseTithi.name}, ${match.result.paksha} ${match.result.masa.name}`);
      list.append(item);
    }
  }
  if (unavailableDates || skippedDates || eraHeldDates) setStatus(root, `${matches.length} matches in calculated dates; ${unavailableDates} sunrise-based dates unavailable${skippedDates ? `; ${skippedDates} nonexistent local civil dates` : ""}${eraHeldDates ? `; ${eraHeldDates} Chaitradi lunar-era dates require review` : ""}. Search incomplete.`, "partial");
  else setStatus(root, matches.length === 1 ? "One matching date found." : `${matches.length} possible matching dates found. Hindu dates can be ambiguous across conventions and locations.`);
}

function setupCityComparison(root) {
  const panel = root.querySelector("[data-panchang-compare]");
  if (!panel) return () => {};
  const form = panel.querySelector("form");
  const selects = [...form.querySelectorAll("[data-compare-city]")];
  const status = panel.querySelector("[data-compare-status]");
  const results = panel.querySelector("[data-compare-results]");
  const input = root.querySelector("[data-panchang-date]");
  const cities = new Map(INDIAN_CITIES.map((city) => [city.id, city]));
  let token = 0;
  for (const select of selects) {
    for (const city of cities.values()) {
      const option = document.createElement("option");
      option.value = city.id;
      option.textContent = city.name;
      select.append(option);
    }
  }
  selects[0].value = cities.has(root._panchangSettings.location.id) ? root._panchangSettings.location.id : "delhi";
  selects[1].value = selects[0].value === "mumbai" ? "delhi" : "mumbai";
  const reset = () => {
    token += 1;
    results.replaceChildren();
    status.textContent = "";
  };
  form.addEventListener("change", reset);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    reset();
    const run = token;
    const date = input.value;
    const locations = selects.map((select) => cities.get(select.value));
    if (!parseDateKey(date) || !locations.every(Boolean)) {
      status.textContent = "Choose a valid date and two cities.";
      return;
    }
    if (locations[0] === locations[1]) {
      status.textContent = "Choose two different cities.";
      return;
    }
    const active = () => root.isConnected && token === run && input.value === date;
    status.textContent = "Calculating both locations…";
    try {
      const days = await Promise.all(locations.map((location) =>
        calculatePanchangDay(date, { ...root._panchangSettings, location: { ...location } })));
      if (!active()) return;
      results.replaceChildren(...days.map((day, index) => {
        const city = locations[index];
        const article = document.createElement("article");
        const heading = document.createElement("h3");
        heading.textContent = city.name;
        const list = document.createElement("dl");
        const muhurta = day.abhijitMuhurta;
        if (unsupportedDay(day)) {
          renderRows(list, civilRows(day));
          const note = document.createElement("p");
          note.textContent = unsupportedMessage;
          note.lang = "en";
          article.append(heading, note, list);
          return article;
        }
        for (const [label, value] of [
          ["Sunrise", formatTime(day.sunrise, city, date)],
          ["Tithi at sunrise", `${day.paksha} ${day.sunriseTithi.name}`],
          ["Abhijit Muhurta", muhurta ? timeRange(muhurta, city, date) : "Not available"],
        ]) {
          const term = document.createElement("dt");
          term.textContent = label;
          const description = document.createElement("dd");
          description.textContent = value;
          list.append(term, description);
        }
        article.append(heading, list);
        return article;
      }));
      status.textContent = `Comparison for ${longDate(date, locations[0])} (IST).`;
    } catch {
      if (active()) status.textContent = "Could not compare these cities. Please try again.";
    }
  });
  panel.hidden = false;
  return reset;
}

function setupFullNavigation(root, refresh) {
  const input = root.querySelector("[data-panchang-date]");
  // Preserve a valid user selection made while this module was loading. An
  // untouched control still follows the explicit URL or the selected city's today.
  if (input.value === input.defaultValue || !parseDateKey(input.value)) {
    input.value = selectedDateFromURL() || partsDate(new Date(), root._panchangSettings.location.timezone);
  }
  input.addEventListener("change", refresh);
  root.querySelectorAll("[data-date-shift]").forEach((button) => button.addEventListener("click", () => {
    const current = parseDateKey(input.value) ? input.value : partsDate(new Date(), root._panchangSettings.location.timezone);
    input.value = shiftDateKey(current, Number(button.dataset.dateShift));
    refresh();
  }));
  root.querySelector("[data-date-today]")?.addEventListener("click", () => {
    input.value = partsDate(new Date(), root._panchangSettings.location.timezone);
    refresh();
  });
}

function setupCalendarNavigation(root, refresh) {
  const month = root.querySelector("[data-calendar-month]");
  const year = root.querySelector("[data-calendar-year]");
  const initial = parseDateKey(selectedDateFromURL()) || localDateParts(new Date(), root._panchangSettings.location.timezone);
  month.value = initial.month;
  year.value = initial.year;
  const shift = (amount) => {
    const date = new Date(Date.UTC(Number(year.value), Number(month.value) - 1 + amount, 1));
    month.value = date.getUTCMonth() + 1;
    year.value = date.getUTCFullYear();
    refresh();
  };
  root.querySelector("[data-month-prev]")?.addEventListener("click", () => shift(-1));
  root.querySelector("[data-month-next]")?.addEventListener("click", () => shift(1));
  root.querySelector("[data-month-today]")?.addEventListener("click", () => {
    if (!root.isConnected || !ownsPanchangRoute(root)) return;
    const today = new Date();
    const now = localDateParts(today, root._panchangSettings.location.timezone);
    replaceOwnCivilDate(root, partsDate(today, root._panchangSettings.location.timezone));
    month.value = now.month;
    year.value = now.year;
    refresh();
  });
  month.addEventListener("change", refresh);
  year.addEventListener("change", refresh);
  // Keep the server-rendered controls disabled until their initial values and
  // change handlers are installed. An early edit must not race initialization.
  for (const control of [month, year, root.querySelector("[data-month-prev]"),
    root.querySelector("[data-month-next]"), root.querySelector("[data-month-today]")]) {
    if (control) control.disabled = false;
  }
}

function setupConverter(root, state) {
  const today = partsDate(new Date(), state.location.timezone);
  const date = root.querySelector("[data-convert-gregorian]");
  date.value = selectedDateFromURL() || today;
  scopeContext(root, state, date.value);
  date.addEventListener("change", () => scopeContext(root, state, date.value));
  const modeButtons = root.querySelectorAll("[name=abp-converter-mode]");
  const updateMode = (event) => {
    const mode = root.querySelector("[name=abp-converter-mode]:checked").value;
    root.querySelector("[data-converter-gregorian-form]").hidden = mode !== "gregorian";
    root.querySelector("[data-converter-hindu-form]").hidden = mode !== "hindu";
    root.querySelector("[data-converter-output]").hidden = true;
    if (event) {
      root._converterGeneration = (root._converterGeneration || 0) + 1;
      setStatus(root, "Choose a date to convert.");
    }
  };
  modeButtons.forEach((button) => button.addEventListener("change", updateMode));
  const convert = (operation) => {
    const run = root._converterGeneration = (root._converterGeneration || 0) + 1;
    const current = () => root.isConnected && run === root._converterGeneration;
    operation(root, { ...state, location: { ...state.location } }, current).catch((error) => {
      if (current()) fail(root, error, () => convert(operation));
    });
  };
  root.querySelector("[data-convert-gregorian-button]").addEventListener("click", () => convert(convertGregorian));
  root.querySelector("[data-convert-hindu-button]").addEventListener("click", () => convert(convertHindu));
  updateMode();
}

function fail(root, error, retryCalculation) {
  clearCalendarObservanceIndex(root);
  console.error("Panchang calculation failed", error);
  root.querySelectorAll("[data-panchang-field]").forEach((element) => { element.textContent = "Not available"; });
  root.querySelectorAll("[data-panchang-tithis], [data-panchang-muhurtas], [data-panchang-details], [data-panchang-additional], [data-calendar-grid]").forEach((element) => element.replaceChildren());
  root.querySelector("[data-panchang-festivals]")?.replaceChildren();
  const devotional = root.querySelector("[data-panchang-devotional]");
  if (devotional) devotional.hidden = true;
  root._festivalShelf?.remove();
  root._festivalShelf = null;
  const output = root.querySelector("[data-converter-output]");
  if (output) output.hidden = true;
  // Worker preserves the exact error message across the async boundary.
  // A skipped civil date is deterministic: never invite a pointless retry.
  if (error.message.startsWith("Civil date does not exist: ")) {
    setStatus(root, error.message, "unsupported");
    return;
  }
  setStatus(root, "Panchanga calculation could not be loaded.", "error");
  const status = root.querySelector("[data-panchang-status]");
  if (!status) return;
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "abp-btn";
  retry.textContent = "Retry calculation";
  retry.addEventListener("click", () => {
    if (!root.isConnected) return;
    const ownedFocus = document.activeElement === retry;
    retry.disabled = true;
    retryCalculation();
    if (ownedFocus) {
      status.tabIndex = -1;
      status.focus({ preventScroll: true });
    }
  }, { once: true });
  status.append(" ", retry);
}

export function initializePanchang(root, { siteRoot }) {
  if (root.dataset.panchangReady === "ready") return;
  root.dataset.panchangReady = "ready";
  root._panchangSettings = loadSettings();
  root._siteRoot = siteRoot;
  const view = root.dataset.panchangView;
  let generation = 0;
  const clearComparison = view === "full" ? setupCityComparison(root) : () => {};
  const refresh = async () => {
    if (!root.isConnected || !ownsPanchangRoute(root)) return;
    clearComparison();
    const run = ++generation;
    try {
      const state = { ...root._panchangSettings, location: { ...root._panchangSettings.location } };
      const current = () => root.isConnected && run === generation && ownsPanchangRoute(root);
      if (view === "summary") await renderSummary(root, state, current);
      if (view === "full") await renderFull(root, state, current);
      if (view === "calendar") await renderCalendar(root, state, current);
      if (view === "converter") {
        scopeContext(root, state, root.querySelector("[data-convert-gregorian]").value);
        root._converterGeneration = (root._converterGeneration || 0) + 1;
        root.querySelector("[data-converter-output]").hidden = true;
        setStatus(root, "Location updated. Convert to update results.");
      }
      if (run !== generation) return;
    } catch (error) {
      if (root.isConnected && run === generation && ownsPanchangRoute(root)) fail(root, error, refresh);
    }
  };
  populateLocationControl(root, root._panchangSettings, refresh);
  const unsubscribe = subscribeSettings((next) => {
    if (!root.isConnected || settingsEqual(root._panchangSettings, next)) return;
    Object.assign(root._panchangSettings, next);
    root._locationControls.cancel();
    root._locationControls.show(next.location);
    for (const key of ["latitude", "longitude", "altitude"]) root.querySelector(`[data-location-${key}]`).value = key === "altitude" && next.location.altitudeKnown === false ? "" : next.location[key];
    for (const [selector, value] of [["[data-panchang-location]", next.location.name], ["[data-panchang-timezone]", next.location.timezone], ["[data-panchang-convention]", next.convention]]) {
      const control = root.querySelector(selector);
      if (control) { control.value = value; control.setCustomValidity(""); }
    }
    clearPanchangCache();
    refresh();
  });
  const observer = new MutationObserver(() => {
    if (root.isConnected) return;
    generation += 1;
    unsubscribe();
    root._locationControls.dispose();
    observer.disconnect();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  if (view === "full") setupFullNavigation(root, refresh);
  if (view === "calendar") setupCalendarNavigation(root, refresh);
  if (view === "converter") {
    setupConverter(root, root._panchangSettings);
    setStatus(root, "Choose a date to convert.");
  } else refresh();
  if (view === "summary") {
    let shownDate = localDateKey(new Date(), root._panchangSettings.location.timezone);
    const checkToday = () => {
      if (!root.isConnected) return;
      const today = localDateKey(new Date(), root._panchangSettings.location.timezone);
      if (today !== shownDate) { shownDate = today; refresh(); }
      setTimeout(checkToday, 60000);
    };
    setTimeout(checkToday, 60000);
    const accordion = root.closest("details");
    if (accordion) {
      const summary = accordion.querySelector("summary");
      const updateExpanded = () => summary.setAttribute("aria-expanded", String(accordion.open));
      accordion.addEventListener("toggle", updateExpanded);
      updateExpanded();
    }
  }
}
