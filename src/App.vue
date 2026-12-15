<template>
  <ion-app>
    <ion-router-outlet />
    <app-lock />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue'
import AppLock from './components/AppLock.vue'
</script>
