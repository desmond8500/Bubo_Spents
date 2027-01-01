import { api } from './api'
import { errorMessage } from './auth'
import type { Row } from './entities'
import { forget, lookup, patchLocal, state, sync } from './store'
import { session } from './session'

/**
 * Partage d'un événement avec un autre utilisateur, choisi dans la liste des comptes de l'application.
 * Le serveur ajoute à chaque événement : `droit` (proprietaire, modification, lecture), `proprietaire` (id, nom)
 * et, pour le propriétaire seulement, `partages` (les personnes qui y ont accès).
 * Le partage porte aussi sur les dépenses, les participations et les listes. Il demande une connexion ; les
 * modifications de chacun arrivent chez l'autre à la synchronisation.
 */
export type Droit = 'lecture' | 'modification'

export const DROITS: Array<{ value: Droit; label: string; hint: string }> = [
  { value: 'lecture', label: 'Peut consulter', hint: 'Voit tout, ne change rien' },
  { value: 'modification', label: 'Peut modifier', hint: 'Ajoute et corrige, sans pouvoir supprimer l’événement' },
]

export interface Partage {
  id: number
  name: string
  droit: Droit
}

/** Compte de l'application proposé pour un partage ; `indice` (e-mail masqué) distingue les homonymes. */
export interface Compte {
  id: number
  name: string
  indice: string | null
}

/** Les autres comptes de l'application (connexion nécessaire). */
export const fetchComptes = async () => (await api.get<Compte[]>('/utilisateurs')).data

/** Événement d'un autre utilisateur, partagé avec moi. */
export const isSharedWithMe = (e: Row) => !!e.droit && e.droit !== 'proprietaire'
export const sharesOf = (e: Row): Partage[] => (Array.isArray(e.partages) ? e.partages : [])

/** « Partagé par Awa », « Partagé avec Moussa », « Partagé avec 3 personnes » ou rien. */
export function shareLabel(e: Row): string {
  if (isSharedWithMe(e)) return `Partagé par ${e.proprietaire?.name ?? 'un autre utilisateur'}`
  const list = sharesOf(e)
  if (!list.length) return ''
  return `Partagé avec ${list.length === 1 ? list[0].name : `${list.length} personnes`}`
}

/** Erreur lisible ; une route inconnue signifie que le serveur n'a pas encore cette fonction. */
export function shareError(e: any): string {
  if (e?.response?.status === 404 && /route/i.test(String(e.response.data?.message ?? ''))) {
    return "Le serveur ne connaît pas encore le partage : il doit être mis à jour."
  }
  return e?.response || e?.isAxiosError ? errorMessage(e) : e?.message ?? 'Partage impossible.'
}

/** Partage l'événement ou change le droit d'une personne. Un événement encore inconnu du serveur est d'abord envoyé. */
export async function shareEvent(uuid: string, userId: number, droit: Droit) {
  if (!lookup('evenements', uuid)?.server) {
    await sync()
    if (!lookup('evenements', uuid)?.server) {
      throw new Error(state.error ?? "L'événement n'a pas pu être envoyé au serveur. Synchronisez puis réessayez.")
    }
  }
  const { data } = await api.post<{ partages: Partage[] }>(`/evenements/${uuid}/partages`, { user_id: userId, droit })
  await patchLocal('evenements', uuid, { partages: data.partages })
}

/** Retire l'accès d'une personne (propriétaire). */
export async function unshareEvent(uuid: string, userId: number) {
  const { data } = await api.delete<{ partages: Partage[] }>(`/evenements/${uuid}/partages/${userId}`)
  await patchLocal('evenements', uuid, { partages: data.partages })
}

/** Quitte un événement partagé avec moi : il disparaît de l'appareil, rien n'est supprimé chez son propriétaire. */
export async function leaveEvent(uuid: string) {
  await api.delete(`/evenements/${uuid}/partages/${session.user?.id}`)
  for (const key of ['depenses_evenements', 'participations_evenements', 'taches_evenements'] as const) {
    await forget(key, (r) => r.evenement_uuid === uuid)
  }
  await forget('evenements', (r) => r.uuid === uuid)
}
