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

// EX VSD badge only for races held after the driver left the team: a race
// run in VSD colours stays a VSD result. Same-day races count as VSD.
// Without a removal date or race date, fall back to the current status.
export function isExVsdAtRace(driver, raceDate) {
  if (!driver?.is_ex_vsd) return false;
  const left = driver.removed_at ? String(driver.removed_at).slice(0, 10) : '';
  const day = raceDate ? String(raceDate).slice(0, 10) : '';
  if (!left || !day) return true;
  return day > left;
}
