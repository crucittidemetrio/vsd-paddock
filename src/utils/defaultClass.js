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
