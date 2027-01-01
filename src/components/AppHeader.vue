<template>
  <!--
    En-tête commun des écrans (maquettes « Bubo Spents ») :
    ligne de marque (retour · hibou + nom · actions), puis le grand titre centré de l'écran.
    Le contenu par défaut s'ajoute sous le titre (segments, recherche, navigation par mois…).
  -->
  <ion-header class="app-header">
    <ion-toolbar class="brand-bar">
      <ion-buttons slot="start">
        <ion-back-button v-if="back" :default-href="back" :text="backText" />
        <ion-back-button v-else-if="backMobile" class="mobile-only" :default-href="backMobile" :text="backText" />
        <slot name="start" />
      </ion-buttons>
      <ion-title class="brand-title">
        <span class="brand"><owl-mark class="brand-mark" /><span>Bubo Spents</span></span>
      </ion-title>
      <ion-buttons slot="end">
        <slot name="end" />
        <ion-button v-if="search" aria-label="Rechercher" @click="emit('search')">
          <ion-icon slot="icon-only" :icon="searchOutline" />
        </ion-button>
      </ion-buttons>
    </ion-toolbar>
    <ion-toolbar class="title-bar">
      <div class="title-wrap">
        <small v-if="kicker" class="kicker">{{ kicker }}</small>
        <h1 class="page-title">{{ title }}</h1>
      </div>
    </ion-toolbar>
    <slot />
  </ion-header>
</template>

<script setup lang="ts">
import { IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonButton, IonIcon } from '@ionic/vue'
import { searchOutline } from 'ionicons/icons'
import OwlMark from './OwlMark.vue'

withDefaults(
  defineProps<{
    title: string
    /** Petit libellé au-dessus du titre (ex. « Événement »). */
    kicker?: string
    /** Adresse du bouton retour (pas de bouton si absent). */
    back?: string
    /** Retour affiché seulement sur téléphone et tablette (rubriques rangées sous « Plus »). */
    backMobile?: string
    backText?: string
    /** Affiche la loupe à droite ; l'écran gère l'événement « search ». */
    search?: boolean
  }>(),
  { backText: '' },
)

const emit = defineEmits<{ search: [] }>()
</script>
