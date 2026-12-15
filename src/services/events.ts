import type { Row } from './entities'
import { addMany, remove, restore, visible } from './store'

/**
 * Événements (mariage, baptême, voyage…) : chaque événement regroupe des dépenses
 * prévues (montant estimé) et effectuées (montant réellement payé, date, mode de paiement).
 * - prévu : somme des montants estimés de toutes les lignes ;
 * - payé : somme des montants payés ;
 * - reste à payer : estimations des lignes pas encore payées ;
 * - coût estimé : payé + reste à payer (comparé au budget de l'événement s'il y en a un) ;
 * - écart : sur les lignes payées qui avaient une estimation, payé − prévu (positif = dépassement) ;
 * - participations : dons reçus (argent ou valeur estimée d'un don en nature) ; à ma charge = coût estimé − dons en argent.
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

export const participationsOf = (evenementUuid: string) =>
  visible('participations_evenements')
    .filter((p) => p.evenement_uuid === evenementUuid)
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || num(b.montant) - num(a.montant))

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
  const participations = participationsOf(e.uuid)
  let dons = 0
  let donsNature = 0
  for (const p of participations) {
    if (p.nature === 'nature') donsNature += num(p.montant)
    else dons += num(p.montant)
  }
  return {
    participations,
    /** Dons en argent reçus. */
    dons: round(dons),
    /** Valeur estimée des dons en nature (ne réduit pas ce qui reste à ma charge). */
    donsNature: round(donsNature),
    /** Coût estimé − dons en argent : ce que l'événement me coûte vraiment (négatif = excédent). */
    aMaCharge: round(estime - dons),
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
  let dons = 0
  for (const e of rows) {
    const s = eventStatus(e)
    paye += s.paye
    reste += s.reste
    dons += s.dons + s.donsNature
  }
  return { paye: round(paye), reste: round(reste), dons: round(dons) }
}

/** Supprime un événement, ses dépenses et ses participations ; renvoie de quoi tout restaurer. */
export async function removeEvent(e: Row) {
  const snapshot = JSON.parse(JSON.stringify(e))
  const copy = (r: Row) => JSON.parse(JSON.stringify(r))
  const lines = linesOf(e.uuid).map(copy)
  const dons = participationsOf(e.uuid).map(copy)
  for (const l of lines) await remove('depenses_evenements', l.uuid)
  for (const p of dons) await remove('participations_evenements', p.uuid)
  await remove('evenements', e.uuid)
  return async () => {
    await restore('evenements', snapshot)
    for (const l of lines) await restore('depenses_evenements', l)
    for (const p of dons) await restore('participations_evenements', p)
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
