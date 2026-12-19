<template>
  <!--
    iPhone / iPad dans Safari : explique comment installer l'application sur l'écran d'accueil
    (il n'y a pas de bouton « Installer » sur iOS). Affiché une seule fois, jusqu'à ce qu'il soit fermé.
  -->
  <transition name="ios-hint">
    <div v-if="visible" class="ios-hint" role="dialog" aria-labelledby="ios-hint-title">
      <button class="ios-hint-close" aria-label="Fermer" @click="close">
        <ion-icon :icon="closeOutline" />
      </button>
      <div class="ios-hint-head">
        <img src="/apple-touch-icon.png" alt="" class="ios-hint-icon" />
        <div>
          <strong id="ios-hint-title">Installer Bubo sur l'écran d'accueil</strong>
          <p>Elle s'ouvre hors ligne, en plein écran, et vos données restent sur l'appareil.</p>
        </div>
      </div>
      <ol class="ios-hint-steps">
        <li>
          Touchez <ion-icon :icon="shareOutline" class="ios-hint-glyph" aria-label="Partager" />
          <b>Partager</b> <span class="muted">(ou <b>···</b> puis Partager)</span>
        </li>
        <li>
          Choisissez <ion-icon :icon="addCircleOutline" class="ios-hint-glyph" aria-hidden="true" />
          <b>Sur l'écran d'accueil</b>
        </li>
        <li>Touchez <b>Ajouter</b>, puis ouvrez Bubo depuis l'écran d'accueil.</li>
      </ol>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { IonIcon } from '@ionic/vue'
import { addCircleOutline, closeOutline, shareOutline } from 'ionicons/icons'
import { dismissIosInstallHint, shouldShowIosInstallHint } from '../services/pwa'

const visible = ref(false)

onMounted(() => {
  if (!shouldShowIosInstallHint()) return
  // Laisse l'écran s'afficher d'abord.
  window.setTimeout(() => (visible.value = true), 2500)
})

function close() {
  visible.value = false
  dismissIosInstallHint()
}
</script>

<style scoped>
.ios-hint {
  position: fixed;
  left: 12px;
  right: 12px;
  /* En haut : ne cache ni les champs de connexion ni la barre d'onglets. */
  top: calc(12px + var(--ion-safe-area-top, 0px));
  z-index: 30000;
  max-width: 440px;
  margin-inline: auto;
  padding: 16px 16px 12px;
  border-radius: 18px;
  background: var(--ion-tab-bar-background, #fff);
  color: var(--ion-text-color);
  box-shadow: 0 12px 40px rgba(17, 19, 41, 0.22);
  font-size: 14px;
  line-height: 1.4;
}
.ios-hint-close {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ion-color-medium);
  font-size: 20px;
  display: grid;
  place-items: center;
}
.ios-hint-head {
  display: flex;
  gap: 12px;
  align-items: center;
  padding-right: 28px;
}
.ios-hint-head p {
  margin: 2px 0 0;
  color: var(--ion-color-medium);
  font-size: 13px;
}
.ios-hint-icon {
  width: 48px;
  height: 48px;
  border-radius: 11px;
  flex: none;
}
.ios-hint-steps {
  margin: 12px 0 0;
  padding-left: 20px;
}
.ios-hint-steps li {
  margin: 4px 0;
}
.ios-hint-glyph {
  vertical-align: -3px;
  font-size: 18px;
  color: var(--ion-color-primary);
}
.muted {
  color: var(--ion-color-medium);
}
.ios-hint-enter-active,
.ios-hint-leave-active {
  transition: transform 0.3s ease, opacity 0.3s ease;
}
.ios-hint-enter-from,
.ios-hint-leave-to {
  transform: translateY(-24px);
  opacity: 0;
}
</style>
