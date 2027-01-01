import type { Row } from './entities'
import { canCreate } from './permissions'
import { add, lookup, remove, restore, visible } from './store'
import { articleFor } from './transfer'

/**
 * Charges mensuelles régulières (loyer, abonnement, courses fixes…), privées.
 * - Due chaque mois, de `date_debut` (première échéance, qui fixe aussi le jour) à `date_fin` s'il y en a une.
 * - La payer crée une vraie dépense, générale ou personnelle, qui garde `charge_uuid` : la charge est payée pour un mois
 *   quand une dépense de ce mois y est liée. Supprimer la dépense la remet donc « à payer ».
 */
const num = (v: unknown) => Number(v) || 0
const pad = (n: number) => String(n).padStart(2, '0')
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Échéance de la charge dans un mois « AAAA-MM » : un 31 devient le 30 ou le 28 dans un mois plus court. */
export function dueDate(c: Row, month: string): string {
  const [y, m] = month.split('-').map(Number)
  const jour = Number(String(c.date_debut ?? '').slice(8, 10)) || 1
  return `${month}-${pad(Math.min(jour, new Date(y, m, 0).getDate()))}`
}

export const isDueIn = (c: Row, month: string) =>
  String(c.date_debut ?? '').slice(0, 7) <= month && (!c.date_fin || dueDate(c, month) <= String(c.date_fin).slice(0, 10))

/** Dépenses liées à des charges pour un mois, par charge. */
function paymentsByCharge(month: string) {
  const map = new Map<string, Array<{ key: 'depenses' | 'depenses_personnelles'; row: Row }>>()
  for (const key of ['depenses', 'depenses_personnelles'] as const) {
    for (const row of visible(key)) {
      if (!row.charge_uuid || String(row.date ?? '').slice(0, 7) !== month) continue
      map.set(row.charge_uuid, [...(map.get(row.charge_uuid) ?? []), { key, row }])
    }
  }
  return map
}

/** Charges d'un mois avec leur état, à payer d'abord puis par jour, et les totaux. */
export function chargesOf(month: string) {
  const payments = paymentsByCharge(month)
  const now = today()
  const items = visible('charges')
    .filter((c) => isDueIn(c, month) || payments.has(c.uuid))
    .map((c) => {
      const paiements = payments.get(c.uuid) ?? []
      const due = dueDate(c, month)
      const payee = paiements.length > 0
      return { charge: c, paiements, payee, due, paye: paiements.reduce((n, p) => n + num(p.row.montant), 0), enRetard: !payee && due < now }
    })
    .sort((a, b) => Number(a.payee) - Number(b.payee) || a.due.localeCompare(b.due))
  const paye = items.reduce((n, i) => n + i.paye, 0)
  const reste = items.reduce((n, i) => n + (i.payee ? 0 : num(i.charge.montant)), 0)
  return { items, paye, reste, total: paye + reste }
}

/** Date proposée pour un paiement : aujourd'hui si c'est le mois affiché, sinon l'échéance de ce mois. */
export const paymentDate = (c: Row, month: string) => (today().startsWith(month) ? today() : dueDate(c, month))

/** Un lecteur n'écrit pas dans les dépenses générales : sa charge devient une dépense personnelle. */
const destination = (c: Row) => (c.destination === 'generale' && canCreate('depenses') ? 'depenses' : 'depenses_personnelles')

/** Enregistre le paiement comme une dépense ; renvoie de quoi l'annuler. */
export async function payCharge(c: Row, montant: number, date: string) {
  const quantite = num(c.quantite) || 1
  const common = {
    categorie_uuid: c.categorie_uuid ?? null,
    quantite,
    montant,
    mode_paiement: c.mode_paiement ?? null,
    date,
    charge_uuid: c.uuid,
  }
  const key = destination(c)
  let article: Row | null = null
  let created: Row
  if (key === 'depenses') {
    // Une dépense générale demande un article : celui de la charge, sinon celui du même nom, créé au besoin.
    let article_uuid = lookup('articles', c.article_uuid)?.uuid
    if (!article_uuid) {
      const a = await articleFor(String(c.designation), { ...c, montant }, quantite)
      article_uuid = a.uuid
      article = a.created
    }
    created = await add(key, { ...common, article_uuid })
  } else {
    created = await add(key, { ...common, designation: c.designation })
  }
  return async () => {
    await remove(key, created.uuid)
    if (article) await remove('articles', article.uuid)
  }
}

/** Annule le paiement d'un mois (supprime les dépenses liées) ; renvoie de quoi les remettre. */
export async function unpayCharge(c: Row, month: string) {
  const paiements = (paymentsByCharge(month).get(c.uuid) ?? []).map((p) => ({ key: p.key, row: JSON.parse(JSON.stringify(p.row)) as Row }))
  for (const p of paiements) await remove(p.key, p.row.uuid)
  return async () => {
    for (const p of paiements) await restore(p.key, p.row)
  }
}
