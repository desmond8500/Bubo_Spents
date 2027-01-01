<template>
  <ion-page>
    <app-header title="Paramètres" back="/tabs/resume" />

    <ion-content>
      <!-- Compte : toucher la carte pour changer le mot de passe. -->
      <ion-list inset class="profile">
        <ion-item button detail @click="openPassword()">
          <div slot="start" class="avatar-initials big">{{ initials }}</div>
          <ion-label>
            <h2>{{ session.user?.name }}</h2>
            <span class="role-badge" :class="{ admin: session.user?.role === 'admin' }">
              {{ roleLabel[session.user?.role ?? 'membre'] }}
            </span>
            <p>{{ session.user?.email }}</p>
          </ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-item>
          <ion-icon slot="start" :icon="brushOutline" />
          <ion-select v-model="settings.theme" label="Apparence" interface="action-sheet" cancel-text="Annuler">
            <ion-select-option v-for="t in THEMES" :key="t.value" :value="t.value">{{ t.label }}</ion-select-option>
          </ion-select>
        </ion-item>
        <ion-item>
          <ion-icon slot="start" :icon="cashOutline" />
          <ion-input
            v-model="settings.currency"
            label="Devise"
            class="currency"
            placeholder="FCFA"
          />
        </ion-item>
        <ion-item v-if="biometric.supported">
          <ion-icon slot="start" :icon="fingerPrint" />
          <ion-toggle
            :checked="settings.biometricLock"
            :disabled="!canLock() || biometric.authenticating"
            @ion-change="onLockToggle"
          >
            <ion-label class="ion-text-wrap">
              Verrouillage biométrique
              <p v-if="biometric.native">{{ biometric.label }}, à l'ouverture et après 30 s ailleurs. Le code du téléphone reste possible.</p>
              <p v-else>{{ biometric.label }} (empreinte ou visage), à l'ouverture et après 5 min ailleurs. {{ cap(biometric.fallback) }} reste possible.</p>
            </ion-label>
          </ion-toggle>
        </ion-item>
        <ion-item v-if="biometric.supported && !canLock()">
          <ion-label color="medium" class="ion-text-wrap">
            <template v-if="biometric.native">Enregistrez une empreinte, un visage ou un code dans les réglages du téléphone pour activer le verrouillage.</template>
            <template v-else>Configurez Windows Hello (Paramètres Windows › Comptes › Options de connexion : empreinte digitale et code PIN) pour activer le verrouillage.</template>
          </ion-label>
        </ion-item>
        <ion-item v-if="!biometric.supported">
          <ion-icon slot="start" :icon="fingerPrint" />
          <ion-toggle :checked="false" disabled>
            <ion-label class="ion-text-wrap">
              Verrouillage biométrique
              <p>Non disponible dans ce navigateur : utilisez Chrome, Edge ou Firefox récent, en https.</p>
            </ion-label>
          </ion-toggle>
        </ion-item>
      </ion-list>

      <h2 class="section-title">Rappels</h2>
      <ion-list inset>
        <template v-if="reminders.supported">
          <ion-item v-for="t in RAPPELS" :key="t.key">
            <ion-icon slot="start" :icon="t.icon" />
            <ion-toggle :checked="settings[t.key]" @ion-change="onReminderToggle(t.key, $event)">
              <ion-label class="ion-text-wrap">
                {{ t.label }}
                <p>{{ t.hint }}</p>
              </ion-label>
            </ion-toggle>
          </ion-item>
          <template v-if="remindersOn">
            <ion-item>
              <ion-icon slot="start" :icon="alarmOutline" />
              <ion-input
                class="currency"
                type="time"
                label="Heure des rappels"
                :value="settings.rappelsHeure"
                @ion-change="settings.rappelsHeure = String($event.detail.value || '09:00')"
              />
            </ion-item>
            <ion-item v-if="reminders.denied">
              <ion-label color="danger" class="ion-text-wrap">{{ REFUS }}</ion-label>
            </ion-item>
            <ion-item v-else button :detail="false" @click="onTestReminder">
              <ion-icon slot="start" :icon="notificationsOutline" />
              <ion-label>
                <h3>Essayer</h3>
                <p>{{ reminders.scheduled ? nb(reminders.scheduled, 'rappel programmé', 'rappels programmés') : 'Aucun rappel à venir' }}</p>
              </ion-label>
            </ion-item>
          </template>
        </template>
        <ion-item v-else>
          <ion-icon slot="start" :icon="notificationsOutline" />
          <ion-label color="medium" class="ion-text-wrap">Disponibles dans l'application Android : un navigateur fermé ne peut pas envoyer de rappel.</ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-item button :detail="false" :disabled="state.syncing" @click="sync">
          <ion-icon slot="start" :icon="syncOutline" />
          <ion-label>
            <h3>Synchronisation</h3>
            <p>{{ state.syncing ? 'En cours…' : `Dernière : ${lastSync}` }}<template v-if="pendingCount()"> · {{ pendingCount() }} en attente</template></p>
          </ion-label>
          <ion-icon slot="end" :icon="chevronForward" class="chev" />
        </ion-item>
        <ion-item v-if="state.error">
          <ion-label :color="state.offline ? 'medium' : 'danger'" class="ion-text-wrap">{{ state.error }}</ion-label>
        </ion-item>
        <ion-item>
          <ion-icon slot="start" :icon="timerOutline" />
          <ion-toggle :checked="settings.autoSync" @ion-change="settings.autoSync = $event.detail.checked">
            Synchro automatique (8 h)
          </ion-toggle>
        </ion-item>
        <ion-item button router-link="/settings/backups" detail>
          <ion-icon slot="start" :icon="serverOutline" />
          <ion-label>Sauvegardes</ion-label>
        </ion-item>
        <ion-item v-if="canCreate('articles')" button router-link="/settings/import" detail>
          <ion-icon slot="start" :icon="documentTextOutline" />
          <ion-label>Import CSV</ion-label>
        </ion-item>
        <ion-item v-if="isAdmin()" button router-link="/settings/users" detail>
          <ion-icon slot="start" :icon="peopleOutline" />
          <ion-label>Utilisateurs</ion-label>
        </ion-item>
        <ion-item v-if="isAdmin()" button router-link="/settings/journal" detail>
          <ion-icon slot="start" :icon="readerOutline" />
          <ion-label>Journal d'activité</ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-item button :detail="false" @click="openPassword()">
          <ion-icon slot="start" :icon="keyOutline" />
          <ion-label>Changer le mot de passe</ion-label>
        </ion-item>
        <ion-item>
          <ion-icon slot="start" :icon="globeOutline" />
          <ion-input
            v-model="settings.apiUrl"
            label="Serveur (URL de l'API)"
            label-placement="stacked"
            type="url"
            :placeholder="DEFAULT_API_URL"
            autocapitalize="off"
          />
        </ion-item>
        <ion-item button :detail="false" :disabled="testing" @click="testConnection">
          <ion-icon slot="start" :icon="wifiOutline" />
          <ion-label>Tester la connexion</ion-label>
        </ion-item>
        <ion-item button :detail="false" @click="confirmClear">
          <ion-icon slot="start" :icon="trashOutline" color="danger" />
          <ion-label color="danger">Effacer les données locales</ion-label>
        </ion-item>
      </ion-list>
      <ion-note class="server-note">
        Sur un téléphone, « localhost » désigne le téléphone lui-même : saisissez l'adresse du serveur
        (par exemple http://192.168.1.10:8000/api).
      </ion-note>

      <ion-list inset>
        <ion-item button :detail="false" class="logout" @click="confirmLogout">
          <ion-icon slot="start" :icon="logOutOutline" color="danger" />
          <ion-label color="danger">Déconnexion</ion-label>
        </ion-item>
      </ion-list>

      <p class="version">Version {{ appVersion }} · {{ buildLabel }}</p>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  IonPage, IonContent, IonList, IonItem, IonLabel, IonInput, IonIcon, IonNote, IonSelect, IonSelectOption, IonToggle, alertController, toastController,
} from '@ionic/vue'
import {
  alarmOutline, brushOutline, calendarOutline, cashOutline, checkboxOutline, chevronForward, notificationsOutline, swapHorizontalOutline, documentTextOutline, fingerPrint, globeOutline, keyOutline, logOutOutline,
  peopleOutline, readerOutline, serverOutline, syncOutline, timerOutline, trashOutline, wifiOutline,
} from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import { useRouter } from 'vue-router'
import { api } from '../services/api'
import { changePassword, errorMessage, logout } from '../services/auth'
import { roleLabel, session } from '../services/session'
import { canCreate, isAdmin } from '../services/permissions'
import { DEFAULT_API_URL, settings } from '../services/settings'
import { clearLocal, pendingCount, state, sync } from '../services/store'
import { appBuildDate, appVersion } from '../services/updates'
import { authenticate, biometric, canLock, disableLock, enableLock, refreshBiometry } from '../services/biometric'
import { nb } from '../services/text'
import { allowReminders, reminders, testReminder } from '../services/reminders'
import { THEMES } from '../services/theme'

