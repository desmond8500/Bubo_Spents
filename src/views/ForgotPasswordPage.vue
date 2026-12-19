<template>
  <ion-page>
    <app-header :title="titles[step]" back="/login" />

    <ion-content class="ion-padding">
      <div class="wrap">
        <!-- 1. E-mail -->
        <template v-if="step === 'email'">
          <div class="hero-icon"><ion-icon :icon="mailOutline" /></div>
          <p class="intro">Saisissez votre adresse e-mail pour recevoir un code de réinitialisation.</p>
          <ion-input
            v-model="email"
            class="field"
            fill="outline"
            aria-label="Adresse e-mail"
            placeholder="Adresse e-mail"
            type="email"
            autocomplete="email"
            autocapitalize="off"
            @keyup.enter="sendCode"
          >
            <ion-icon slot="start" :icon="mailOutline" aria-hidden="true" />
          </ion-input>
          <ion-note v-if="error" color="danger" class="msg">{{ error }}</ion-note>
          <ion-button expand="block" class="big" :disabled="loading || !email.trim()" @click="sendCode">
            <ion-icon slot="start" :icon="paperPlaneOutline" />
            Envoyer le code
          </ion-button>
          <div class="links">
            <a href="#" @click.prevent="router.replace('/login')">Retour à la connexion</a>
            <a href="#" @click.prevent="step = 'code'">J'ai déjà un code</a>
          </div>
        </template>

        <!-- 2. Code à 6 chiffres -->
        <template v-else-if="step === 'code'">
          <div class="hero-icon"><ion-icon :icon="shieldCheckmarkOutline" /></div>
          <p class="intro">
            <template v-if="email.trim()">Un code a été envoyé à<br /><strong>{{ masked }}</strong>.</template>
            <template v-else>Saisissez votre e-mail et le code reçu.</template>
            <br /><small>Valable 15 minutes. Pensez aux courriers indésirables.</small>
          </p>
          <ion-input
            v-if="!email.trim()"
            v-model="email"
            class="field"
            fill="outline"
            aria-label="Adresse e-mail"
            placeholder="Adresse e-mail"
            type="email"
            autocapitalize="off"
          >
            <ion-icon slot="start" :icon="mailOutline" aria-hidden="true" />
          </ion-input>
          <!-- Six cases, un seul champ réel derrière (collage du code complet possible). -->
          <label class="otp" @click="otp?.focus()">
            <input
              ref="otp"
              v-model="code"
              class="otp-input"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              aria-label="Code à 6 chiffres"
              @input="code = code.replace(/\D/g, '').slice(0, 6)"
              @keyup.enter="goPassword"
            />
            <span v-for="i in 6" :key="i" class="box" :class="{ filled: code.length >= i, current: code.length === i - 1 }">
              {{ code[i - 1] ?? '' }}
            </span>
          </label>
          <ion-note v-if="error" color="danger" class="msg">{{ error }}</ion-note>
          <ion-button expand="block" class="big" :disabled="!codeOk" @click="goPassword">
            <ion-icon slot="start" :icon="checkmarkOutline" />
            Vérifier le code
          </ion-button>
          <div class="links">
            <a href="#" :class="{ disabled: loading }" @click.prevent="resend">Renvoyer le code</a>
          </div>
        </template>

        <!-- 3. Nouveau mot de passe -->
        <template v-else>
          <div class="hero-icon"><ion-icon :icon="lockClosedOutline" /></div>
          <p class="intro">Choisissez un nouveau mot de passe (8 caractères au moins) et confirmez-le.</p>
          <ion-input
            v-model="password"
            class="field"
            fill="outline"
            aria-label="Mot de passe"
            placeholder="Mot de passe"
            type="password"
            autocomplete="new-password"
          >
            <ion-icon slot="start" :icon="lockClosedOutline" aria-hidden="true" />
            <ion-input-password-toggle slot="end" />
          </ion-input>
          <ion-input
            v-model="confirm"
            class="field"
            fill="outline"
            aria-label="Confirmation du mot de passe"
            placeholder="Confirmation du mot de passe"
            type="password"
            autocomplete="new-password"
            @keyup.enter="reset"
          >
            <ion-icon slot="start" :icon="lockClosedOutline" aria-hidden="true" />
            <ion-input-password-toggle slot="end" />
          </ion-input>
          <ion-note v-if="error" color="danger" class="msg">{{ error }}</ion-note>
          <ion-button expand="block" class="big" :disabled="!canReset" @click="reset">
            <ion-icon slot="start" :icon="saveOutline" />
            Enregistrer
          </ion-button>
          <div class="links">
            <a href="#" @click.prevent="step = 'code'">Modifier le code</a>
          </div>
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
import { IonPage, IonContent, IonIcon, IonInput, IonInputPasswordToggle, IonButton, IonNote, toastController } from '@ionic/vue'
import {
  checkmarkOutline, lockClosedOutline, mailOutline, paperPlaneOutline, saveOutline, shieldCheckmarkOutline,
} from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import { errorMessage, forgotPassword, resetPassword } from '../services/auth'
import { sync } from '../services/store'

