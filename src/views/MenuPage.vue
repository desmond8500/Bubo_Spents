<template>
  <ion-page>
    <app-header title="Cuisine" back-mobile="/tabs/plus" />

    <ion-content class="wide with-fab">
      <div class="top">
        <div class="stat-grid">
          <router-link class="shortcut inline filled" to="/tabs/cuisine/recettes">
            <ion-icon :icon="chefHat" /> <span>Recettes</span> <ion-icon class="chev" :icon="chevronForward" />
          </router-link>
          <button type="button" class="shortcut inline" :disabled="isToday" @click="day = today()">
            <ion-icon :icon="calendarOutline" /> <span>Menu du jour</span> <ion-icon class="chev" :icon="chevronForward" />
          </button>
        </div>

        <div class="day-nav">
          <ion-button fill="clear" aria-label="Jour précédent" @click="day = shiftDay(day, -1)">
            <ion-icon slot="icon-only" :icon="chevronBack" />
          </ion-button>
          <div class="day-title">
            <ion-icon :icon="calendarOutline" />
            <strong>{{ dayLabel }}</strong>
          </div>
          <ion-button fill="clear" aria-label="Jour suivant" @click="day = shiftDay(day, 1)">
            <ion-icon slot="icon-only" :icon="chevronForward" />
          </ion-button>
        </div>
      </div>

      <div v-if="!total" class="welcome">
        <ion-icon :icon="chefHat" />
        <h2>Vos idées de repas, chaque jour</h2>
        <p>
          Ajoutez vos recettes et indiquez pour quel repas elles conviennent : l'application propose chaque jour
          un petit-déjeuner, un déjeuner, un dîner et un menu de fête.
        </p>
        <ion-button v-if="canCreate('recettes')" @click="addFor()">
          <ion-icon slot="start" :icon="addOutline" />
          Ajouter une recette
        </ion-button>
      </div>

      <div v-else class="meals">
        <template v-for="meal in meals" :key="meal.moment">
          <template v-for="slot in meal.slots" :key="slot">
            <article v-if="menu[slot]" class="meal-card" @click="openRecipe(menu[slot]!)">
              <div class="info">
                <div class="meal-head" :class="meal.moment">
                  <ion-icon :icon="meal.icon" />
                  <span>{{ meal.title }}<template v-if="meal.moment === 'fete'"> · {{ courseLabel(slot) }}</template></span>
                </div>
                <h3>{{ menu[slot]!.nom }}</h3>
                <p v-if="meta(menu[slot]!)">{{ meta(menu[slot]!) }}</p>
                <ion-button
                  v-if="candidates(slot).length > 1"
                  class="shuffle"
                  fill="clear"
                  size="small"
                  aria-label="Une autre idée"
                  @click.stop="nextIdea(day, slot)"
                >
                  <ion-icon slot="start" :icon="shuffleOutline" />
                  Autre idée
                </ion-button>
              </div>
              <div class="photo">
                <img v-if="menu[slot]!.images?.[0]" :src="menu[slot]!.images[0]" alt="" />
                <ion-icon v-else :icon="meal.icon" />
              </div>
            </article>

            <button v-else type="button" class="meal-card empty" :disabled="!canCreate('recettes')" @click="addFor(meal.moment, slot)">
              <div class="meal-head" :class="meal.moment">
                <ion-icon :icon="meal.icon" />
                <span>{{ meal.title }}<template v-if="meal.moment === 'fete'"> · {{ courseLabel(slot) }}</template></span>
              </div>
              <span class="empty-text">
                <ion-icon :icon="addCircleOutline" />
                Aucune recette{{ canCreate('recettes') ? ' : en ajouter une' : '' }}
              </span>
            </button>
          </template>
        </template>
      </div>

      <ion-fab v-if="canCreate('recettes')" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button v-add-menu aria-label="Nouvelle recette" @click="addFor()">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>

      <recipe-view :recette="viewing" :is-open="viewOpen" @close="viewOpen = false" @edit="editRecipe" />
      <entity-form entity="recettes" :is-open="formOpen" :row="editing" :defaults="defaults" @close="formOpen = false" />
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { IonPage, IonButton, IonContent, IonIcon, IonFab, IonFabButton } from '@ionic/vue'
import {
  addCircleOutline, addOutline, calendarOutline, chevronBack, chevronForward, moonOutline, restaurantOutline,
  shuffleOutline, sparklesOutline, sunnyOutline, partlySunnyOutline,
} from 'ionicons/icons'
import { vAddMenu } from '../services/quickAdd'
import AppHeader from '../components/AppHeader.vue'
import { chefHat } from '../services/icons'
import EntityForm from '../components/EntityForm.vue'
import RecipeView from '../components/RecipeView.vue'
import { difficulteLabel, dureeLabel, typePlatLabel, type Row } from '../services/entities'
import { visible } from '../services/store'
import { canCreate } from '../services/permissions'
import { candidates, dayMenu, feteSlots, isoDay, loadMenu, nextIdea, shiftDay, type Moment, type Slot } from '../services/menu'

const today = () => isoDay(new Date())
const day = ref(today())
const isToday = computed(() => day.value === today())
const dayLabel = computed(() => {
  const [y, m, d] = day.value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())
})

onMounted(loadMenu)

const total = computed(() => visible('recettes').length)
const menu = computed(() => dayMenu(day.value))

