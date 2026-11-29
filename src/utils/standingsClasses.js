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
