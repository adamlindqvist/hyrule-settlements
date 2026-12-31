// A lineup of the given kinds, with one of each boss and the troops taking turns.
export function army(kinds, count) {
  const bosses = kinds.filter(kind => ['ganondorf', 'stone', 'hinox'].includes(kind))
  const troops = kinds.filter(kind => !bosses.includes(kind))
  return [...bosses, ...Array.from({ length: count - bosses.length }, (_, i) => (troops.length ? troops : ['regular'])[i % (troops.length || 1)])]
}
