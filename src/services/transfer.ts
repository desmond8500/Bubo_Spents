import { actionSheetController, toastController } from '@ionic/vue'
import { fmt, periodeLabel, type EntityKey, type Row } from './entities'
import { add, lookup, remove, restore, visible } from './store'
import { canCreate, canEdit } from './permissions'

/**
 * Transfert d'une dépense entre dépenses générales, dépenses perso et dépenses d'événement (dans tous les sens).
 * La dépense est recréée à destination puis supprimée de son origine ; « Annuler » remet tout comme avant.
 * - Vers les générales, il faut un article du catalogue : celui qui porte le même nom, sinon il est créé
 *   (prix = montant ÷ quantité).
 * - Vers un événement, la dépense arrive payée (montant prévu = montant payé ; la quantité va dans la désignation).
 * - Une dépense d'événement seulement prévue (pas encore payée) ne peut aller que vers un autre événement.
 */
export type ExpenseKey = 'depenses' | 'depenses_personnelles' | 'depenses_evenements'

export const isTransferable = (key: EntityKey): key is ExpenseKey =>
  key === 'depenses' || key === 'depenses_personnelles' || key === 'depenses_evenements'

const num = (v: unknown) => Number(v) || 0

/** Une dépense d'événement garde sa quantité dans la désignation : « Tissu wax (x2) ». */
const QTY_SUFFIX = /^(.*\S)\s+\(x(\d+(?:[.,]\d+)?)\)$/

/** Désignation et quantité de la dépense, quelle que soit son origine. */
function describe(key: ExpenseKey, r: Row) {
  if (key === 'depenses') return { nom: lookup('articles', r.article_uuid)?.nom ?? 'Article supprimé', quantite: qtyOf(r) }
  const text = String(r.designation ?? '').trim() || 'Dépense'
  if (key === 'depenses_evenements') {
    const m = QTY_SUFFIX.exec(text)
    if (m) return { nom: m[1], quantite: Number(m[2].replace(',', '.')) || 1 }
    return { nom: text, quantite: 1 }
  }
  return { nom: text, quantite: qtyOf(r) }
}
const qtyOf = (r: Row) => (num(r.quantite) > 0 ? num(r.quantite) : 1)

interface Target {
  key: ExpenseKey
  evenement?: Row
}

function targets(key: ExpenseKey, r: Row): Target[] {
  const list: Target[] = []
  const paid = key !== 'depenses_evenements' || !!r.effectuee
  if (paid && key !== 'depenses' && canCreate('depenses')) list.push({ key: 'depenses' })
  if (paid && key !== 'depenses_personnelles') list.push({ key: 'depenses_personnelles' })
  const today = new Date().toISOString().slice(0, 10)
  const events = visible('evenements')
    .filter((e) => canEdit('evenements', e) && !(key === 'depenses_evenements' && e.uuid === r.evenement_uuid))
    // À venir d'abord (les plus proches), puis les passés (les plus récents).
    .sort((a, b) => {
      const fa = String(a.date_fin || a.date || '') >= today
      const fb = String(b.date_fin || b.date || '') >= today
      if (fa !== fb) return fa ? -1 : 1
      return fa ? String(a.date).localeCompare(String(b.date)) : String(b.date).localeCompare(String(a.date))
    })
  for (const e of events) list.push({ key: 'depenses_evenements', evenement: e })
  return list
}

/** Article du catalogue portant ce nom, créé s'il n'existe pas (prix = montant ÷ quantité). */
export async function articleFor(nom: string, r: Row, quantite: number) {
  const wanted = nom.trim().toLowerCase()
  const found = visible('articles').find((a) => String(a.nom ?? '').trim().toLowerCase() === wanted)
  if (found) return { uuid: found.uuid as string, created: null as Row | null }
  if (!canCreate('articles')) {
    throw new Error(`Aucun article « ${nom} » au catalogue, et votre rôle ne permet pas d'en créer.`)
  }
  const montant = num(r.montant)
  const created = await add('articles', {
    nom,
    prix: Math.round((montant / quantite) * 100) / 100,
    categorie_uuid: r.categorie_uuid ?? null,
  })
  return { uuid: created.uuid as string, created }
}

