import { watch } from 'vue'
import { toastController } from '@ionic/vue'
import { categoryOf } from './categories'
import { fmt, type Row } from './entities'
import { onChange, state, visible } from './store'

/**
 * Plafonds par catégorie (`categories.plafond`), communs au foyer : montant maximum par mois pour les dépenses générales
 * de tout le monde. Le compteur repart à 0 chaque mois, sans report. Rien n'est bloqué : la personne qui saisit une
 * dépense est prévenue quand la catégorie atteint ALERTE, puis quand elle dépasse son plafond.
 */
const ALERTE = 80

/** 0 : tout va bien ; 1 : plafond presque atteint ; 2 : plafond dépassé. */
export type Level = 0 | 1 | 2
export interface Cap {
  categorie: Row
  plafond: number
  depense: number
  pct: number
  /** Plafond − dépenses (négatif : dépassement). */
  reste: number
  level: Level
}

/** Catégories plafonnées d'un mois « AAAA-MM », les plus proches de leur limite d'abord. */
export function capsOf(month: string): Cap[] {
  const plafonnees = visible('categories').filter((c) => Number(c.plafond) > 0)
  if (!plafonnees.length) return []
  const totaux = new Map<string, number>()
  for (const d of visible('depenses')) {
    if (String(d.date ?? '').slice(0, 7) !== month) continue
    const uuid = categoryOf(d)?.uuid
    if (uuid) totaux.set(uuid, (totaux.get(uuid) ?? 0) + (Number(d.montant) || 0))
  }
  return plafonnees
    .map((categorie) => {
      const plafond = Number(categorie.plafond)
      const depense = Math.round((totaux.get(categorie.uuid) ?? 0) * 100) / 100
      const ratio = (depense / plafond) * 100
      const level: Level = depense > plafond ? 2 : ratio >= ALERTE ? 1 : 0
      // Arrondi vers le bas : « 100 % » seulement quand le plafond est vraiment atteint.
      return { categorie, plafond, depense, pct: Math.floor(ratio), reste: plafond - depense, level }
    })
    .sort((a, b) => b.depense / b.plafond - a.depense / a.plafond)
}

// --- Alerte à la saisie, pour le mois en cours
const currentMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
let known = { month: '', levels: new Map<string, Level>() }
const snapshot = (caps: Cap[], month: string) => (known = { month, levels: new Map(caps.map((c) => [c.categorie.uuid, c.level])) })
const refresh = () => snapshot(capsOf(currentMonth()), currentMonth())

const phrase = (c: Cap) =>
  c.level === 2
    ? `${c.categorie.nom} : plafond dépassé de ${fmt(-c.reste)} ce mois-ci`
    : `${c.categorie.nom} : ${c.pct} % du plafond utilisé, reste ${fmt(c.reste)}`

async function check() {
  const month = currentMonth()
  const caps = capsOf(month)
  const before = known
  snapshot(caps, month)
  if (before.month !== month) return // premier calcul ou changement de mois : rien à comparer
  const franchis = caps.filter((c) => c.level > (before.levels.get(c.categorie.uuid) ?? 0))
  if (!franchis.length) return
  const toast = await toastController.create({
    message: franchis.length > 3 ? `${franchis.length} catégories approchent ou dépassent leur plafond ce mois-ci` : franchis.map(phrase).join('\n'),
    color: franchis.some((c) => c.level === 2) ? 'danger' : 'warning',
    duration: 6000,
    // En haut : le bas de l'écran sert aux messages « Annuler » et au bouton +.
    position: 'top',
    cssClass: 'cap-toast',
    buttons: [{ text: 'OK', role: 'cancel' }],
  })
  // Après « Enregistré », affiché au même endroit, pour ne pas être recouvert.
  setTimeout(() => void toast.present(), 800)
}

/** À appeler une fois les données chargées. */
export function startCapAlerts() {
  refresh()
  onChange('depenses', () => void check())
  // Plafond modifié, article reclassé ou données reçues du serveur : nouveau point de départ, sans alerte.
  onChange('categories', refresh)
  onChange('articles', refresh)
  watch(() => state.lastSync, refresh, { flush: 'sync' })
}
