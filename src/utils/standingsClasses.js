/**
 * Short label for an imported class name: "LMGT3 - LMGT3" and "LMP2 ELMS - LMP2"
 * become "LMGT3" and "LMP2". Names whose two halves differ in meaning, such as
 * "Porsche Cup - AM" or "PRO/AM - LMGT3", are kept whole.
 * Display only: lookups and saved data keep the raw name.
 */
export function classLabel(name) {
  const raw = String(name ?? '');
  const parts = raw.split(' - ');
  if (parts.length !== 2) return raw;
  const [group, cls] = parts;
  return group === cls || group.startsWith(`${cls} `) ? cls : raw;
}

/**
 * Class a standings view opens on when the user has not picked one.
 * A finished championship opens on its largest class with a points scorer, so a
 * class without a title is never the first thing shown. Tab order is unchanged.
 */
export function defaultClass(classes, isConcluded) {
  if (!isConcluded) return classes[0];
  const scored = classes.filter(c => c.standings.some(s => s.total_points > 0));
  return [...scored].sort((a, b) => b.standings.length - a.standings.length)[0] || classes[0];
}

const SERVER_SUFFIX = / · Server \S+$/;

/** Category of a class name, without the server suffix of split championships. */
export function categoryName(name) {
  return String(name ?? '').replace(SERVER_SUFFIX, '');
}

/** True when standings are split by server ("LMGT3 GOLD · Server A"). */
export function isServerSplit(classes) {
  return (classes || []).some(c => SERVER_SUFFIX.test(c.class_name));
}

// Same tie-break as standings-by-championship: points, wins, second places,
// position in the last round.
function compareStandings(a, b) {
  return (b.total_points || 0) - (a.total_points || 0)
    || (b.wins || 0) - (a.wins || 0)
    || (b.seconds || 0) - (a.seconds || 0)
    || (a.last_round_pos || 999) - (b.last_round_pos || 999);
}

/**
 * One table per category across servers. Rows keep their points, gain the
 * server letter and are ranked again. Points come from separate fields.
 */
export function mergeServerClasses(classes) {
  const byCategory = new Map();
  (classes || []).forEach((c) => {
    const category = categoryName(c.class_name);
    const server = (/ · Server (\S+)$/.exec(c.class_name) || [])[1] || '';
    if (!byCategory.has(category)) byCategory.set(category, []);
    byCategory.get(category).push(...c.standings.map(s => ({ ...s, server })));
  });
  return [...byCategory.entries()].map(([class_name, rows]) => ({
    class_name,
    standings: rows.sort(compareStandings).map((s, i) => ({ ...s, position: i + 1 })),
  }));
}
