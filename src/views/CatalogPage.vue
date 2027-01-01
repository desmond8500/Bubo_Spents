<template>
  <ion-page>
    <app-header title="Catalogue">
      <ion-toolbar>
        <ion-segment value="catalogue" @ion-change="onSection">
          <ion-segment-button value="achats" layout="icon-start">
            <ion-icon :icon="cartOutline" />
            <ion-label>Achats à faire</ion-label>
          </ion-segment-button>
          <ion-segment-button value="catalogue" layout="icon-start">
            <ion-icon :icon="layersOutline" />
            <ion-label>Mon catalogue</ion-label>
          </ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </app-header>
    <ion-content>
      <ion-list inset>
        <ion-item v-for="link in CATALOG_LINKS" :key="link.to" :router-link="link.to" detail>
          <div slot="start" class="icon-tile"><ion-icon :icon="link.icon" /></div>
          <ion-label>
            <h2>{{ link.label }}</h2>
            <p>{{ nb(visible(link.key).length, 'élément') }}</p>
          </ion-label>
        </ion-item>
      </ion-list>
      <p class="hint">Le catalogue est commun au foyer : les dépenses générales et les achats à faire s'appuient dessus.</p>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { IonPage, IonToolbar, IonContent, IonList, IonItem, IonLabel, IonIcon, IonSegment, IonSegmentButton } from '@ionic/vue'
import { cartOutline, layersOutline } from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import { CATALOG_LINKS } from '../services/catalogLinks'
import { visible } from '../services/store'
import { nb } from '../services/text'

const router = useRouter()
function onSection(ev: CustomEvent) {
  if (ev.detail.value === 'achats') router.replace('/tabs/catalogue')
}
</script>

<style scoped>
.icon-tile { margin: 8px 14px 8px 0; }
ion-item { --min-height: 72px; }
.hint { margin: 4px 32px; font-size: 13px; color: var(--ion-color-medium); }
</style>
