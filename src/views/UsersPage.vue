<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/settings" text="" />
        </ion-buttons>
        <ion-title>Utilisateurs et rôles</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-note v-if="error" color="danger" class="ion-padding ion-text-center" style="display: block">
        {{ error }}
      </ion-note>

      <ion-list inset>
        <ion-item v-for="u in users" :key="u.id">
          <ion-label>
            <h3>{{ u.name }}</h3>
            <p>{{ u.email }}</p>
          </ion-label>
          <ion-button
            slot="end"
            fill="clear"
            :aria-label="`Mot de passe temporaire pour ${u.name}`"
            @click="confirmReset(u)"
          >
            <ion-icon slot="icon-only" :icon="keyOutline" />
          </ion-button>
          <ion-select
            slot="end"
            aria-label="Rôle"
            interface="popover"
            :value="u.role"
            @ion-change="(ev: CustomEvent) => changeRole(u, ev.detail.value)"
          >
            <ion-select-option v-for="r in roles" :key="r" :value="r">{{ roleLabel[r] }}</ion-select-option>
          </ion-select>
        </ion-item>
      </ion-list>

      <ion-note class="ion-padding-horizontal" style="display: block">
        Administrateur : gère tout. Membre : crée et gère ses données communes. Lecteur : consulte les données
        communes seulement. Chacun garde l'accès à ses données privées.
      </ion-note>
      <ion-note class="ion-padding-horizontal ion-padding-top" style="display: block">
        Mot de passe oublié sans e-mail : la clé donne un mot de passe temporaire à transmettre à la personne, qui le
        change ensuite dans Paramètres.
      </ion-note>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonList, IonItem,
  IonLabel, IonNote, IonSelect, IonSelectOption, IonButton, IonIcon, alertController, onIonViewWillEnter,
} from '@ionic/vue'
import { keyOutline } from 'ionicons/icons'
import { api } from '../services/api'
import { errorMessage } from '../services/auth'
import { roleLabel, type Role } from '../services/session'

interface Utilisateur {
  id: number
  name: string
  email: string
  role: Role
}

const roles: Role[] = ['admin', 'membre', 'lecteur']
const users = ref<Utilisateur[]>([])
const error = ref('')

async function load() {
  error.value = ''
  try {
    const { data } = await api.get<Utilisateur[]>('/users')
    users.value = data
  } catch (e) {
    error.value = errorMessage(e)
  }
}

async function changeRole(user: Utilisateur, role: Role) {
  if (role === user.role) return
  error.value = ''
  try {
    const { data } = await api.patch<Utilisateur>(`/users/${user.id}`, { role })
    user.role = data.role
  } catch (e) {
    error.value = errorMessage(e)
    await load() // revient à l'état réel du serveur
  }
}

/** Mot de passe temporaire : confirmé, puis affiché une seule fois pour être transmis. */
async function confirmReset(user: Utilisateur) {
  const alert = await alertController.create({
    header: 'Mot de passe temporaire',
    message: `Le mot de passe actuel de ${user.name} ne marchera plus et ses appareils seront déconnectés.`,
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Générer', role: 'confirm', handler: () => void resetPassword(user) },
    ],
  })
  await alert.present()
}

async function resetPassword(user: Utilisateur) {
  error.value = ''
  try {
    const { data } = await api.post<{ password: string }>(`/users/${user.id}/password`)
    const shown = await alertController.create({
      header: `Pour ${user.name}`,
      subHeader: data.password,
      message: `Transmettez ce mot de passe à ${user.email}. Il ne sera plus affiché. Conseillez de le changer dans Paramètres.`,
      cssClass: 'temp-password',
      buttons: [
        { text: 'Copier', handler: () => void navigator.clipboard?.writeText(data.password).catch(() => undefined) },
        { text: 'OK', role: 'cancel' },
      ],
    })
    await shown.present()
  } catch (e) {
    error.value = errorMessage(e)
  }
}

onIonViewWillEnter(load)
</script>
