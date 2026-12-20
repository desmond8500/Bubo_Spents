<template>
  <div v-if="biometric.locked" class="lock" role="dialog" aria-modal="true" aria-label="Application verrouillée">
    <img src="/logo.svg" alt="" class="logo" />
    <h1>Bubo Spents est verrouillé</h1>
    <p>Utilisez {{ biometric.label }} ou {{ biometric.fallback }} pour continuer.</p>
    <ion-button shape="round" :disabled="biometric.authenticating" @click="unlock">
      <ion-icon slot="start" :icon="icon" />
      Déverrouiller
    </ion-button>
    <p v-if="biometric.error" class="error">{{ biometric.error }}</p>
    <!-- Web : si la clé Windows Hello a disparu (Windows réinstallé…), on se reconnecte avec le mot de passe. -->
    <button v-if="!biometric.native" type="button" class="escape" @click="signOut">
      Se déconnecter et se reconnecter avec le mot de passe
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { IonButton, IonIcon } from '@ionic/vue'
import { fingerPrint, happyOutline } from 'ionicons/icons'
import { useRouter } from 'vue-router'
import { biometric, disableLock, unlock } from '../services/biometric'
import { logout } from '../services/auth'

const router = useRouter()
async function signOut() {
  disableLock()
  await logout()
  await router.replace('/login')
}

const icon = computed(() => (/visage|Face/.test(biometric.label) ? happyOutline : fingerPrint))

// La demande s'affiche d'elle-même dès que l'application se verrouille (ouverture ou retour).
watch(
  () => biometric.locked,
  async (locked) => {
    if (!locked) return
    await nextTick()
    void unlock()
  },
  { immediate: true },
)
</script>

<style scoped>
.lock {
  position: fixed;
  inset: 0;
  z-index: 100000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px;
  text-align: center;
  background: var(--ion-background-color, #fff);
  color: var(--ion-text-color);
}
.logo {
  width: 96px;
  height: 96px;
  margin-bottom: 12px;
}
h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
}
p {
  margin: 0 0 12px;
  color: var(--ion-color-medium);
  max-width: 320px;
  line-height: 1.4;
}
.escape {
  margin-top: 20px;
  border: 0;
  background: none;
  font: inherit;
  font-size: 14px;
  color: var(--ion-color-medium);
  text-decoration: underline;
  cursor: pointer;
}
.error {
  margin-top: 8px;
  color: var(--ion-color-danger);
}
</style>
