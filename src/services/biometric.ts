import { reactive } from 'vue'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { BiometricAuth, BiometryError, BiometryErrorType, BiometryType } from '@aparajita/capacitor-biometric-auth'
import { settings } from './settings'
import { session } from './session'

/**
 * Verrouillage de l'application par empreinte digitale ou reconnaissance du visage (Face ID sur iPhone).
 * - Réglage « Verrouiller l'application » dans Paramètres, seulement dans l'application installée (pas sur le web).
 * - À l'ouverture, puis au retour dans l'application après plus de LOCK_AFTER, un écran de verrouillage masque tout
 *   et demande l'empreinte ou le visage. Le code, le schéma ou le mot de passe du téléphone sont acceptés en secours.
 */
const LOCK_AFTER = 30_000

export const biometric = reactive({
  /** Application installée (Android ou iOS) : le réglage a un sens. */
  native: Capacitor.isNativePlatform(),
  /** Une empreinte ou un visage est enregistré sur l'appareil. */
  available: false,
  /** Le téléphone a un code, un schéma ou un mot de passe (secours possible). */
  deviceSecure: false,
  /** « l'empreinte », « Face ID », « le visage »… */
  label: "l'empreinte",
  locked: false,
  authenticating: false,
  error: '',
})

const labelOf = (type: BiometryType) => {
  switch (type) {
    case BiometryType.faceId: return 'Face ID'
    case BiometryType.touchId: return 'Touch ID'
    case BiometryType.faceAuthentication: return 'le visage'
    case BiometryType.irisAuthentication: return "l'iris"
    default: return "l'empreinte"
  }
}

export async function refreshBiometry() {
  if (!biometric.native) return
  try {
    const r = await BiometricAuth.checkBiometry()
    biometric.available = r.isAvailable
    biometric.deviceSecure = r.deviceIsSecure
    biometric.label = labelOf(r.biometryType)
  } catch {
    biometric.available = false
  }
}

/** Le verrouillage peut être activé : biométrie enregistrée, ou au moins un code sur le téléphone. */
export const canLock = () => biometric.native && (biometric.available || biometric.deviceSecure)
const lockEnabled = () => biometric.native && settings.biometricLock && !!session.token

const message = (e: unknown) => {
  const code = e instanceof BiometryError ? e.code : ''
  switch (code) {
    case BiometryErrorType.userCancel:
    case BiometryErrorType.appCancel:
    case BiometryErrorType.systemCancel:
      return ''
    case BiometryErrorType.biometryLockout:
      return 'Trop d’essais : réessayez dans un moment ou utilisez le code du téléphone.'
    case BiometryErrorType.biometryNotEnrolled:
    case BiometryErrorType.biometryNotAvailable:
      return 'Aucune empreinte ni visage enregistré : utilisez le code du téléphone.'
    case BiometryErrorType.passcodeNotSet:
    case BiometryErrorType.noDeviceCredential:
      return 'Le téléphone n’a ni code ni empreinte : ajoutez-en un dans ses réglages.'
    default:
      return 'Identification non reconnue. Réessayez.'
  }
}

/** Demande l'empreinte ou le visage (le code du téléphone en secours). Renvoie true si c'est bon. */
export async function authenticate(reason = 'Déverrouiller Bubo Spents'): Promise<boolean> {
  if (!biometric.native) return true
  if (biometric.authenticating) return false
  biometric.authenticating = true
  biometric.error = ''
  try {
    await BiometricAuth.authenticate({
      reason,
      cancelTitle: 'Annuler',
      allowDeviceCredential: true,
      iosFallbackTitle: 'Utiliser le code',
      androidTitle: 'Bubo Spents',
      androidSubtitle: reason,
      androidConfirmationRequired: false,
    })
    return true
  } catch (e) {
    biometric.error = message(e)
    return false
  } finally {
    // La saisie du code du téléphone fait passer l'application en arrière-plan : on attend son retour
    // avant d'écouter de nouveau les changements d'état, pour ne pas reverrouiller aussitôt.
    setTimeout(() => (biometric.authenticating = false), 1000)
  }
}

export async function unlock() {
  if (await authenticate()) biometric.locked = false
}

/** Active le verrouillage après une identification réussie (on vérifie que ça marche avant). */
export async function enableLock() {
  await refreshBiometry()
  if (!canLock()) return false
  const ok = await authenticate('Confirmez pour activer le verrouillage')
  if (ok) settings.biometricLock = true
  return ok
}

export function disableLock() {
  settings.biometricLock = false
  biometric.locked = false
}

let pausedAt = 0
let started = false

/** À appeler une fois les réglages et la session chargés. */
export function startBiometricLock() {
  if (started || !biometric.native) return
  started = true
  void refreshBiometry()
  if (lockEnabled()) biometric.locked = true

  App.addListener('appStateChange', ({ isActive }) => {
    if (biometric.authenticating) return
    if (!isActive) {
      pausedAt = Date.now()
      return
    }
    void refreshBiometry()
    if (lockEnabled() && pausedAt && Date.now() - pausedAt >= LOCK_AFTER) biometric.locked = true
    pausedAt = 0
  })
}
