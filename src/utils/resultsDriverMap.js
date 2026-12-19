// Lookup used by RaceResultsSection to resolve VSD rows (public name,
// EX VSD badge). race-results-list returns driver_id as the driver_code
// ("VSD005", #467); older payloads carried the internal UUID (#447).
// Index every driver under all its keys so either shape resolves.
export function buildResultsDriverMap(drivers) {
  const map = {};
  (drivers || []).forEach((d) => {
    if (!d) return;
    if (d.id) map[d.id] = d;
    if (d.driver_id) map[d.driver_id] = d;
    if (d.driver_code) map[d.driver_code] = d;
  });
  return map;
}
