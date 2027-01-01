import { entityByKey, type EntityKey, type Row } from './entities'
import { persist, state, visible } from './store'
import { canEdit } from './permissions'
import { nb } from './text'

/** Entités qu'on peut fusionner. */
export type MergeableKey = 'marques' | 'fournisseurs' | 'articles'

export const isMergeable = (key: EntityKey): key is MergeableKey =>
  key === 'marques' || key === 'fournisseurs' || key === 'articles'

/**
 * Lignes qui pointent vers chaque entité fusionnable. Toutes sont des données communes,
 * donc toutes présentes sur l'appareil : aucune référence ne reste orpheline après la fusion. Exception : les charges
 * sont privées ; celles des autres retrouvent leur article par son nom au paiement (voir services/charges).
 */
const REFERENCES: Record<MergeableKey, Array<{ key: EntityKey; field: string; label: string; labels: string }>> = {
  marques: [{ key: 'articles', field: 'marque_uuid', label: 'article', labels: 'articles' }],
  fournisseurs: [{ key: 'articles', field: 'fournisseur_uuid', label: 'article', labels: 'articles' }],
  articles: [
    { key: 'depenses', field: 'article_uuid', label: 'dépense', labels: 'dépenses' },
    { key: 'charges', field: 'article_uuid', label: 'charge mensuelle', labels: 'charges mensuelles' },
  ],
}

// --- Détection des doublons probables

/** « Tomates  Cerise (copie) » → « tomate cerise » : sans accents, casse, ponctuation, pluriel ni « copie ». */
export function nameKey(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && w !== 'copie')
    .map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w))
    .join(' ')
}

/** Distance d'édition (insertion, suppression, substitution), arrêtée dès qu'elle dépasse `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** Deux noms se ressemblent : même clé, mêmes lettres sans les espaces, ou une à deux fautes de frappe. */
function similar(a: string, b: string): boolean {
  if (!a || !b) return false
  if (a === b) return true
  const ca = a.replace(/ /g, '')
  const cb = b.replace(/ /g, '')
  if (ca === cb) return true
  const shortest = Math.min(ca.length, cb.length)
  if (shortest < 5) return false // « riz » et « ris » sont trop courts pour juger
  return distance(ca, cb, shortest >= 10 ? 2 : 1) <= (shortest >= 10 ? 2 : 1)
}

/** Groupes d'éléments au nom proche (au moins deux par groupe), les plus gros d'abord. */
export function duplicateGroups(key: MergeableKey): Row[][] {
  const rows = visible(key)
  const keys = rows.map((r) => nameKey(r.nom))
  const parent = rows.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))

  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      if (find(i) !== find(j) && similar(keys[i], keys[j])) parent[find(j)] = find(i)
    }
  }

  const groups = new Map<number, Row[]>()
  rows.forEach((r, i) => {
    const root = find(i)
    groups.set(root, [...(groups.get(root) ?? []), r])
  })
  return [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length)
}

// --- Fusion

/** Nombre de lignes rattachées à chaque élément (pour proposer de garder le plus utilisé). */
export function usageCount(key: MergeableKey, uuid: string): number {
  return REFERENCES[key].reduce((n, ref) => n + visible(ref.key).filter((r) => r[ref.field] === uuid).length, 0)
}

export interface MergePlan {
  /** Lignes qui changeront de référence, par type (« 12 dépenses »). */
  impacts: string[]
  /** Lignes que l'utilisateur n'a pas le droit de modifier : la fusion est alors refusée. */
  blocked: number
}

export function planMerge(key: MergeableKey, keepUuid: string, others: string[]): MergePlan {
  const impacts: string[] = []
  let blocked = 0

  for (const uuid of [keepUuid, ...others]) {
    const row = state[key].find((r) => r.uuid === uuid)
    if (row && !canEdit(key, row)) blocked++
  }
  for (const ref of REFERENCES[key]) {
    const rows = visible(ref.key).filter((r) => others.includes(r[ref.field]))
    blocked += rows.filter((r) => !canEdit(ref.key, r)).length
    if (rows.length) impacts.push(nb(rows.length, ref.label, ref.labels))
  }
  return { impacts, blocked }
}

const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0)

/**
 * Fusionne `others` dans `keepUuid` :
 * 1. les lignes qui pointaient vers un doublon pointent vers l'élément conservé ;
 * 2. les champs vides de l'élément conservé sont complétés avec ceux des doublons (images réunies, 5 au plus) ;
 * 3. `patch` est appliqué (ex. le nom corrigé) ;
 * 4. les doublons sont supprimés (gardés comme suppressions à envoyer si le serveur les connaît).
 * Tout part au serveur à la prochaine synchronisation.
 */
export async function mergeInto(key: MergeableKey, keepUuid: string, others: string[], patch: Record<string, any> = {}) {
  const keep = state[key].find((r) => r.uuid === keepUuid)
  if (!keep) return
  others = others.filter((u) => u !== keepUuid)
  const now = new Date().toISOString()
  const touched = new Set<EntityKey>([key])

  for (const ref of REFERENCES[key]) {
    for (const row of state[ref.key]) {
      if (!row.deleted && others.includes(row[ref.field])) {
        Object.assign(row, { [ref.field]: keepUuid, synced: false, updated_at: now })
        touched.add(ref.key)
      }
    }
  }

  const dups = others.map((u) => state[key].find((r) => r.uuid === u)).filter((r): r is Row => !!r)
  for (const f of entityByKey(key).fields) {
    if (f.type === 'images') {
      const all = [keep, ...dups].flatMap((r) => (Array.isArray(r[f.key]) ? r[f.key] : []))
      const merged = [...new Set(all)].slice(0, 5)
      if (merged.length !== (keep[f.key]?.length ?? 0)) keep[f.key] = merged
    } else if (isEmpty(keep[f.key])) {
      const source = dups.find((d) => !isEmpty(d[f.key]))
      if (source) keep[f.key] = JSON.parse(JSON.stringify(source[f.key]))
    }
  }
  Object.assign(keep, patch, { synced: false, updated_at: now })

  state[key] = state[key].flatMap((r) => {
    if (!others.includes(r.uuid)) return [r]
    return r.server ? [{ ...r, deleted: true, synced: false, updated_at: now }] : []
  })

  for (const k of touched) {
    await persist(k)
  }
}
