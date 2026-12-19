<template>
  <ion-page>
    <ion-content class="ion-padding">
      <div class="wrap">
        <div class="brand-block">
          <owl-mark class="owl" />
          <div class="name">Bubo Spents</div>
          <h1>{{ mode === 'login' ? 'Connexion' : 'Créer un compte' }}</h1>
          <p>
            {{ mode === 'login' ? 'Accédez à votre compte Bubo Spents pour gérer vos dépenses.' : 'Le premier compte créé sur un serveur est administrateur.' }}
          </p>
        </div>

        <ion-input
          v-if="mode === 'register'"
          v-model="name"
          class="field"
          fill="outline"
          aria-label="Nom"
          placeholder="Nom"
          autocomplete="name"
        >
          <ion-icon slot="start" :icon="personOutline" aria-hidden="true" />
        </ion-input>
        <ion-input
          v-model="email"
          class="field"
          fill="outline"
          aria-label="E-mail"
          placeholder="E-mail"
          type="email"
          autocomplete="email"
          autocapitalize="off"
        >
          <ion-icon slot="start" :icon="mailOutline" aria-hidden="true" />
        </ion-input>
        <ion-input
          v-model="password"
          class="field"
          fill="outline"
          aria-label="Mot de passe"
          placeholder="Mot de passe"
          type="password"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
          @keyup.enter="submit"
        >
          <ion-icon slot="start" :icon="lockClosedOutline" aria-hidden="true" />
          <ion-input-password-toggle slot="end" />
        </ion-input>

        <div v-if="mode === 'login'" class="forgot">
          <a href="#" @click.prevent="router.push({ path: '/forgot-password', query: email.trim() ? { email: email.trim() } : {} })">
            Mot de passe oublié ?
          </a>
        </div>

        <ion-note v-if="error" color="danger" class="msg">{{ error }}</ion-note>

        <ion-button expand="block" class="big submit" :disabled="!canSubmit" @click="submit">
          <ion-icon slot="start" :icon="mode === 'login' ? logInOutline : personAddOutline" />
          {{ mode === 'login' ? 'Se connecter' : 'Créer le compte' }}
        </ion-button>

        <ion-button fill="clear" expand="block" @click="mode = mode === 'login' ? 'register' : 'login'">
          {{ mode === 'login' ? 'Pas encore de compte ? Créer un compte' : "J'ai déjà un compte : me connecter" }}
        </ion-button>

        <ion-button fill="clear" size="small" expand="block" color="medium" @click="showServer = !showServer">
          <ion-icon slot="start" :icon="globeOutline" />
          Serveur
        </ion-button>
        <ion-input
          v-if="showServer"
          v-model="settings.apiUrl"
          class="field"
          fill="outline"
          label="URL de l'API"
          label-placement="stacked"
          type="url"
          :placeholder="DEFAULT_API_URL"
          autocapitalize="off"
        />
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { IonPage, IonContent, IonIcon, IonInput, IonInputPasswordToggle, IonButton, IonNote } from '@ionic/vue'
import { globeOutline, lockClosedOutline, logInOutline, mailOutline, personAddOutline, personOutline } from 'ionicons/icons'
import OwlMark from '../components/OwlMark.vue'
import { errorMessage, login, register } from '../services/auth'
import { DEFAULT_API_URL, settings } from '../services/settings'
import { sync } from '../services/store'

const router = useRouter()

const mode = ref<string>('login')
const name = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const showServer = ref(false)

const canSubmit = computed(
  () => !loading.value && !!email.value.trim() && !!password.value && (mode.value === 'login' || !!name.value.trim()),
)

async function submit() {
  if (!canSubmit.value) return
  error.value = ''
  loading.value = true
  try {
    if (mode.value === 'login') await login(email.value.trim(), password.value)
    else await register(name.value.trim(), email.value.trim(), password.value)
    password.value = ''
    await router.replace('/tabs/resume')
    sync() // récupère les données du compte en arrière-plan
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.wrap { max-width: 440px; margin: 0 auto; padding-top: 5vh; }
.brand-block { text-align: center; margin-bottom: 28px; }
.owl { height: 104px; margin: 0 auto 10px; color: var(--ion-color-primary); }
.name { font-size: 38px; font-weight: 800; letter-spacing: -0.02em; }
.brand-block h1 { margin: 22px 0 8px; font-size: 32px; font-weight: 800; }
.brand-block p { margin: 0 auto; max-width: 320px; color: var(--ion-color-medium); font-size: 16px; line-height: 1.4; }
.forgot { text-align: end; margin: -4px 2px 18px; }
.forgot a { color: var(--ion-color-primary); font-weight: 600; text-decoration: none; }
.msg { display: block; margin: 0 4px 12px; }
.submit { margin-bottom: 8px; }
</style>
