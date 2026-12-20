import { reactive } from 'vue'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { BiometricAuth, BiometryError, BiometryErrorType, BiometryType } from '@aparajita/capacitor-biometric-auth'
import { settings } from './settings'
import { session } from './session'

/**
 * Verrouillage de l'application par empreinte digitale ou reconnaissance du visage.
 * - Application installée (Android, iPhone) : biométrie du téléphone, son code en secours.
 * - Version web (ordinateur) : Windows Hello (empreinte ou visage enregistrés dans Windows, code PIN en secours),
 *   Touch ID sur Mac, via WebAuthn. Une clé propre à cet appareil et à ce navigateur est créée à l'activation ;
 *   le déverrouillage demande au système de vérifier l'utilisateur avec cette clé.
 * - À l'ouverture, puis au retour dans l'application après plus de LOCK_AFTER (5 min sur le web), un écran de
 *   verrouillage masque tout et demande l'empreinte ou le visage.
 */
const LOCK_AFTER = 30_000
const LOCK_AFTER_WEB = 5 * 60_000

const isNative = Capacitor.isNativePlatform()
const webAuthn = !isNative && typeof window !== 'undefined' && !!window.PublicKeyCredential && window.isSecureContext
const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
const webLabel = /Windows/i.test(ua) ? 'Windows Hello' : /Macintosh|Mac OS X/i.test(ua) ? 'Touch ID' : "l'empreinte"
const webFallback = /Windows/i.test(ua) ? "le code PIN de l'ordinateur" : "le mot de passe de l'ordinateur"

export const biometric = reactive({
  /** Application installée (Android ou iOS). */
  native: isNative,
  /** Le verrouillage existe ici : application installée, ou navigateur avec WebAuthn (Windows Hello, Touch ID). */
  supported: isNative || webAuthn,
  /** Une empreinte ou un visage est enregistré sur l'appareil. */
  available: false,
  /** Le téléphone a un code, un schéma ou un mot de passe (secours possible). */
  deviceSecure: false,
  /** « l'empreinte », « Face ID », « le visage »… */
  label: isNative ? "l'empreinte" : webLabel,
  /** Secours accepté par le système : « le code du téléphone », « le code PIN de l'ordinateur »… */
  fallback: isNative ? 'le code du téléphone' : webFallback,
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
  if (webAuthn) {
    try {
      const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
      biometric.available = ok
      biometric.deviceSecure = ok
    } catch {
      biometric.available = false
      biometric.deviceSecure = false
    }
    return
  }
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
export const canLock = () => biometric.supported && (biometric.available || biometric.deviceSecure)
const lockEnabled = () =>
  biometric.supported && settings.biometricLock && !!session.token && (biometric.native || !!settings.webCredentialId)

// --- Web : WebAuthn (Windows Hello, Touch ID)

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))

const webMessage = (e: unknown) => {
  const name = e instanceof DOMException ? e.name : ''
  // Annulé, fenêtre fermée ou délai dépassé : pas de message.
  if (name === 'NotAllowedError' || name === 'AbortError') return ''
  if (name === 'InvalidStateError') return 'Une clé existe déjà pour cet appareil : réessayez.'
  if (name === 'NotSupportedError') return `${webLabel} n'est pas disponible dans ce navigateur.`
  if (name === 'SecurityError') return 'Le verrouillage demande une connexion sécurisée (https).'
  return 'Identification non reconnue. Réessayez.'
}

/** Crée la clé de cet appareil, protégée par Windows Hello (ou Touch ID). */
async function registerWebKey(): Promise<boolean> {
  const user = session.user
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'Bubo Spents', id: location.hostname },
      user: {
        id: new TextEncoder().encode(`bubo-${user?.id ?? 'local'}`),
        name: user?.email || 'Bubo Spents',
        displayName: user?.name || 'Bubo Spents',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) return false
  settings.webCredentialId = b64url(cred.rawId)
  return true
}

/** Demande à Windows de vérifier l'utilisateur (empreinte, visage ou code PIN) avec la clé de cet appareil. */
async function verifyWebKey(): Promise<boolean> {
  if (!settings.webCredentialId) return false
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: fromB64url(settings.webCredentialId), transports: ['internal'] }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })
  return !!cred
}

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
  if (webAuthn) {
    if (biometric.authenticating) return false
    biometric.authenticating = true
    biometric.error = ''
    try {
      const ok = await verifyWebKey()
      if (!ok) biometric.error = 'Identification non reconnue. Réessayez.'
      return ok
    } catch (e) {
      biometric.error = webMessage(e)
      return false
    } finally {
      biometric.authenticating = false
    }
  }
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
  if (webAuthn) {
    // Sur le web, l'activation crée la clé : Windows demande déjà l'empreinte (ou le code PIN) à ce moment-là.
    biometric.authenticating = true
    biometric.error = ''
    try {
      const ok = await registerWebKey()
      if (ok) settings.biometricLock = true
      return ok
    } catch (e) {
      biometric.error = webMessage(e)
      return false
    } finally {
      biometric.authenticating = false
    }
  }
  const ok = await authenticate('Confirmez pour activer le verrouillage')
  if (ok) settings.biometricLock = true
  return ok
}

export function disableLock() {
  settings.biometricLock = false
  settings.webCredentialId = ''
  biometric.locked = false
}

let pausedAt = 0
let started = false

/** À appeler une fois les réglages et la session chargés. */
export function startBiometricLock() {
  if (started || !biometric.supported) return
  started = true
  void refreshBiometry()
  if (lockEnabled()) biometric.locked = true

  if (webAuthn) {
    // Onglet masqué ou fenêtre réduite plus de 5 minutes : on reverrouille au retour.
    document.addEventListener('visibilitychange', () => {
      if (biometric.authenticating) return
      if (document.visibilityState === 'hidden') {
        pausedAt = Date.now()
        return
      }
      if (lockEnabled() && pausedAt && Date.now() - pausedAt >= LOCK_AFTER_WEB) biometric.locked = true
      pausedAt = 0
    })
    return
  }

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
