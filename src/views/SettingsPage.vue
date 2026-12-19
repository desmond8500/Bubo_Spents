<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/tabs/resume" text="" />
        </ion-buttons>
        <ion-title>Paramètres</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list inset>
        <ion-list-header><ion-label>Compte</ion-label></ion-list-header>
        <ion-item>
          <ion-label>
            <h3>{{ session.user?.name }}</h3>
            <p>{{ session.user?.email }}</p>
            <p>{{ roleLabel[session.user?.role ?? 'membre'] }}</p>
          </ion-label>
        </ion-item>
        <ion-item button :detail="false" @click="openPassword">
          <ion-icon slot="start" :icon="keyOutline" />
          <ion-label>Changer le mot de passe</ion-label>
        </ion-item>
        <ion-item button :detail="false" @click="confirmLogout">
          <ion-icon slot="start" :icon="logOutOutline" />
          <ion-label>Se déconnecter</ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>Sécurité</ion-label></ion-list-header>
        <ion-item v-if="biometric.native">
          <ion-icon slot="start" :icon="fingerPrint" />
          <ion-toggle
            :checked="settings.biometricLock"
            :disabled="!canLock() || biometric.authenticating"
            @ion-change="onLockToggle"
          >
            <ion-label class="ion-text-wrap">
              Verrouiller avec {{ biometric.label }}
              <p>À l'ouverture et après 30 s hors de l'application. Le code du téléphone reste possible.</p>
            </ion-label>
          </ion-toggle>
        </ion-item>
        <ion-item v-if="biometric.native && !canLock()">
          <ion-label color="medium" class="ion-text-wrap">
            Enregistrez une empreinte, un visage ou un code dans les réglages du téléphone pour activer le verrouillage.
          </ion-label>
        </ion-item>
        <ion-item v-if="!biometric.native">
          <ion-icon slot="start" :icon="fingerPrint" color="medium" />
          <ion-label color="medium" class="ion-text-wrap">
            Le verrouillage par empreinte ou visage est disponible dans l'application installée (Android, iPhone).
          </ion-label>
        </ion-item>
      </ion-list>

      <ion-list v-if="isAdmin()" inset>
        <ion-list-header><ion-label>Administration</ion-label></ion-list-header>
        <ion-item button router-link="/settings/users" detail>
          <ion-icon slot="start" :icon="peopleOutline" />
          <ion-label>Utilisateurs et rôles</ion-label>
        </ion-item>
        <ion-item button router-link="/settings/journal" detail>
          <ion-icon slot="start" :icon="listOutline" />
          <ion-label>Journal d'activité</ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>Serveur</ion-label></ion-list-header>
        <ion-item>
          <ion-input
            v-model="settings.apiUrl"
            label="URL de l'API"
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
      </ion-list>

      <ion-note class="ion-padding-horizontal" style="display: block">
        Sur un téléphone, « localhost » désigne le téléphone lui-même : saisissez l'adresse du serveur
        (par exemple http://192.168.1.10:8000/api).
      </ion-note>

      <ion-list inset>
        <ion-list-header><ion-label>Affichage</ion-label></ion-list-header>
        <ion-item>
          <ion-input v-model="settings.currency" label="Devise" label-placement="stacked" placeholder="FCFA" />
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>Synchronisation</ion-label></ion-list-header>
        <ion-item>
          <ion-label>
            <h3>Dernière synchronisation</h3>
            <p>{{ lastSync }}</p>
          </ion-label>
        </ion-item>
        <ion-item>
          <ion-label>
            <h3>En attente d'envoi</h3>
            <p>{{ pendingCount() }} élément(s)</p>
          </ion-label>
        </ion-item>
        <ion-item v-if="state.error">
          <ion-label color="danger" class="ion-text-wrap">{{ state.error }}</ion-label>
        </ion-item>
        <ion-item>
          <ion-toggle :checked="settings.autoSync" @ion-change="settings.autoSync = $event.detail.checked">
            Synchronisation automatique toutes les 8 h
          </ion-toggle>
        </ion-item>
        <ion-item button :detail="false" :disabled="state.syncing" @click="sync">
          <ion-icon slot="start" :icon="syncOutline" />
          <ion-label>Synchroniser maintenant</ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header><ion-label>Données</ion-label></ion-list-header>
        <ion-item button router-link="/settings/backups" detail>
          <ion-icon slot="start" :icon="archiveOutline" />
          <ion-label>Sauvegardes, export et restauration</ion-label>
        </ion-item>
        <ion-item v-if="canCreate('articles')" button router-link="/settings/import" detail>
          <ion-icon slot="start" :icon="cloudUploadOutline" />
          <ion-label>Importer des dépenses, articles, marques, fournisseurs</ion-label>
        </ion-item>
        <ion-item button :detail="false" @click="confirmClear">
          <ion-icon slot="start" :icon="trashOutline" color="danger" />
          <ion-label color="danger">Effacer les données locales</ion-label>
        </ion-item>
      </ion-list>

      <p class="version">Version {{ appVersion }} · {{ buildLabel }}</p>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonList,
  IonListHeader, IonItem, IonLabel, IonInput, IonIcon, IonNote, IonToggle, alertController, toastController,
} from '@ionic/vue'
import { archiveOutline, cloudUploadOutline, fingerPrint, keyOutline, listOutline, logOutOutline, peopleOutline, syncOutline, trashOutline, wifiOutline } from 'ionicons/icons'
import { useRouter } from 'vue-router'
import { api } from '../services/api'
import { changePassword, errorMessage, logout } from '../services/auth'
import { roleLabel, session } from '../services/session'
import { canCreate, isAdmin } from '../services/permissions'
import { DEFAULT_API_URL, settings } from '../services/settings'
import { clearLocal, pendingCount, state, sync } from '../services/store'
import { appBuildDate, appVersion } from '../services/updates'
import { authenticate, biometric, canLock, disableLock, enableLock, refreshBiometry } from '../services/biometric'

const router = useRouter()
/** Permet de vérifier que l'appareil a bien reçu le dernier déploiement. */
const buildLabel = new Date(appBuildDate).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
const testing = ref(false)

onMounted(refreshBiometry)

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

async function confirmLogout() {
  const pending = pendingCount()
  const alert = await alertController.create({
    header: 'Se déconnecter ?',
    message:
      pending > 0
        ? `${pending} élément(s) ne sont pas encore synchronisés. Ils restent sur cet appareil et seront envoyés à la prochaine connexion avec le même compte.`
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
      (pending > 0 ? `${pending} élément(s) non synchronisé(s) seront perdus. ` : '') +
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
.version {
  margin: 8px 0 24px;
  text-align: center;
  font-size: 12px;
  color: var(--ion-color-medium);
}
</style>
