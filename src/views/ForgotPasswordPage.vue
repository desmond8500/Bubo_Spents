<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/login" text="" />
        </ion-buttons>
        <ion-title>Mot de passe oublié</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <div class="wrap">
        <template v-if="step === 'email'">
          <p class="intro">Saisissez l'adresse e-mail de votre compte : nous vous envoyons un code à 6 chiffres.</p>
          <ion-item>
            <ion-input
              v-model="email"
              label="Email"
              label-placement="stacked"
              type="email"
              autocomplete="email"
              autocapitalize="off"
              @keyup.enter="sendCode"
            />
          </ion-item>
          <ion-note v-if="error" color="danger" class="msg">{{ error }}</ion-note>
          <ion-button expand="block" class="ion-margin-top" :disabled="loading || !email.trim()" @click="sendCode">
            Recevoir un code
          </ion-button>
          <ion-button fill="clear" size="small" expand="block" @click="step = 'code'">J'ai déjà un code</ion-button>
        </template>

        <template v-else>
          <p class="intro">
            {{ info || `Saisissez le code reçu à ${email}.` }} Il est valable 15 minutes. Pensez à regarder dans les
            courriers indésirables.
          </p>
          <ion-item v-if="!email.trim()">
            <ion-input v-model="email" label="Email" label-placement="stacked" type="email" autocapitalize="off" />
          </ion-item>
          <ion-item>
            <ion-input
              v-model="code"
              label="Code reçu"
              label-placement="stacked"
              inputmode="numeric"
              autocomplete="one-time-code"
              :maxlength="6"
              placeholder="123456"
            />
          </ion-item>
          <ion-item>
            <ion-input
              v-model="password"
              label="Nouveau mot de passe"
              label-placement="stacked"
              type="password"
              autocomplete="new-password"
              helper-text="8 caractères au moins"
            />
          </ion-item>
          <ion-item>
            <ion-input
              v-model="confirm"
              label="Confirmer le mot de passe"
              label-placement="stacked"
              type="password"
              autocomplete="new-password"
              @keyup.enter="reset"
            />
          </ion-item>
          <ion-note v-if="error" color="danger" class="msg">{{ error }}</ion-note>
          <ion-button expand="block" class="ion-margin-top" :disabled="!canReset" @click="reset">
            Changer le mot de passe
          </ion-button>
          <ion-button fill="clear" size="small" expand="block" :disabled="loading" @click="resend">
            Renvoyer un code
          </ion-button>
        </template>

        <p class="help">
          Pas d'e-mail ? Un administrateur peut vous donner un mot de passe temporaire depuis Paramètres > Utilisateurs.
        </p>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonItem, IonInput, IonButton,
  IonNote, toastController,
} from '@ionic/vue'
import { errorMessage, forgotPassword, resetPassword } from '../services/auth'
import { sync } from '../services/store'

const route = useRoute()
const router = useRouter()

const step = ref<'email' | 'code'>('email')
const email = ref(String(route.query.email ?? ''))
const code = ref('')
const password = ref('')
const confirm = ref('')
const info = ref('')
const error = ref('')
const loading = ref(false)

const canReset = computed(
  () => !loading.value && !!email.value.trim() && /^\d{6}$/.test(code.value.replace(/\s/g, '')) && password.value.length >= 8,
)

async function sendCode() {
  if (!email.value.trim()) return
  error.value = ''
  loading.value = true
  try {
    info.value = await forgotPassword(email.value.trim())
    step.value = 'code'
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}

async function resend() {
  code.value = ''
  await sendCode()
  if (!error.value) {
    const t = await toastController.create({ message: 'Nouveau code envoyé', duration: 2000, position: 'bottom' })
    await t.present()
  }
}

async function reset() {
  if (!canReset.value) return
  if (password.value !== confirm.value) {
    error.value = 'Les deux mots de passe ne sont pas identiques.'
    return
  }
  error.value = ''
  loading.value = true
  try {
    await resetPassword(email.value.trim(), code.value.replace(/\s/g, ''), password.value)
    password.value = confirm.value = ''
    const t = await toastController.create({
      message: 'Mot de passe changé, vous êtes connecté',
      color: 'success',
      duration: 2500,
      position: 'bottom',
    })
    await t.present()
    await router.replace('/tabs/resume')
    sync()
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.wrap {
  max-width: 420px;
  margin: 0 auto;
  padding-top: 2vh;
}
.intro {
  margin: 0 0 16px;
  line-height: 1.5;
}
.msg {
  display: block;
  padding: 12px 4px 0;
}
.help {
  margin-top: 28px;
  font-size: 13px;
  line-height: 1.4;
  color: var(--ion-color-medium);
  text-align: center;
}
</style>
