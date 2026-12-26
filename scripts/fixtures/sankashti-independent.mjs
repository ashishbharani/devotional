// Independent published civil dates (retrieved 2026-12-26). Do not import these
// fixtures into production. Only the ordinary unique-moonrise rule is accepted;
// source dates for unresolved exceptions are not asserted as universal.
const delhi = year => `https://www.drikpanchang.com/vrats/sankashti-chaturthi-dates.html?geoname-id=1261481&year=${year}`;
export const SANKASHTI_DATES = [
  ...["2026-12-26", "2027-01-25", "2027-03-25", "2027-04-24", "2027-06-22", "2027-07-22",
    "2027-08-20", "2027-09-19", "2027-10-18", "2027-11-17", "2027-12-16"]
    .map(date => ({date, city: "delhi", source: delhi(date.slice(0,4))})),
  {date:"2027-03-25",city:"mumbai",source:"https://www.drikpanchang.com/vrats/sankashti-chaturthi-dates.html?geoname-id=1275339&year=2027"},
  {date:"2027-06-22",city:"chennai",source:"https://www.drikpanchang.com/vrats/sankashti-chaturthi-dates.html?geoname-id=1264527&year=2027"},
  {date:"2027-06-22",city:"pune",source:"https://www.drikpanchang.com/vrats/sankashti-chaturthi-dates.html?geoname-id=1259229&year=2027"},
];
export const SANKASHTI_RULE_SOURCE = "https://www.kamakoti.org/kamakoti/dharmasindhu/bookview.php?chapnum=5";
export const SANKASHTI_UNRESOLVED = [
  {dates:["2027-02-23","2027-02-24"], city:"delhi", reason:"No local moonrise", source:delhi(2027)},
  {dates:["2027-05-23","2027-05-24"], city:"delhi", reason:"two local moonrises", source:delhi(2027), alternativeRuleSource:SANKASHTI_RULE_SOURCE},
];
