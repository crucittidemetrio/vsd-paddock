/**
 * Name to show for a VSD driver on the pages covered by the full-name opt-in.
 * The server sends public_name only for drivers who opted in. display_name
 * stays the identifier used to match results and penalties: never replace it.
 */
export function publicName(driver) {
  return driver?.public_name || driver?.display_name || '';
}
