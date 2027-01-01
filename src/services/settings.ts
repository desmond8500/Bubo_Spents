import { reactive, watch } from 'vue'
import { Preferences } from '@capacitor/preferences'

export const DEFAULT_API_URL: string = import.meta.env.VITE_API_URL || 'https://buboserver.yonkou.info/api'

const KEY = 'bubo_spents_settings'

export const settings = reactive({
  /** Vide = adresse par défaut (VITE_API_URL). */
  apiUrl: '',
  currency: 'FCFA',
  /** Apparence de cet appareil : systeme, clair ou sombre (voir services/theme). */
  theme: 'systeme' as 'systeme' | 'clair' | 'sombre',
  /** Rappels sur le téléphone (services/reminders), désactivés au départ ; heure d'envoi « HH:MM ». */
  rappelsCharges: false,
  rappelsTaches: false,
  rappelsEmprunts: false,
  rappelsHeure: '09:00',
  /** Synchronisation automatique toutes les 8 heures. */
  autoSync: true,
  /** Verrouillage par empreinte ou visage (application installée, ou Windows Hello / Touch ID sur le web). */
  biometricLock: false,
  /** Web : identifiant de la clé WebAuthn créée pour ce navigateur (vide = pas de clé). */
  webCredentialId: '',
})

let loaded = false

export async function loadSettings() {
  try {
    const { value } = await Preferences.get({ key: KEY })
    if (value) Object.assign(settings, JSON.parse(value))
  } catch {
    // réglages illisibles : on garde les valeurs par défaut
  }
  loaded = true
}

watch(
  settings,
  () => {
    if (loaded) Preferences.set({ key: KEY, value: JSON.stringify(settings) })
  },
  { deep: true },
)

export const apiBaseUrl = () => (settings.apiUrl.trim() || DEFAULT_API_URL).replace(/\/+$/, '')
