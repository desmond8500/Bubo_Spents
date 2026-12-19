<template>
  <ion-app>
    <ion-router-outlet />
    <app-lock />
    <ios-install-hint />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue'
import AppLock from './components/AppLock.vue'
import IosInstallHint from './components/IosInstallHint.vue'
</script>
