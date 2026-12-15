import type { Row } from './entities'
import { addMany, remove, restore, visible } from './store'

/**
 * Événements (mariage, baptême, voyage…) : chaque événement regroupe des dépenses
 * prévues (montant estimé) et effectuées (montant réellement payé, date, mode de paiement).
 * - prévu : somme des montants estimés de toutes les lignes ;
 * - payé : somme des montants payés ;
 * - reste à payer : estimations des lignes pas encore payées ;
 * - coût estimé : payé + reste à payer (comparé au budget de l'événement s'il y en a un) ;
 * - écart : sur les lignes payées qui avaient une estimation, payé − prévu (positif = dépassement).
 */
const round = (n: number) => Math.round(n * 100) / 100
const num = (v: unknown) => Number(v) || 0

export const linesOf = (evenementUuid: string) =>
  visible('depenses_evenements')
    .filter((l) => l.evenement_uuid === evenementUuid)
    .sort((a, b) =>
      // Prévues d'abord (par montant décroissant), puis payées, les plus récentes d'abord.
      Number(!!a.effectuee) - Number(!!b.effectuee) ||
      (a.effectuee
        ? String(b.date ?? '').localeCompare(String(a.date ?? ''))
        : num(b.montant_prevu) - num(a.montant_prevu)),
    )

export function eventStatus(e: Row) {
  const lines = linesOf(e.uuid)
  let prevu = 0
  let paye = 0
  let reste = 0
  let ecart = 0
  let nbPayees = 0
  for (const l of lines) {
    const p = l.montant_prevu == null || l.montant_prevu === '' ? null : num(l.montant_prevu)
    prevu += p ?? 0
    if (l.effectuee) {
      paye += num(l.montant)
      nbPayees++
      if (p !== null) ecart += num(l.montant) - p
    } else {
      reste += p ?? 0
    }
  }
  const budget = num(e.budget)
  const estime = paye + reste
  return {
    lines,
    count: lines.length,
    nbPayees,
    nbPrevues: lines.length - nbPayees,
    prevu: round(prevu),
    paye: round(paye),
    reste: round(reste),
    estime: round(estime),
    ecart: round(ecart),
    budget,
    /** Budget − coût estimé : positif = marge, négatif = dépassement prévu. */
    marge: budget > 0 ? round(budget - estime) : null,
  }
}

/** Totaux sur une liste d'événements. */
export function eventTotals(rows: Row[]) {
  let paye = 0
  let reste = 0
  for (const e of rows) {
    const s = eventStatus(e)
    paye += s.paye
    reste += s.reste
  }
  return { paye: round(paye), reste: round(reste) }
}

/** Supprime un événement et ses dépenses ; renvoie de quoi tout restaurer. */
export async function removeEvent(e: Row) {
  const snapshot = JSON.parse(JSON.stringify(e))
  const lines = linesOf(e.uuid).map((l) => JSON.parse(JSON.stringify(l)))
  for (const l of lines) await remove('depenses_evenements', l.uuid)
  await remove('evenements', e.uuid)
  return async () => {
    await restore('evenements', snapshot)
    for (const l of lines) await restore('depenses_evenements', l)
  }
}

/** Duplique les dépenses d'un événement vers sa copie, comme prévisions (rien n'est marqué payé). */
export async function copyLines(fromUuid: string, toUuid: string) {
  const items = linesOf(fromUuid).map((l) => ({
    evenement_uuid: toUuid,
    designation: l.designation,
    categorie_uuid: l.categorie_uuid ?? null,
    montant_prevu: l.montant_prevu ?? (l.effectuee ? l.montant : null),
    effectuee: false,
    montant: null,
    mode_paiement: null,
    date: null,
    note: l.note ?? null,
  }))
  if (items.length) await addMany('depenses_evenements', items)
}