const route = useRoute()
const router = useRouter()

const step = ref<'email' | 'code' | 'password'>('email')
const titles = { email: 'Mot de passe oublié ?', code: 'Vérification', password: 'Nouveau mot de passe' }
const otp = ref<HTMLInputElement | null>(null)
/** « f•••@example.com » : l'adresse rappelée sans être affichée en entier. */
const masked = computed(() => {
  const [user, domain] = email.value.trim().split('@')
  return domain ? `${user.charAt(0)}•••@${domain}` : email.value.trim()
})
const codeOk = computed(() => !!email.value.trim() && /^\d{6}$/.test(code.value))
/** Le code est vérifié par le serveur avec le nouveau mot de passe ; cette étape contrôle seulement sa forme. */
function goPassword() {
  if (!codeOk.value) return
  error.value = ''
  step.value = 'password'
}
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
    // Code refusé : retour à la saisie du code, le message reste affiché.
    if (/code/i.test(error.value)) step.value = 'code'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.wrap { max-width: 440px; margin: 0 auto; padding-top: 1vh; text-align: center; }
.hero-icon {
  width: 120px;
  height: 120px;
  margin: 8px auto 24px;
  border-radius: 24px;
  display: grid;
  place-items: center;
  font-size: 64px;
  color: var(--ion-text-color);
  background: var(--bubo-lavender);
}
.intro { margin: 0 0 24px; font-size: 17px; line-height: 1.5; }
.intro small { color: var(--ion-color-medium); font-size: 13px; }
.field { text-align: start; }
.msg { display: block; margin: 0 4px 12px; text-align: start; }
ion-button.big { margin-top: 12px; }
.links { display: flex; flex-direction: column; gap: 10px; margin-top: 22px; }
.links a { color: var(--ion-color-primary); font-weight: 700; font-size: 17px; text-decoration: underline; }
.links a.disabled { pointer-events: none; opacity: 0.5; }
.otp { position: relative; display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin: 0 0 12px; cursor: text; }
.otp-input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; font-size: 16px; }
.box {
  height: 58px;
  border-radius: 12px;
  border: 1.5px solid var(--ion-color-medium);
  background: var(--ion-item-background);
  display: grid;
  place-items: center;
  font-size: 24px;
  font-weight: 700;
}
.otp:focus-within .box.current { border-color: var(--ion-color-primary); box-shadow: 0 0 0 3px rgba(var(--ion-color-primary-rgb), 0.2); }
.box.filled { border-color: var(--ion-color-primary); }
.help { margin-top: 28px; font-size: 13px; line-height: 1.4; color: var(--ion-color-medium); }
</style>
