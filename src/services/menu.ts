import { reactive } from 'vue'
import { Preferences } from '@capacitor/preferences'
import type { Row } from './entities'
import { visible } from './store'

/** Repas proposés chaque jour. */
export type Moment = 'petit_dejeuner' | 'dejeuner' | 'diner' | 'fete'

/** Le repas de fête est un menu complet : une recette par type de plat (quand il y en a). */
export const FETE_COURSES = ['entree', 'plat', 'dessert', 'boisson'] as const

/** Créneau proposé : un repas, ou un plat du menu de fête (« fete:dessert »). */
export type Slot = Exclude<Moment, 'fete'> | `fete:${(typeof FETE_COURSES)[number]}`

const STORAGE = 'bubo_spents_menu'

/**
 * Nombre de fois qu'on a demandé « une autre idée » pour un créneau un jour donné (clé « AAAA-MM-JJ|créneau »).
 * Gardé sur l'appareil pour que la proposition ne change pas en rouvrant l'application.
 */
const skips = reactive<Record<string, number>>({})

export async function loadMenu() {
  const { value } = await Preferences.get({ key: STORAGE })
  const saved: Record<string, number> = value ? JSON.parse(value) : {}
  // On ne garde que les 30 derniers jours.
  const limit = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  for (const [k, n] of Object.entries(saved)) if (k.slice(0, 10) >= limit) skips[k] = n
}

/** Hachage FNV-1a : un ordre « au hasard » mais identique pour un même jour. */
function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const moments = (r: Row): string[] => (Array.isArray(r.moments) ? r.moments : [])

/** Recettes possibles pour un créneau. */
export function candidates(slot: Slot): Row[] {
  const all = visible('recettes')
  if (slot.startsWith('fete:')) {
    const course = slot.slice(5)
    return all.filter((r) => moments(r).includes('fete') && (r.type_plat || 'plat') === course)
  }
  return all.filter((r) => moments(r).includes(slot))
}

/** Créneaux du menu de fête qui ont au moins une recette (le plat d'abord, même vide, pour inviter à en ajouter). */
export function feteSlots(): Slot[] {
  return FETE_COURSES.map((c) => `fete:${c}` as Slot).filter((s) => s === 'fete:plat' || candidates(s).length > 0)
}

const ORDER: Slot[] = ['petit_dejeuner', 'dejeuner', 'diner', ...FETE_COURSES.map((c) => `fete:${c}` as Slot)]

/** Menus calculés à la suite à partir d'un jour fixe : la veille est toujours celle qui a été affichée. */
const CYCLE = 14

const dayNumber = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

/**
 * Menu d'un jour. L'ordre des recettes est tiré du jour : il change chaque jour mais reste le même toute la journée.
 * Une recette n'est proposée qu'une fois par jour (pas la même au déjeuner et au dîner) et, si possible,
 * pas au même repas que la veille. « Une autre idée » avance dans la liste.
 */
export function dayMenu(day: string): Partial<Record<Slot, Row>> {
  const n = dayNumber(day)
  let veille: Partial<Record<Slot, Row>> = {}
  let menu: Partial<Record<Slot, Row>> = {}
  for (let k = n - (((n % CYCLE) + CYCLE) % CYCLE); k <= n; k++) {
    menu = menuFor(shiftDay(day, k - n), veille)
    veille = menu
  }
  return menu
}

function menuFor(day: string, veille: Partial<Record<Slot, Row>>): Partial<Record<Slot, Row>> {
  const used = new Set<string>()
  const menu: Partial<Record<Slot, Row>> = {}

  for (const slot of ORDER) {
    const list = candidates(slot)
    if (!list.length) continue
    const sorted = [...list].sort((a, b) => hash(`${day}|${slot}|${a.uuid}`) - hash(`${day}|${slot}|${b.uuid}`))
    // D'abord les recettes ni servies plus tôt dans la journée ni proposées hier, puis celle d'hier ;
    // « une autre idée » parcourt toute cette liste.
    const notToday = sorted.filter((r) => !used.has(r.uuid))
    const ordered = [
      ...notToday.filter((r) => r.uuid !== veille[slot]?.uuid),
      ...notToday.filter((r) => r.uuid === veille[slot]?.uuid),
    ]
    const pool = ordered.length ? ordered : sorted
    const pick = pool[(skips[`${day}|${slot}`] ?? 0) % pool.length]
    menu[slot] = pick
    used.add(pick.uuid)
  }
  return menu
}

/** « Une autre idée » : passe à la recette suivante pour ce créneau, ce jour-là. */
export async function nextIdea(day: string, slot: Slot) {
  const key = `${day}|${slot}`
  skips[key] = (skips[key] ?? 0) + 1
  await Preferences.set({ key: STORAGE, value: JSON.stringify(skips) })
}

/** Date locale « AAAA-MM-JJ ». */
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function shiftDay(day: string, delta: number) {
  const [y, m, d] = day.split('-').map(Number)
  return isoDay(new Date(y, m - 1, d + delta))
}
