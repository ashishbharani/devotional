const TITHI_MARKERS = new Map([
  [10, "Ekadashi Tithi"],
  [14, "Purnima Tithi"],
  [25, "Ekadashi Tithi"],
  [29, "Amavasya Tithi"],
]);

export const FESTIVAL_POLICY_NOTE = "Festival dates are rule-based and can vary by sampradaya, region and local observance convention.";

export const SANKASHTI_RULE_SOURCE = "https://www.kamakoti.org/kamakoti/dharmasindhu/bookview.php?chapnum=5";
export const SANKASHTI_REVIEW_MARKER = "Sankashti date requires regional review";

// Keep the rule isolated from unrelated observances and avoid treating the
// bundled sunrise-based Sankashti label as a local moonrise ruling.
export const isSankashti = festival => festival?.name === "Sankashti Chaturthi";

export function applyFestivalRules(rawFestivals, sunriseTithi, sankashti) {
  const festivals = (Array.isArray(rawFestivals) ? rawFestivals : [])
    // Multi-day package spans remain excluded. Their day-numbering has not
    // been independently validated against this site's sunrise-day model.
    .filter((festival) => festival?.type !== "span" && festival?.name && !isSankashti(festival))
    .map((festival) => ({
      ...festival,
      source: "bundled-rule-engine",
      validation: "rule-based-regional-review-advised",
    }));
  const observances = [];
  const marker = TITHI_MARKERS.get(sunriseTithi);
  if (marker) {
    observances.push({
      name: marker,
      source: "sunrise-tithi",
      validation: "astronomical-marker-not-a-festival-ruling",
    });
  }
  if (sankashti?.status === "confirmed") {
    festivals.push({
      name: "Sankashti Chaturthi",
      type: "point",
      source: "local-moonrise-chaturthi",
      sourceUrl: SANKASHTI_RULE_SOURCE,
      validation: "unique-local-moonrise-regional-review-advised",
      description: "Krishna Chaturthi prevails at the sole eligible local moonrise in this tithi.",
    });
  } else if (sankashti?.status === "review") {
    // This is a non-ritual review marker, never an event with export/follow controls.
    observances.push({name: SANKASHTI_REVIEW_MARKER, source: "local-moonrise-chaturthi",
      validation: "unresolved-regional-rule", description: sankashti.reason});
  }
  const seen = new Set();
  return {
    festivals: festivals.filter((item) => !seen.has(item.name) && seen.add(item.name)),
    observances: observances.filter((item) => !seen.has(item.name) && seen.add(item.name)),
  };
}

export function observanceNames(day) {
  return [...(day.festivals || []), ...(day.observances || []).filter(item => item.validation !== "unresolved-regional-rule")].map((item) => item.name);
}
