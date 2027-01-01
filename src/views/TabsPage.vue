<template>
  <ion-page>
    <ion-tabs>
      <ion-router-outlet />
      <ion-tab-bar slot="bottom">
        <div class="rail-brand" title="Bubo Spents"><owl-mark class="brand-mark" /></div>
        <ion-tab-button tab="resume" href="/tabs/resume">
          <ion-icon :icon="homeOutline" />
          <ion-label>Résumé</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="depenses" href="/tabs/depenses">
          <ion-icon :icon="cardOutline" />
          <ion-label>Dépenses</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="revenus" href="/tabs/revenus">
          <ion-icon :icon="trendingUpOutline" />
          <ion-label>Revenus</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="emprunts" href="/tabs/emprunts">
          <ion-icon :icon="swapHorizontalOutline" />
          <ion-label>Emprunts</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="cuisine" href="/tabs/cuisine">
          <ion-icon :icon="chefHat" />
          <ion-label>Cuisine</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="catalogue" href="/tabs/catalogue">
          <ion-icon :icon="cubeOutline" />
          <ion-label>Catalogue</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
    <!-- Formulaire du menu d'ajout rapide, disponible depuis tous les onglets. -->
    <entity-form :entity="quickAdd.entity" :is-open="quickAdd.open" @close="quickAdd.open = false" />
  </ion-page>
</template>

<script setup lang="ts">
import { IonPage, IonTabs, IonRouterOutlet, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/vue'
import { homeOutline, cardOutline, trendingUpOutline, swapHorizontalOutline, cubeOutline } from 'ionicons/icons'
import { chefHat } from '../services/icons'
import EntityForm from '../components/EntityForm.vue'
import { quickAdd } from '../services/quickAdd'
import OwlMark from '../components/OwlMark.vue'
</script>
