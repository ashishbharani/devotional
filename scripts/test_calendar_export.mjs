import assert from "node:assert/strict";
import { festivalCalendar } from "../docs/assets/panchang/calendar-export.mjs";

const entry = {
  title: "दीपावली; Deepavali, a local observance",
  date: "2026-12-31",
  city: "New Delhi",
  timezone: "Asia/Kolkata",
  source: "https://ashishbharani.github.io/devotional/panchang/?date=2026-12-31",
  generatedAt: new Date("2026-12-15T06:00:00Z"),
};
const event = festivalCalendar(entry);
for (const line of event.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
const unfolded = event.replace(/\r\n /g, "");
assert.match(unfolded, /\r\nDTSTAMP:20261215T060000Z\r\n/);
assert.match(unfolded, /\r\nDTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n/);
assert.match(unfolded, /दीपावली\\; Deepavali\\, a local observance/u);
assert.ok(unfolded.includes("No ritual time is included.\\n"));
assert.ok(unfolded.includes(entry.source));
assert.ok(!event.includes("VALARM"));
const uid = (content) => content.replace(/\r\n /g, "").split("\r\n").find((line) => line.startsWith("UID:"));
assert.equal(uid(event), uid(festivalCalendar({...entry, generatedAt: new Date("2026-12-16")})));
assert.notEqual(uid(event), uid(festivalCalendar({...entry, city: "Mumbai"})));
for (const patch of [{title:"A\r\nBEGIN:VEVENT"}, {date:"2026-02-29"}, {source:"javascript:alert(1)"}]) {
  assert.throws(() => festivalCalendar({...entry,...patch}), TypeError);
}
const reminder = festivalCalendar({...entry, reminderTime: "18:30"}).replace(/\r\n /g, "");
assert.match(reminder, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER;VALUE=DATE-TIME:20261230T130000Z\r\n/);
assert.match(reminder, /DESCRIPTION:Prepare for /);
assert.equal(uid(reminder), uid(event));
for (const value of ["", "24:00", "12:99", "18:00\r\nACTION:EMAIL"]) {
  assert.throws(() => festivalCalendar({...entry, reminderTime: value}), TypeError);
}
assert.throws(() => festivalCalendar({...entry, reminderTime: "18:30", timezone: "Europe/London"}), TypeError);
assert.throws(() => festivalCalendar({...entry, reminderTime: "18:30", generatedAt: new Date("2026-12-31")}), RangeError);
console.log("Calendar export: date rollover, UTF-8 folding, escaping, stable UID and validation passed.");
