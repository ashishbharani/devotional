import { parseDateKey, shiftDateKey } from "./date-time.mjs";

const text = (value) => value
  .replace(/\\/g, "\\\\")
  .replace(/\r\n|\r|\n/g, "\\n")
  .replace(/;/g, "\\;")
  .replace(/,/g, "\\,");

function fold(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let segment = "", bytes = 0;
  for (const character of line) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) {
      parts.push(segment);
      segment = " ";
      bytes = 1;
    }
    segment += character;
    bytes += length;
  }
  return [...parts, segment].join("\r\n");
}

export function festivalCalendar({ date, title, city, timezone, source, reminderTime, generatedAt = new Date() }) {
  const fields = [title, city, timezone];
  if (!parseDateKey(date) || fields.some((value) => typeof value !== "string" || !value.trim() || value.length > 160
       || /[\u0000-\u001f\u007f]/u.test(value))) throw new TypeError("Invalid festival calendar event");
  const url = new URL(source);
  if (!["https:", "http:"].includes(url.protocol)) throw new TypeError("Invalid Panchang link");
  const dateDigits = (value) => value.replace(/-/g, "");
  const uid = [dateDigits(date), title, city, timezone].map(encodeURIComponent).join(".") + "@divinehinducosmos";
  const description = `Rule-based observance for ${city} (${timezone}). Confirm dates for your region and tradition. No ritual time is included.\nPanchang: ${url.href}`;
  const alarm = [];
  if (reminderTime !== undefined) {
    if (timezone !== "Asia/Kolkata" || typeof reminderTime !== "string" ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) throw new TypeError("Invalid preparation reminder");
    const when = new Date(`${shiftDateKey(date, -1)}T${reminderTime}:00+05:30`);
    if (!Number.isFinite(when.getTime()) || when <= generatedAt) throw new RangeError("Preparation reminder must be in the future");
    alarm.push("BEGIN:VALARM", "ACTION:DISPLAY",
      `TRIGGER;VALUE=DATE-TIME:${when.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
      `DESCRIPTION:${text("Prepare for " + title)}`, "END:VALARM");
  }
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Divine Hindu Cosmos//Panchang//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${generatedAt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART;VALUE=DATE:${dateDigits(date)}`,
    `DTEND;VALUE=DATE:${dateDigits(shiftDateKey(date, 1))}`,
    `SUMMARY:${text(title)}`,
    `DESCRIPTION:${text(description)}`,
    "TRANSP:TRANSPARENT", ...alarm, "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