/** Fait le transfert et renvoie de quoi l'annuler. */
export async function transfer(from: ExpenseKey, r: Row, to: Target) {
  const { nom, quantite } = describe(from, r)
  const montant = num(r.montant)
  let created: Row
  let article: Row | null = null

  if (to.key === 'depenses_evenements') {
    const evenement_uuid = to.evenement!.uuid
    created = await add(
      'depenses_evenements',
      from === 'depenses_evenements'
        ? { ...pick(r, ['designation', 'categorie_uuid', 'montant_prevu', 'effectuee', 'montant', 'date', 'mode_paiement', 'note']), evenement_uuid }
        : {
            evenement_uuid,
            designation: quantite !== 1 ? `${nom} (x${quantite})` : nom,
            categorie_uuid: r.categorie_uuid ?? null,
            montant_prevu: montant,
            effectuee: true,
            montant,
            date: r.date ?? null,
            mode_paiement: r.mode_paiement ?? null,
            note: null,
          },
    )
  } else {
    const common = {
      categorie_uuid: r.categorie_uuid ?? null,
      quantite,
      montant,
      mode_paiement: r.mode_paiement ?? null,
      date: r.date ?? null,
      // Le paiement d'une charge mensuelle reste lié à sa charge.
      charge_uuid: r.charge_uuid ?? null,
    }
    if (to.key === 'depenses') {
      const a = await articleFor(nom, r, quantite)
      article = a.created
      created = await add('depenses', { ...common, article_uuid: a.uuid })
    } else {
      created = await add('depenses_personnelles', { ...common, designation: nom })
    }
  }

  const snapshot = JSON.parse(JSON.stringify(r))
  await remove(from, r.uuid)

  return async () => {
    await remove(to.key, created.uuid)
    if (article) await remove('articles', article.uuid)
    await restore(from, snapshot)
  }
}

function pick(r: Row, keys: string[]) {
  const out: Record<string, any> = {}
  for (const k of keys) out[k] = r[k] ?? null
  return out
}

const targetLabel = (t: Target) =>
  t.key === 'depenses'
    ? 'Dépenses générales'
    : t.key === 'depenses_personnelles'
      ? 'Dépenses perso'
      : `${t.evenement!.nom}${t.evenement!.date ? ` · ${periodeLabel(t.evenement!.date, t.evenement!.date_fin)}` : ''}`

const toast = async (message: string, undo?: () => void, color?: string) => {
  const t = await toastController.create({
    message,
    color,
    duration: undo ? 5000 : 3500,
    position: 'bottom',
    buttons: undo ? [{ text: 'Annuler', role: 'cancel', handler: undo }] : [],
  })
  await t.present()
}

/** Ouvre le choix de destination puis transfère. Renvoie true si la dépense a été déplacée. */
export async function chooseTransfer(from: ExpenseKey, r: Row): Promise<boolean> {
  if (!canEdit(from, r)) {
    await toast("Vous n'avez pas le droit de déplacer cette dépense.", undefined, 'danger')
    return false
  }
  const list = targets(from, r)
  if (!list.length) {
    await toast(
      from === 'depenses_evenements'
        ? 'Une dépense seulement prévue ne peut aller que vers un autre événement, et il n’y en a pas.'
        : 'Aucune destination possible.',
      undefined,
      'medium',
    )
    return false
  }

  const { nom } = describe(from, r)
  const sheet = await actionSheetController.create({
    header: `Déplacer « ${nom} »`,
    subHeader:
      from === 'depenses_evenements' && !r.effectuee
        ? 'Dépense prévue : seulement vers un autre événement'
        : fmt(num(r.montant)),
    buttons: [
      ...list.map((t, i) => ({ text: targetLabel(t), data: i })),
      { text: 'Annuler', role: 'cancel' },
    ],
  })
  await sheet.present()
  const { data, role } = await sheet.onDidDismiss()
  if (role === 'cancel' || typeof data !== 'number') return false

  const target = list[data]
  try {
    const undo = await transfer(from, r, target)
    await toast(`« ${nom} » déplacée vers ${targetLabel(target).split(' · ')[0]}`, () => void undo())
    return true
  } catch (e: any) {
    await toast(e?.message ?? 'Transfert impossible.', undefined, 'danger')
    return false
  }
}