const router = useRouter()
const initials = computed(() => {
  const words = String(session.user?.name ?? '?').split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()
})
/** Permet de vérifier que l'appareil a bien reçu le dernier déploiement. */
const buildLabel = new Date(appBuildDate).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
const testing = ref(false)

onMounted(refreshBiometry)
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Activer demande d'abord l'empreinte ou le visage : si ça échoue, l'interrupteur revient en arrière. */
async function onLockToggle(ev: CustomEvent) {
  const toggle = ev.target as HTMLIonToggleElement
  if (!ev.detail.checked) {
    if (!settings.biometricLock) return
    if (await authenticate('Confirmez pour désactiver le verrouillage')) disableLock()
    else toggle.checked = true
    return
  }
  if (settings.biometricLock) return
  if (await enableLock()) await toast(`Verrouillage avec ${biometric.label} activé`, 'success')
  else {
    toggle.checked = false
    if (biometric.error) await toast(biometric.error, 'danger')
  }
}

// --- Rappels sur le téléphone
const RAPPELS = [
  { key: 'rappelsCharges', label: 'Charges mensuelles', hint: 'La veille et le jour même, si elles ne sont pas payées', icon: calendarOutline },
  { key: 'rappelsTaches', label: "Tâches d'événement", hint: 'La veille de leur date', icon: checkboxOutline },
  { key: 'rappelsEmprunts', label: 'Emprunts et prêts', hint: 'La veille et le jour du remboursement prévu', icon: swapHorizontalOutline },
] as const
const REFUS = 'Les notifications sont bloquées : autorisez-les dans les réglages du téléphone (Applications > Bubo Spents > Notifications).'
const remindersOn = computed(() => RAPPELS.some((t) => settings[t.key]))

