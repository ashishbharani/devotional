// SPDX-License-Identifier: AGPL-3.0-or-later
import { loadEphemerisEngine, calculateEphemeris } from "./ephemeris-engine.mjs";
import { calculateMonth, findMonthEvents } from "./monthly.mjs";
let enginePromise;
// Each worker has one isolated WASM instance. Jobs run serially.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      enginePromise ||= loadEphemerisEngine().catch((error) => { enginePromise = null; throw error; });
      const engine = await enginePromise;
      // The direct calculator document may warm this same worker before the
      // UI is initialized. Do not calculate or emit results until an actual job.
      if (data.type === "warmup") return;
      let result;
      if (data.type === "month") {
        result = calculateMonth(engine, data.request, (done, total) => self.postMessage({ id: data.id, progress: `${done}/${total} days` }));
        result.eventsUnavailable = data.request.events && (result.unavailable.length > 0 || (data.request.year === 2399 && data.request.month === 12));
        result.eventsUnavailableReason = result.unavailable.length ? "Event scan withheld because one or more daily samples are unavailable." : "Event search is unavailable for December 2399; validated daily samples remain available.";
        result.events = [];
        if (data.request.events && !result.eventsUnavailable) {
          try { result.events = findMonthEvents(engine, data.request); }
          catch (error) {
            if (!["CIVIL_GAP", "CIVIL_FOLD", "UTC_RANGE"].includes(error.code) &&
                !(error.code === "SWISS_FALLBACK" && error.instantUTC?.startsWith("1800-01-01"))) throw error;
            result.eventsUnavailable = true;
            result.eventsUnavailableReason = "Event scan withheld: " + error.message;
          }
        }
      } else result = calculateEphemeris(engine, data.request);
      self.postMessage({ id: data.id, result });
    } catch (error) { self.postMessage({ id: data.id, error: error.message || "Ephemeris engine unavailable. Please reload or try again." }); }
  });
};
