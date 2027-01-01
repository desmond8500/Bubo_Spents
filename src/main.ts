import { createApp } from 'vue'
import { Capacitor } from '@capacitor/core'
import { IonicVue } from '@ionic/vue'
import App from './App.vue'
import router from './router'
import { init, startAutoSync, state } from './services/store'
import { dailyBackup } from './services/backup'
import { loadSettings } from './services/settings'
import { startCapAlerts } from './services/caps'
import { startReminders } from './services/reminders'
import { startTheme } from './services/theme'
import { startBiometricLock } from './services/biometric'
// Statut des emprunts tenu à jour quand on ajoute ou supprime un remboursement.
import './services/loans'
import { announceUpdate, reloadOnStaleChunks, setupAutoUpdate } from './services/updates'
import { requestPersistentStorage } from './services/pwa'

import '@ionic/vue/css/core.css'
import '@ionic/vue/css/normalize.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
import '@ionic/vue/css/padding.css'
import '@ionic/vue/css/flex-utils.css'
import '@ionic/vue/css/display.css'
import '@ionic/vue/css/palettes/dark.class.css'
import './theme/variables.css'

const app = createApp(App).use(IonicVue, { mode: 'ios' }).use(router)

const isWebBuild = import.meta.env.PROD && !Capacitor.isNativePlatform()

Promise.all([router.isReady(), loadSettings(), init()]).then(() => {
  startTheme()
  // Verrouillé avant même le premier affichage si l'empreinte ou le visage est demandé.
  startBiometricLock()
  app.mount('#app')
  startReminders()
  startCapAlerts()
  // Copie quotidienne des données locales (avant la synchro automatique, qui fait aussi la sienne).
  void dailyBackup(state).finally(startAutoSync)
  if (isWebBuild) announceUpdate()
})

// PWA (version web uniquement, pas dans l'application Android) : ouverture hors ligne et mise à jour automatique
// à chaque déploiement.
if (isWebBuild) {
  setupAutoUpdate()
  reloadOnStaleChunks()
  // Les données sont d'abord locales : demander au navigateur de ne pas les effacer (iOS, Safari, Chrome).
  void requestPersistentStorage()
}
