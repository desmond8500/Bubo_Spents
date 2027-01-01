<template>
  <ion-page>
    <app-header title="Plus" />
    <ion-content>
      <!-- Rubriques qui n'ont pas d'onglet sur téléphone (sur ordinateur, le rail de gauche les montre toutes). -->
      <ion-list inset>
        <ion-item v-for="l in LINKS" :key="l.to" :router-link="l.to" detail>
          <div slot="start" class="icon-tile"><ion-icon :icon="l.icon" /></div>
          <ion-label>
            <h2>{{ l.label }}</h2>
            <p>{{ l.hint }}</p>
          </ion-label>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-item router-link="/settings" detail>
          <div slot="start" class="icon-tile"><ion-icon :icon="settingsOutline" /></div>
          <ion-label>
            <h2>Paramètres</h2>
            <p>Compte, devise, verrouillage, sauvegardes</p>
          </ion-label>
        </ion-item>
        <ion-item button :detail="false" :disabled="state.syncing" @click="sync">
          <div slot="start" class="icon-tile"><ion-icon :class="{ spin: state.syncing }" :icon="syncOutline" /></div>
          <ion-label class="ion-text-wrap">
            <h2>Synchroniser</h2>
            <p :class="{ erreur: state.error && !state.offline }">{{ syncState }}</p>
          </ion-label>
        </ion-item>
      </ion-list>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { IonPage, IonContent, IonList, IonItem, IonLabel, IonIcon } from '@ionic/vue'
import { barChartOutline, cubeOutline, settingsOutline, syncOutline, trendingUpOutline } from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import { chefHat } from '../services/icons'
import { pendingCount, state, sync } from '../services/store'
import { nb } from '../services/text'

const LINKS = [
  { to: '/tabs/revenus', label: 'Revenus', hint: 'Salaires, ventes, cadeaux', icon: trendingUpOutline },
  { to: '/tabs/cuisine', label: 'Cuisine', hint: 'Recettes et menu du jour', icon: chefHat },
  { to: '/tabs/catalogue', label: 'Catalogue', hint: 'Articles, catégories, marques, fournisseurs', icon: cubeOutline },
  { to: '/tabs/plus/stats', label: 'Statistiques', hint: 'Dépenses par mois et par année', icon: barChartOutline },
]

const syncState = computed(() => {
  if (state.syncing) return 'En cours…'
  if (state.error) return state.error
  const attente = pendingCount()
  if (attente) return `${nb(attente, 'élément')} en attente`
  return state.lastSync ? `À jour, le ${new Date(state.lastSync).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Jamais synchronisé'
})
</script>

<style scoped>
.icon-tile { margin: 8px 14px 8px 0; }
ion-item { --min-height: 72px; }
.erreur { color: var(--ion-color-danger); }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
