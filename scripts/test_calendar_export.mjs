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
console.log("Calendar export: date rollover, UTF-8 folding, escaping, stable UID and validation passed.");
