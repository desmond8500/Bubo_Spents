import { periodeLabel, type Row } from './entities'
import { addMany, onChange, state, update, visible } from './store'

/**
 * Emprunts à plusieurs personnes, remboursés en plusieurs fois.
 * - sens « emprunt » : on m'a prêté (je dois) ; « pret » : j'ai prêté (on me doit) ;
 * - parts : la part de chaque personne ; le montant de l'emprunt en est la somme ;
 * - remboursements : chaque versement, pour un emprunt et une personne.
 * Un ancien emprunt sans parts compte comme une seule part « sans personne », et la case « Remboursé »
 * d'un ancien emprunt sans versement vaut remboursement complet.
 */
export type Sens = 'emprunt' | 'pret'
export interface Part {
  personne_uuid: string
  montant: number
}
export interface PartStatus extends Part {
  rembourse: number
  reste: number
}

export const sensOf = (e: Row): Sens => (e.sens === 'pret' ? 'pret' : 'emprunt')

const round = (n: number) => Math.round(n * 100) / 100

export function partsOf(e: Row): Part[] {
  const parts = Array.isArray(e.parts)
    ? e.parts
        .filter((p: any) => p && (p.personne_uuid || Number(p.montant)))
        .map((p: any) => ({ personne_uuid: String(p.personne_uuid ?? ''), montant: Number(p.montant) || 0 }))
    : []
  return parts.length ? parts : [{ personne_uuid: '', montant: Number(e.montant) || 0 }]
}

export const repaymentsOf = (empruntUuid: string) =>
  visible('remboursements')
    .filter((r) => r.emprunt_uuid === empruntUuid)
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))

/** Ancien emprunt coché « Remboursé » sans aucun versement enregistré. */
const legacySettled = (e: Row) => !!e.rembourse && repaymentsOf(e.uuid).length === 0

/** Part, déjà remboursé et reste, pour chaque personne de l'emprunt. */
export function statusByPerson(e: Row): PartStatus[] {
  const parts = partsOf(e)
  if (legacySettled(e)) return parts.map((p) => ({ ...p, rembourse: p.montant, reste: 0 }))

  const reps = repaymentsOf(e.uuid)
  const known = new Set(parts.map((p) => p.personne_uuid))
  return parts.map((p, i) => {
    // Un versement sans personne (ou pour une personne retirée des parts) va à la première part.
    const paid = reps
      .filter((r) => (r.personne_uuid || '') === p.personne_uuid || (i === 0 && !known.has(r.personne_uuid || '')))
      .reduce((s, r) => s + (Number(r.montant) || 0), 0)
    return { ...p, rembourse: round(paid), reste: round(Math.max(0, p.montant - paid)) }
  })
}

export function loanStatus(e: Row) {
  const parts = statusByPerson(e)
  const total = round(parts.reduce((s, p) => s + p.montant, 0))
  const rembourse = round(parts.reduce((s, p) => s + Math.min(p.rembourse, p.montant), 0))
  const reste = round(parts.reduce((s, p) => s + p.reste, 0))
  return { total, rembourse, reste, settled: reste <= 0, parts }
}

/** « À rembourser le 15 févr. 2027 » tant que l'emprunt n'est pas soldé ; `late` : la date est passée. */
export function dueLabel(e: Row): { text: string; late: boolean } {
  if (!e.echeance || loanStatus(e).settled) return { text: '', late: false }
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const late = String(e.echeance).slice(0, 10) < today
  return { text: `${late ? 'En retard, prévu' : 'Pour'} le ${periodeLabel(e.echeance)}`, late }
}

/** Totaux par sens, sur une liste d'emprunts. */
export function totalsBySens(rows: Row[]) {
  const blank = () => ({ total: 0, rembourse: 0, reste: 0, count: 0, open: 0 })
  const out = { emprunt: blank(), pret: blank() }
  for (const e of rows) {
    const s = loanStatus(e)
    const t = out[sensOf(e)]
    t.total += s.total
    t.rembourse += s.rembourse
    t.reste += s.reste
    t.count++
    if (!s.settled) t.open++
  }
  for (const t of Object.values(out)) {
    t.total = round(t.total)
    t.rembourse = round(t.rembourse)
    t.reste = round(t.reste)
  }
  return out
}

/** Solde par personne : ce que je lui dois et ce qu'elle me doit (restes non remboursés). */
export function balancesByPerson(rows: Row[] = visible('emprunts')) {
  const map = new Map<string, { personne_uuid: string; jeDois: number; onMeDoit: number }>()
  for (const e of rows) {
    for (const p of statusByPerson(e)) {
      if (p.reste <= 0) continue
      const b = map.get(p.personne_uuid) ?? { personne_uuid: p.personne_uuid, jeDois: 0, onMeDoit: 0 }
      if (sensOf(e) === 'pret') b.onMeDoit = round(b.onMeDoit + p.reste)
      else b.jeDois = round(b.jeDois + p.reste)
      map.set(p.personne_uuid, b)
    }
  }
  return [...map.values()].sort((a, b) => b.jeDois + b.onMeDoit - (a.jeDois + a.onMeDoit))
}

/**
 * Tient à jour « remboursé » et la date du dernier versement sur l'emprunt (utilisés par le serveur,
 * les exports et les anciennes versions de l'app). Un ancien emprunt sans versement garde sa case.
 */
export async function refreshLoan(empruntUuid: string) {
  const e = state.emprunts.find((r) => r.uuid === empruntUuid && !r.deleted)
  if (!e) return
  const reps = repaymentsOf(empruntUuid)
  if (!reps.length) return
  const { settled } = loanStatus(e)
  const date = settled ? String(reps[0].date ?? '') || null : null
  if (!!e.rembourse !== settled || (e.date_remboursement || null) !== date) {
    await update('emprunts', empruntUuid, { rembourse: settled, date_remboursement: date })
  }
}

/** Rembourse tout le reste de l'emprunt : un versement par personne, daté du jour. */
export async function settleAll(e: Row, date: string) {
  const items = statusByPerson(e)
    .filter((p) => p.reste > 0)
    .map((p) => ({
      emprunt_uuid: e.uuid,
      personne_uuid: p.personne_uuid || null,
      montant: p.reste,
      date,
      mode_paiement: e.mode_paiement ?? null,
      note: null,
    }))
  if (items.length) await addMany('remboursements', items)
  else await update('emprunts', e.uuid, { rembourse: true, date_remboursement: date })
}

// Un versement ajouté, modifié ou supprimé (ou des parts changées) met à jour le statut de l'emprunt.
onChange('remboursements', (rows) => {
  for (const u of new Set(rows.map((r) => r.emprunt_uuid).filter(Boolean))) void refreshLoan(u)
})
onChange('emprunts', (rows) => {
  for (const r of rows) void refreshLoan(r.uuid)
})