const meals = computed<Array<{ moment: Moment; title: string; hint: string; icon: string; slots: Slot[] }>>(() => [
  { moment: 'petit_dejeuner', title: 'Petit-déjeuner', hint: 'Pour bien commencer', icon: partlySunnyOutline, slots: ['petit_dejeuner'] },
  { moment: 'dejeuner', title: 'Déjeuner', hint: 'Le repas du midi', icon: sunnyOutline, slots: ['dejeuner'] },
  { moment: 'diner', title: 'Dîner', hint: 'Pour le soir', icon: moonOutline, slots: ['diner'] },
  { moment: 'fete', title: 'Repas de fête', hint: 'Un menu pour recevoir', icon: sparklesOutline, slots: feteSlots() },
])

const courseLabel = (slot: Slot) => typePlatLabel(slot.slice(5))
const meta = (r: Row) =>
  [
    r.type_plat && r.type_plat !== 'plat' ? typePlatLabel(r.type_plat) : '',
    dureeLabel(r.duree),
    difficulteLabel(r.difficulte),
    r.personnes ? `${r.personnes} pers.` : '',
  ]
    .filter(Boolean)
    .join(' · ')

// --- Fiche et formulaire
const viewing = ref<Row | null>(null)
const viewOpen = ref(false)
const formOpen = ref(false)
const editing = ref<Row | null>(null)
const defaults = ref<Record<string, any> | undefined>(undefined)

function openRecipe(r: Row) {
  viewing.value = r
  viewOpen.value = true
}

/** La fiche se referme, puis le formulaire s'ouvre sur la recette. */
async function editRecipe(r: Row) {
  viewOpen.value = false
  await nextTick()
  setTimeout(() => {
    editing.value = r
    defaults.value = undefined
    formOpen.value = true
  }, 350)
}

/** Nouvelle recette, déjà rangée dans le repas (et le type de plat) d'où on l'ajoute. */
function addFor(moment?: Moment, slot?: Slot) {
  editing.value = null
  defaults.value = moment
    ? { moments: [moment], ...(slot?.startsWith('fete:') ? { type_plat: slot.slice(5) } : {}) }
    : undefined
  formOpen.value = true
}
</script>

<style scoped>
.top { padding-top: 4px; }
.shortcut.inline:disabled { cursor: default; opacity: 1; }
.shortcut.filled { color: #fff; background: var(--ion-color-primary); border-color: var(--ion-color-primary); }
.shortcut.filled .chev { color: #fff; }
@media (prefers-color-scheme: dark) {
  .shortcut.filled { color: var(--ion-color-primary-contrast); }
  .shortcut.filled .chev { color: var(--ion-color-primary-contrast); }
}

.day-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 16px 12px;
  border-radius: 14px;
  border: 1px solid var(--ion-border-color);
  background: var(--ion-item-background);
}
.day-title { display: flex; align-items: center; gap: 10px; font-size: 16px; }
.day-title ion-icon { font-size: 20px; }

.welcome { text-align: center; padding: 40px 28px; color: var(--ion-color-medium); }
.welcome ion-icon { font-size: 56px; color: var(--ion-color-secondary); }
.welcome h2 { color: var(--ion-text-color); font-weight: 800; }
.welcome p { line-height: 1.5; }

.meals { display: flex; flex-direction: column; gap: 12px; margin: 0 16px 16px; }
/* Carte de repas : libellé et nom à gauche, photo à droite (bord à bord). */
.meal-card {
  position: relative;
  display: flex;
  min-height: 132px;
  border-radius: 18px;
  overflow: hidden;
  border: 1px solid var(--ion-border-color);
  background: var(--ion-item-background);
  box-shadow: var(--bubo-card-shadow);
  color: var(--ion-text-color);
  cursor: pointer;
}
.info { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 14px 8px 12px 16px; }
.meal-head { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; }
.meal-head ion-icon { font-size: 24px; color: var(--ion-color-primary); }
.meal-head.petit_dejeuner ion-icon,
.meal-head.dejeuner ion-icon,
.meal-head.fete ion-icon { color: var(--ion-color-secondary); }
.info h3 { margin: 10px 0 0; font-size: 22px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.15; }
.info p { margin: 4px 0 0; font-size: 13px; color: var(--ion-color-medium); }
.shuffle { margin: auto 0 0 -8px; align-self: flex-start; --color: var(--ion-color-primary); font-size: 13px; }
.photo {
  flex: 0 0 46%;
  display: grid;
  place-items: center;
  font-size: 40px;
  color: var(--ion-color-primary);
  background: var(--bubo-lavender);
}
.photo img { width: 100%; height: 100%; object-fit: cover; }
.meal-card.empty {
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  padding: 14px 16px;
  border-style: dashed;
  background: transparent;
  box-shadow: none;
  font: inherit;
  text-align: left;
}
.empty-text { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ion-color-medium); }
.empty-text ion-icon { font-size: 22px; color: var(--ion-color-primary); }

/* Tablette et ordinateur : les repas sur deux colonnes. */
@media (min-width: 768px) {
  .meals { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  .top { display: grid; grid-template-columns: 1fr 1fr; align-items: center; }
  .day-nav { margin-bottom: 12px; }
}
@media (hover: hover) and (pointer: fine) {
  .meal-card:not(.empty):hover { border-color: rgba(var(--ion-color-primary-rgb), 0.45); }
  .meal-card.empty:not(:disabled):hover { background: rgba(var(--ion-color-primary-rgb), 0.05); }
}
</style>