async function onReminderToggle(key: (typeof RAPPELS)[number]['key'], ev: CustomEvent) {
  const on = !!ev.detail.checked
  if (on === settings[key]) return
  if (on && !(await allowReminders().catch(() => false))) {
    ;(ev.target as HTMLIonToggleElement).checked = false
    await toast(REFUS, 'danger')
    return
  }
  settings[key] = on
}
async function onTestReminder() {
  try {
    await testReminder()
    await toast('Un rappel arrive dans quelques secondes', 'success')
  } catch {
    await toast("Le rappel d'essai n'a pas pu être envoyé", 'danger')
  }
}

async function confirmLogout() {
  const pending = pendingCount()
  const alert = await alertController.create({
    header: 'Se déconnecter ?',
    message:
      pending > 0
        ? `${nb(pending, "élément n'est pas encore synchronisé", 'éléments ne sont pas encore synchronisés')}. Tout reste sur cet appareil et sera envoyé à la prochaine connexion avec le même compte.`
        : 'Vos données restent disponibles sur le serveur.',
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      {
        text: 'Se déconnecter',
        role: 'destructive',
        handler: async () => {
          await logout()
          router.replace('/login')
        },
      },
    ],
  })
  await alert.present()
}

/** Changer son mot de passe : actuel, nouveau, confirmation (les autres appareils sont déconnectés). */
async function openPassword(previous?: { current: string; password: string; confirm: string }, problem = '') {
  const alert = await alertController.create({
    header: 'Changer le mot de passe',
    message: problem || 'Vos autres appareils connectés seront déconnectés.',
    cssClass: problem ? 'alert-error' : undefined,
    inputs: [
      { name: 'current', type: 'password', placeholder: 'Mot de passe actuel', value: previous?.current, attributes: { autocomplete: 'current-password' } },
      { name: 'password', type: 'password', placeholder: 'Nouveau (8 caractères au moins)', value: previous?.password, attributes: { autocomplete: 'new-password' } },
      { name: 'confirm', type: 'password', placeholder: 'Confirmer le nouveau', value: previous?.confirm, attributes: { autocomplete: 'new-password' } },
    ],
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      {
        text: 'Changer',
        handler: (v: { current: string; password: string; confirm: string }) => {
          void submitPassword(v)
        },
      },
    ],
  })
  await alert.present()
}

