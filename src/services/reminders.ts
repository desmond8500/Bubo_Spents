import { reactive, watch } from 'vue'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import router from '../router'
import { chargesOf } from './charges'
import { fmt } from './entities'
import { loanStatus, sensOf } from './loans'
import { session } from './session'
import { settings } from './settings'
import { lookup, visible } from './store'
import { depensesMonth } from './viewState'

/**
 * Rappels : notifications programmées sur le téléphone (application installée), sans passer par le serveur.
 * - charges mensuelles non payées et emprunts ou prêts non soldés : la veille et le jour même ;
 * - tâches « À faire » d'un événement : la veille.
 * Le programme est recalculé à chaque changement des données (paiement, synchronisation…), au retour dans
 * l'application et au changement des réglages : tout ce qui était programmé est remplacé.
 * Sans l'autorisation « alarmes exactes », Android peut décaler un rappel de quelques minutes.
 */
export interface Reminder {
  at: Date
  title: string
  body: string
  /** Écran ouvert en touchant la notification. */
  url: string
  /** Mois à afficher (charges). */
  month?: string
}

const CHANNEL = 'rappels'
/** Mois couverts sans rouvrir l'application, et nombre maximal de rappels (Android limite les alarmes). */
const MONTHS = 3
const MAX = 200

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Heure du rappel pour une date « AAAA-MM-JJ », décalée de quelques jours ; null si la date est illisible. */
function at(date: unknown, offset: number): Date | null {
  const [y, m, d] = String(date ?? '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  const [h, min] = settings.rappelsHeure.split(':').map(Number)
  return new Date(y, m - 1, d + offset, Number.isFinite(h) ? h : 9, min || 0)
}
const longDay = (date: unknown) => at(date, 0)?.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) ?? ''

/** Rappels à venir, du plus proche au plus lointain. */
export function plan(now = new Date()): Reminder[] {
  if (!session.token) return []
  const out: Reminder[] = []
  const push = (date: unknown, offset: number, r: Omit<Reminder, 'at'>) => {
    const when = at(date, offset)
    if (when && when > now) out.push({ at: when, ...r })
  }

  if (settings.rappelsCharges) {
    for (let i = 0; i < MONTHS; i++) {
      const month = iso(new Date(now.getFullYear(), now.getMonth() + i, 1)).slice(0, 7)
      for (const { charge, due, payee } of chargesOf(month).items) {
        if (payee) continue
        const r = { body: `${fmt(Number(charge.montant))}, prévu le ${longDay(due)}`, url: '/tabs/depenses/charges', month }
        push(due, -1, { title: `${charge.designation} à payer demain`, ...r })
        push(due, 0, { title: `${charge.designation} à payer aujourd'hui`, ...r })
      }
    }
  }

  if (settings.rappelsTaches) {
    for (const t of visible('taches_evenements')) {
      if (t.liste !== 'a_faire' || t.faite) continue
      const evenement = lookup('evenements', t.evenement_uuid)
      if (!evenement) continue
      push(t.echeance, -1, { title: `${t.titre} : pour demain`, body: String(evenement.nom), url: '/tabs/depenses/evenements' })
    }
  }

  if (settings.rappelsEmprunts) {
    for (const e of visible('emprunts')) {
      if (!e.echeance) continue
      const st = loanStatus(e)
      if (st.settled) continue
      const pret = sensOf(e) === 'pret'
      const noms = st.parts.filter((p) => p.reste > 0).map((p) => lookup('personnes', p.personne_uuid)?.nom).filter(Boolean).join(', ')
      const verbe = pret ? 'À recevoir' : 'À rembourser'
      const body = `${fmt(st.reste)}${noms ? ` ${pret ? 'de' : 'à'} ${noms}` : ''}`
      push(e.echeance, -1, { title: `${verbe} demain : ${e.description}`, body, url: '/tabs/emprunts' })
      push(e.echeance, 0, { title: `${verbe} aujourd'hui : ${e.description}`, body, url: '/tabs/emprunts' })
    }
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX)
}

export const reminders = reactive({
  /** Notifications programmables : application installée seulement (un navigateur fermé ne peut rien envoyer). */
  supported: Capacitor.isNativePlatform(),
  /** L'utilisateur a refusé les notifications dans Android. */
  denied: false,
  /** Rappels actuellement programmés. */
  scheduled: 0,
})

const enabled = () => settings.rappelsCharges || settings.rappelsTaches || settings.rappelsEmprunts

const notification = (r: Reminder, id: number) => ({
  id,
  title: r.title,
  body: r.body,
  channelId: CHANNEL,
  schedule: { at: r.at, allowWhileIdle: true },
  extra: { url: r.url, month: r.month ?? '' },
})

async function program() {
  const { notifications: pending } = await LocalNotifications.getPending()
  if (pending.length) await LocalNotifications.cancel({ notifications: pending.map(({ id }) => ({ id })) })
  reminders.scheduled = 0
  if (!enabled()) return
  reminders.denied = (await LocalNotifications.checkPermissions()).display !== 'granted'
  if (reminders.denied) return
  const list = plan()
  if (list.length) await LocalNotifications.schedule({ notifications: list.map((r, i) => notification(r, i + 1)) })
  reminders.scheduled = list.length
}

/** Une programmation à la fois : deux en parallèle pourraient laisser des rappels en double. */
let queue: Promise<void> = Promise.resolve()
const reprogram = () => (queue = queue.then(program).catch(() => {}))

let timer = 0
function later() {
  window.clearTimeout(timer)
  timer = window.setTimeout(reprogram, 1500)
}

/** Demande l'autorisation d'Android (une seule fenêtre ; ensuite, seuls les réglages du téléphone la changent). */
export async function allowReminders() {
  let { display } = await LocalNotifications.checkPermissions()
  if (display !== 'granted') display = (await LocalNotifications.requestPermissions()).display
  reminders.denied = display !== 'granted'
  return !reminders.denied
}

/** Envoie un rappel d'essai dans quelques secondes. */
export async function testReminder() {
  const r = { at: new Date(Date.now() + 5000), title: 'Rappel de Bubo Spents', body: 'Les rappels fonctionnent sur ce téléphone.', url: '/tabs/resume' }
  await LocalNotifications.schedule({ notifications: [notification(r, 9999)] })
}

export function startReminders() {
  if (!reminders.supported) return
  LocalNotifications.createChannel({ id: CHANNEL, name: 'Rappels', description: 'Charges, tâches et emprunts à échéance', importance: 4 }).catch(() => {})
  LocalNotifications.addListener('localNotificationActionPerformed', ({ notification: n }) => {
    const { url, month } = n.extra ?? {}
    // Rappel de la veille d'un 1er du mois : ce mois-là n'est pas encore affichable.
    if (month && month <= iso(new Date()).slice(0, 7)) depensesMonth.value = month
    if (typeof url === 'string' && url.startsWith('/tabs/')) void router.push(url)
  }).catch(() => {})
  // plan() lit les données et les réglages : il est réévalué dès que l'un d'eux change.
  watch(() => JSON.stringify(plan()), later)
  App.addListener('resume', later).catch(() => {})
  void reprogram()
}
