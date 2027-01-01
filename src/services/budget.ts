import type { Row } from './entities'
import { visible } from './store'

export interface BudgetMonth {
  /** Aucun crédit enregistré, ou mois antérieur au solde de départ. */
  active: boolean
  /** Mois du premier crédit (« AAAA-MM »), début du budget. */
  start: string | null
  /** Solde reporté des mois précédents de la même année (toujours 0 en janvier). */
  report: number
  /** Crédits ajoutés ce mois-ci. */
  credits: number
  /** Dépenses générales de tous les utilisateurs ce mois-ci. */
  depenses: number
  /** Report + crédits. */
  disponible: number
  /** Disponible − dépenses : reporté sur le mois suivant, sauf en décembre. */
  reste: number
}

const monthOf = (date: unknown) => String(date ?? '').slice(0, 7)
const total = (rows: Row[]) => rows.reduce((s, r) => s + (Number(r.montant) || 0), 0)

/**
 * Budget commun d'un mois (« AAAA-MM »).
 * Le budget commence au mois du premier crédit (le solde de départ). Chaque mois reçoit le solde du mois précédent
 * (report), ses propres crédits, et on en retire les dépenses générales de tous les utilisateurs.
 * Il est annuel : chaque 1er janvier il repart à 0. Le reste (ou le déficit) de l'année passée n'est pas reporté ; on peut
 * l'ajouter à la main à un emprunt (voir yearEndBalance).
 * Les dépenses personnelles ne touchent pas au budget.
 */
export function budgetFor(month: string): BudgetMonth {
  const credits = visible('budgets')
  const depenses = visible('depenses')

  const start = credits.map((c) => monthOf(c.date)).filter(Boolean).sort()[0] ?? null
  const empty: BudgetMonth = { active: false, start, report: 0, credits: 0, depenses: 0, disponible: 0, reste: 0 }

  if (!start || month < start) return empty

  const janvier = `${month.slice(0, 4)}-01`
  const debut = start > janvier ? start : janvier
  const avant = (r: Row) => monthOf(r.date) >= debut && monthOf(r.date) < month
  const report = total(credits.filter(avant)) - total(depenses.filter(avant))
  const creditsDuMois = total(credits.filter((c) => monthOf(c.date) === month))
  const depensesDuMois = total(depenses.filter((d) => monthOf(d.date) === month))
  const disponible = report + creditsDuMois

  return {
    active: true,
    start,
    report,
    credits: creditsDuMois,
    depenses: depensesDuMois,
    disponible,
    reste: disponible - depensesDuMois,
  }
}

/** Reste (positif) ou déficit (négatif) du budget à la fin de l'année qui précède ce mois ; 0 s'il n'y avait pas de budget. */
export const yearEndBalance = (month: string) => Math.round(budgetFor(`${Number(month.slice(0, 4)) - 1}-12`).reste * 100) / 100

/** Description proposée pour l'emprunt qui reprend le solde d'une année : sert aussi à savoir s'il a déjà été ajouté. */
export const yearLoanLabel = (year: number) => `Budget commun ${year}`
