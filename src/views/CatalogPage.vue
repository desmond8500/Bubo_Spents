<template>
  <ion-page>
    <app-header title="Catalogue" back-mobile="/tabs/plus" />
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
import { IonPage, IonContent, IonList, IonItem, IonLabel, IonIcon } from '@ionic/vue'
import AppHeader from '../components/AppHeader.vue'
import { CATALOG_LINKS } from '../services/catalogLinks'
import { visible } from '../services/store'
import { nb } from '../services/text'

</script>

<style scoped>
.icon-tile { margin: 8px 14px 8px 0; }
ion-item { --min-height: 72px; }
.hint { margin: 4px 32px; font-size: 13px; color: var(--ion-color-medium); }
</style>
