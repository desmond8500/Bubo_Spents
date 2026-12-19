import { Capacitor } from '@capacitor/core'

/**
 * Version web installable (PWA), en particulier sur iPhone et iPad.
 *
 * Sur iOS, il n'y a pas de bouton « Installer » : il faut passer par Partager > « Sur l'écran d'accueil ».
 * Installer compte vraiment sur iOS : dans un simple onglet de Safari, les données locales (dépenses pas encore
 * synchronisées, sauvegardes) peuvent être effacées par le système après 7 jours sans visite. Une fois l'application
 * sur l'écran d'accueil, elle a son propre stockage, qui n'est pas effacé de cette façon, et s'ouvre hors ligne.
 */

export const isWeb = !Capacitor.isNativePlatform()

/** iPhone, iPod ou iPad (les iPad récents se présentent comme un Mac avec écran tactile). */
export const isIos = (() => {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
})()

/** L'application est ouverte depuis l'écran d'accueil (et non dans un onglet du navigateur). */
export function isStandalone() {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}

const HINT_KEY = 'bubo_spents_ios_install_hint'

/** Proposer d'installer l'application : web sur iOS, pas encore installée, et le message n'a pas été fermé. */
export function shouldShowIosInstallHint() {
  if (!isWeb || !isIos || isStandalone()) return false
  try {
    return localStorage.getItem(HINT_KEY) !== 'dismissed'
  } catch {
    return true
  }
}

export function dismissIosInstallHint() {
  try {
    localStorage.setItem(HINT_KEY, 'dismissed')
  } catch {
    // stockage indisponible (navigation privée) : le message reviendra à la prochaine ouverture
  }
}

/**
 * Demande au navigateur de ne pas effacer les données locales quand l'espace manque.
 * Sans effet visible (aucune question à l'utilisateur sur Safari) ; ignoré là où ce n'est pas pris en charge.
 */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return
    await navigator.storage?.persist?.()
  } catch {
    // pas pris en charge
  }
}

/**
 * Partage d'un fichier par la feuille de partage du système (iOS : « Enregistrer dans Fichiers », AirDrop, Mail…).
 * Renvoie false si ce n'est pas possible ici, pour que l'appelant passe au téléchargement classique.
 */
export async function shareFile(name: string, content: string, type: string, title: string): Promise<boolean> {
  if (!isIos || typeof File === 'undefined' || !navigator.canShare) return false
  const file = new File([content], name, { type })
  if (!navigator.canShare({ files: [file] })) return false
  try {
    await navigator.share({ files: [file], title })
    return true
  } catch (e) {
    // Fenêtre de partage fermée par l'utilisateur : rien à faire, surtout pas de téléchargement en plus.
    if (e instanceof DOMException && e.name === 'AbortError') return true
    // Autre refus (geste utilisateur expiré…) : téléchargement classique.
    return false
  }
}
