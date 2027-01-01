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
        <ion-tab-button class="tab-extra" tab="revenus" href="/tabs/revenus">
          <ion-icon :icon="trendingUpOutline" />
          <ion-label>Revenus</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="emprunts" href="/tabs/emprunts">
          <ion-icon :icon="swapHorizontalOutline" />
          <ion-label>Emprunts</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="achats" href="/tabs/achats">
          <ion-icon :icon="cartOutline" />
          <ion-label>Achats</ion-label>
        </ion-tab-button>
        <ion-tab-button class="tab-extra" tab="cuisine" href="/tabs/cuisine">
          <ion-icon :icon="chefHat" />
          <ion-label>Cuisine</ion-label>
        </ion-tab-button>
        <ion-tab-button class="tab-extra" tab="catalogue" href="/tabs/catalogue">
          <ion-icon :icon="cubeOutline" />
          <ion-label>Catalogue</ion-label>
        </ion-tab-button>
        <!-- Téléphone et tablette : les rubriques « tab-extra » sont rangées ici. -->
        <ion-tab-button class="tab-more" :class="{ current: underMore }" tab="plus" href="/tabs/plus">
          <ion-icon :icon="ellipsisHorizontalCircleOutline" />
          <ion-label>Plus</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
    <!-- Formulaire du menu d'ajout rapide, disponible depuis tous les onglets. -->
    <entity-form :entity="quickAdd.entity" :is-open="quickAdd.open" @close="quickAdd.open = false" />
  </ion-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { IonPage, IonTabs, IonRouterOutlet, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/vue'
import { homeOutline, cardOutline, trendingUpOutline, swapHorizontalOutline, cubeOutline, cartOutline, ellipsisHorizontalCircleOutline } from 'ionicons/icons'
import { chefHat } from '../services/icons'
import EntityForm from '../components/EntityForm.vue'
import { quickAdd } from '../services/quickAdd'
import OwlMark from '../components/OwlMark.vue'

/** « Plus » reste allumé dans les rubriques qu'il contient. */
const route = useRoute()
const underMore = computed(() => /^\/tabs\/(revenus|cuisine|catalogue)(\/|$)/.test(route.path))
</script>
