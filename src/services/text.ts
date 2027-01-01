/** Nombre et nom accordé : « 1 article », « 3 articles » (en français, 0 et 1 sont au singulier). */
export const nb = (n: number, singulier: string, pluriel = `${singulier}s`) =>
  `${new Intl.NumberFormat('fr-FR').format(n)} ${Math.abs(n) < 2 ? singulier : pluriel}`

const GARDEES = 'Vos données sont gardées sur cet appareil'

/** Échec de synchronisation expliqué simplement ; `offline` : rien d'anormal, l'envoi se fera plus tard. */
export function syncFailure(err: any): { message: string; offline: boolean } {
  const status = err?.response?.status
  if (status === 401) return { message: 'Votre session a expiré : reconnectez-vous pour synchroniser.', offline: false }
  if (status === 429) return { message: `Trop de demandes au serveur. ${GARDEES} : réessayez dans une minute.`, offline: false }
  if (status >= 500) return { message: `Le serveur a un problème (erreur ${status}). ${GARDEES} : réessayez plus tard.`, offline: false }
  if (status) {
    const detail = err.response.data?.message
    return { message: `Le serveur a refusé l'envoi${detail ? ` : ${detail}` : ` (erreur ${status})`}`, offline: false }
  }
  if (err?.isAxiosError) {
    return navigator.onLine === false
      ? { message: `Hors ligne. ${GARDEES} et seront envoyées plus tard.`, offline: true }
      : { message: `Serveur injoignable. ${GARDEES} : réessayez plus tard.`, offline: true }
  }
  return { message: `Synchronisation impossible${err?.message ? ` : ${err.message}` : '.'}`, offline: false }
}
