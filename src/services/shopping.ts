import type { Row } from './entities'
import { achatLabel } from './entities'
import { add, lookup, remove, restore, update, visible } from './store'

/**
 * Liste d'achats du foyer : groupée par fournisseur (ou non), urgents d'abord puis par nom.
 * Le fournisseur d'un achat est le sien, sinon celui de son article du catalogue.
 */
export const fournisseurOf = (a: Row): string | null =>
  (a.fournisseur_uuid as string) || (lookup('articles', a.article_uuid)?.fournisseur_uuid as string) || null

export const label = (a: Row) => achatLabel(a, lookup)

const byPriority = (a: Row, b: Row) =>
  Number(!!b.urgent) - Number(!!a.urgent) || label(a).localeCompare(label(b), 'fr', { sensitivity: 'base' })

export interface Group {
  key: string
  title: string
  items: Row[]
  total: number
}

const total = (items: Row[]) => Math.round(items.reduce((s, a) => s + (Number(a.montant_estime) || 0), 0) * 100) / 100

/** Achats restants regroupés : par fournisseur (ordre alphabétique, « Sans fournisseur » à la fin) ou en une liste. */
export function groups(items: Row[], byFournisseur: boolean): Group[] {
  if (!byFournisseur) {
    const sorted = [...items].sort(byPriority)
    return sorted.length ? [{ key: 'tout', title: 'À acheter', items: sorted, total: total(sorted) }] : []
  }
  const map = new Map<string, Row[]>()
  for (const a of items) {
    const k = fournisseurOf(a) ?? ''
    map.set(k, [...(map.get(k) ?? []), a])
  }
  return [...map.entries()]
    .map(([k, list]) => ({
      key: k || 'aucun',
      title: k ? (lookup('fournisseurs', k)?.nom ?? 'Fournisseur supprimé') : 'Sans fournisseur',
      items: list.sort(byPriority),
      total: total(list),
    }))
    .sort((a, b) => (a.key === 'aucun' ? 1 : b.key === 'aucun' ? -1 : a.title.localeCompare(b.title, 'fr')))
}

export const pending = () => visible('achats').filter((a) => !a.fait)
export const bought = () =>
  visible('achats')
    .filter((a) => a.fait)
    .sort((a, b) => String(b.fait_le ?? '').localeCompare(String(a.fait_le ?? '')))

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function toggle(a: Row) {
  const fait = !a.fait
  await update('achats', a.uuid, { fait, fait_le: fait ? today() : null })
}

/**
 * Ajout rapide depuis le champ en haut de la liste : « 3 savon » ou « savon x3 » donnent une quantité ;
 * un article du catalogue du même nom est repris (fournisseur et prix compris).
 */
export async function quickAdd(text: string, fournisseurUuid?: string | null) {
  let t = text.trim()
  let quantite = 1
  const m = /^(\d+(?:[.,]\d+)?)\s+(.+)$/.exec(t) ?? /^(.+?)\s*x\s*(\d+(?:[.,]\d+)?)$/i.exec(t)
  if (m) {
    const [n, rest] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]
    quantite = Number(n.replace(',', '.')) || 1
    t = rest.trim()
  }
  if (!t) return null
  const article = visible('articles').find((x) => String(x.nom ?? '').trim().toLowerCase() === t.toLowerCase())
  return add('achats', {
    article_uuid: article?.uuid ?? null,
    designation: article ? null : t,
    quantite,
    montant_estime: article ? Math.round(Number(article.prix) * quantite * 100) / 100 : null,
    fournisseur_uuid: fournisseurUuid || article?.fournisseur_uuid || null,
    urgent: false,
    fait: false,
    fait_le: null,
    note: null,
  })
}

/** Supprime les achats cochés ; renvoie de quoi les remettre. */
export async function clearBought() {
  const done = bought().map((a) => JSON.parse(JSON.stringify(a)))
  for (const a of done) await remove('achats', a.uuid)
  return { count: done.length, undo: async () => { for (const a of done) await restore('achats', a) } }
}
