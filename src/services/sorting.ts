/** Tri alphabétique à la française : sans tenir compte des accents ni de la casse, « 2 » avant « 10 ». */
const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true })

export const compareText = (a: unknown, b: unknown) => collator.compare(String(a ?? ''), String(b ?? ''))

/** Copie triée par libellé (la liste d'origine n'est pas modifiée). */
export function sortByLabel<T>(items: readonly T[], label: (item: T) => string): T[] {
  return [...items].sort((a, b) => compareText(label(a), label(b)))
}

/** Date « AAAA-MM-JJ » la plus récente d'abord ; à date égale, la dernière modifiée d'abord. */
export function compareRecent(a: { date?: unknown; updated_at?: unknown }, b: { date?: unknown; updated_at?: unknown }) {
  const byDate = String(b.date ?? '').localeCompare(String(a.date ?? ''))
  return byDate || String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? ''))
}
