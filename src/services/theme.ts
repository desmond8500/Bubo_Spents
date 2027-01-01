import { watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { settings } from './settings'

/**
 * Apparence : suit l'appareil, ou reste claire ou sombre. Propre à chaque appareil (réglage non synchronisé).
 * Le thème sombre est la classe `ion-palette-dark` sur <html> ; index.html la pose avant le premier affichage
 * d'après la copie du choix dans localStorage, pour éviter un éclair blanc.
 */
export type Theme = 'systeme' | 'clair' | 'sombre'

export const THEMES: Array<{ value: Theme; label: string }> = [
  { value: 'systeme', label: 'Système' },
  { value: 'clair', label: 'Clair' },
  { value: 'sombre', label: 'Sombre' },
]

/** Couleur de l'en-tête (--bubo-page), reprise par la barre d'état ; mêmes valeurs dans index.html. */
const PAGE = { clair: '#f7f5f0', sombre: '#111329' }
const CACHE = 'bubo_spents_theme'
const system = window.matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const dark = settings.theme === 'sombre' || (settings.theme !== 'clair' && system.matches)
  const color = dark ? PAGE.sombre : PAGE.clair
  const root = document.documentElement
  root.classList.toggle('ion-palette-dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color))
  try {
    localStorage.setItem(CACHE, settings.theme)
  } catch {
    // stockage indisponible : le thème s'applique un instant après l'ouverture
  }
  if (Capacitor.getPlatform() === 'android') {
    // « Dark » = icônes claires, pour un fond sombre. La couleur de fond est ignorée depuis Android 15 (bord à bord).
    StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {})
    StatusBar.setBackgroundColor({ color }).catch(() => {})
  }
}

/** À appeler une fois les réglages chargés. */
export function startTheme() {
  apply()
  watch(() => settings.theme, apply)
  system.addEventListener('change', apply)
}