async function submitPassword(v: { current: string; password: string; confirm: string }) {
  if (!v.current || v.password.length < 8) return openPassword(v, 'Saisissez le mot de passe actuel et un nouveau de 8 caractères au moins.')
  if (v.password !== v.confirm) return openPassword(v, 'Les deux nouveaux mots de passe ne sont pas identiques.')
  try {
    await changePassword(v.current, v.password)
    await toast('Mot de passe changé', 'success')
  } catch (e) {
    await openPassword(v, errorMessage(e))
  }
}

const lastSync = computed(() =>
  state.lastSync ? new Date(state.lastSync).toLocaleString('fr-FR') : 'Jamais',
)

async function toast(message: string, color: 'success' | 'danger') {
  const t = await toastController.create({ message, color, duration: 2500, position: 'bottom' })
  await t.present()
}

async function testConnection() {
  testing.value = true
  try {
    await api.get('/marques')
    await toast('Connexion réussie', 'success')
  } catch (e: any) {
    await toast(e?.response ? `Le serveur a répondu : erreur ${e.response.status}` : 'Serveur injoignable', 'danger')
  } finally {
    testing.value = false
  }
}

async function confirmClear() {
  const pending = pendingCount()
  const alert = await alertController.create({
    header: 'Effacer les données locales ?',
    message:
      (pending > 0 ? `${nb(pending, 'élément non synchronisé sera perdu', 'éléments non synchronisés seront perdus')}. ` : '') +
      'Les données déjà synchronisées pourront être récupérées depuis le serveur. Une copie est gardée dans les sauvegardes.',
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Effacer', role: 'destructive', handler: () => clearLocal() },
    ],
  })
  await alert.present()
}
</script>

<style scoped>
.profile ion-item { --min-height: 92px; }
.avatar-initials.big { width: 64px; height: 64px; font-size: 22px; margin: 10px 16px 10px 0; }
.profile h2 { font-size: 21px !important; margin-bottom: 6px; }
.profile p { margin-top: 6px; }
ion-item ion-icon[slot='start'] { font-size: 24px; margin-inline-end: 16px; color: var(--ion-text-color); }
ion-item ion-icon[slot='start'][color='danger'] { color: var(--ion-color-danger); }
ion-item { font-size: 17px; --min-height: 58px; }
ion-note[slot='end'] { font-size: 16px; }
/* Les explications sous un interrupteur vont à la ligne au lieu d'être coupées. */
ion-toggle::part(label) { white-space: normal; margin-block: 10px; }
ion-toggle ion-label, ion-toggle ion-label p { white-space: normal; overflow: visible; }
.currency { text-align: end; --placeholder-color: var(--ion-color-medium); }
.logout { font-weight: 700; }
.server-note { display: block; margin: -4px 32px 14px; font-size: 12px; }
.version {
  margin: 8px 0 24px;
  text-align: center;
  font-size: 12px;
  color: var(--ion-color-medium);
}
</style>
