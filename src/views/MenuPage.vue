<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Cuisine</ion-title>
        <ion-buttons slot="end">
          <ion-button router-link="/tabs/cuisine/recettes" aria-label="Toutes les recettes">
            <ion-icon slot="icon-only" :icon="bookOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <div class="day-nav">
          <ion-button fill="clear" aria-label="Jour précédent" @click="day = shiftDay(day, -1)">
            <ion-icon slot="icon-only" :icon="chevronBack" />
          </ion-button>
          <button type="button" class="day-title" :disabled="isToday" @click="day = today()">
            <strong>{{ dayLabel }}</strong>
            <small>{{ isToday ? 'Proposition du jour' : "Revenir à aujourd'hui" }}</small>
          </button>
          <ion-button fill="clear" aria-label="Jour suivant" @click="day = shiftDay(day, 1)">
            <ion-icon slot="icon-only" :icon="chevronForward" />
          </ion-button>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content class="wide">
      <div v-if="!total" class="welcome">
        <ion-icon :icon="restaurantOutline" />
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
        <section v-for="meal in meals" :key="meal.moment" class="meal">
          <div class="meal-head" :class="meal.moment">
            <ion-icon :icon="meal.icon" />
            <div>
              <strong>{{ meal.title }}</strong>
              <small>{{ meal.hint }}</small>
            </div>
          </div>

          <div class="cards">
            <template v-for="slot in meal.slots" :key="slot">
              <article v-if="menu[slot]" class="card" @click="openRecipe(menu[slot]!)">
                <div class="thumb">
                  <img v-if="menu[slot]!.images?.[0]" :src="menu[slot]!.images[0]" alt="" />
                  <ion-icon v-else :icon="meal.icon" />
                </div>
                <div class="info">
                  <small v-if="meal.moment === 'fete'" class="course">{{ courseLabel(slot) }}</small>
                  <h3>{{ menu[slot]!.nom }}</h3>
                  <p>{{ meta(menu[slot]!) }}</p>
                </div>
                <ion-button
                  v-if="candidates(slot).length > 1"
                  class="shuffle"
                  fill="clear"
                  size="small"
                  aria-label="Une autre idée"
                  @click.stop="nextIdea(day, slot)"
                >
                  <ion-icon slot="icon-only" :icon="shuffleOutline" />
                </ion-button>
              </article>

              <button v-else type="button" class="card empty" :disabled="!canCreate('recettes')" @click="addFor(meal.moment, slot)">
                <ion-icon :icon="addCircleOutline" />
                <span>
                  Aucune recette {{ meal.moment === 'fete' ? `de fête (${courseLabel(slot).toLowerCase()})` : `pour le ${meal.title.toLowerCase()}` }}.
                  <template v-if="canCreate('recettes')">Ajouter</template>
                </span>
              </button>
            </template>
          </div>
        </section>
      </div>

      <recipe-view :recette="viewing" :is-open="viewOpen" @close="viewOpen = false" @edit="editRecipe" />
      <entity-form entity="recettes" :is-open="formOpen" :row="editing" :defaults="defaults" @close="formOpen = false" />
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonIcon } from '@ionic/vue'
import {
  addCircleOutline, addOutline, bookOutline, cafeOutline, chevronBack, chevronForward, moonOutline, restaurantOutline,
  shuffleOutline, sparklesOutline,
} from 'ionicons/icons'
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
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
})

onMounted(loadMenu)

const total = computed(() => visible('recettes').length)
const menu = computed(() => dayMenu(day.value))

const meals = computed<Array<{ moment: Moment; title: string; hint: string; icon: string; slots: Slot[] }>>(() => [
  { moment: 'petit_dejeuner', title: 'Petit-déjeuner', hint: 'Pour bien commencer', icon: cafeOutline, slots: ['petit_dejeuner'] },
  { moment: 'dejeuner', title: 'Déjeuner', hint: 'Le repas du midi', icon: restaurantOutline, slots: ['dejeuner'] },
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
.day-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
}
.day-title {
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.day-title:disabled {
  cursor: default;
}
.day-title strong {
  text-transform: capitalize;
}
.day-title small {
  color: var(--ion-color-medium);
}
.day-title:not(:disabled) small {
  color: var(--ion-color-primary);
}

.welcome {
  text-align: center;
  padding: 56px 28px;
  color: var(--ion-color-medium);
}
.welcome ion-icon {
  font-size: 56px;
  color: var(--ion-color-secondary);
}
.welcome h2 {
  color: var(--ion-text-color);
  font-weight: 800;
}
.welcome p {
  line-height: 1.5;
}

.meal {
  margin: 14px 16px 6px;
}
.meal-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 4px 8px;
}
.meal-head > ion-icon {
  font-size: 20px;
  padding: 7px;
  border-radius: 12px;
  color: var(--ion-color-primary);
  background: rgba(var(--ion-color-primary-rgb), 0.12);
}
.meal-head.petit_dejeuner > ion-icon,
.meal-head.fete > ion-icon {
  color: var(--ion-color-secondary-shade);
  background: rgba(var(--ion-color-secondary-rgb), 0.2);
}
.meal-head div {
  display: flex;
  flex-direction: column;
}
.meal-head strong {
  font-size: 17px;
}
.meal-head small {
  color: var(--ion-color-medium);
}
.cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border-radius: 18px;
  border: 1px solid var(--ion-border-color);
  background: var(--ion-item-background);
  cursor: pointer;
}
.thumb {
  flex: 0 0 64px;
  height: 64px;
  border-radius: 14px;
  overflow: hidden;
  display: grid;
  place-items: center;
  font-size: 28px;
  color: var(--ion-color-primary);
  background: rgba(var(--ion-color-primary-rgb), 0.1);
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.info {
  flex: 1;
  min-width: 0;
}
.info h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.info p {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--ion-color-medium);
}
.course {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--ion-color-secondary-shade);
}
.card.empty {
  justify-content: flex-start;
  color: var(--ion-color-medium);
  border-style: dashed;
  background: transparent;
  font: inherit;
  font-size: 14px;
  text-align: left;
}
.card.empty ion-icon {
  font-size: 24px;
  color: var(--ion-color-primary);
}

/* Tablette et ordinateur : les repas sur deux colonnes. */
@media (min-width: 768px) {
  .meals {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    padding-top: 6px;
  }
}
@media (hover: hover) and (pointer: fine) {
  .card:not(.empty):hover { border-color: rgba(var(--ion-color-primary-rgb), 0.45); }
  .card.empty:not(:disabled):hover { background: rgba(var(--ion-color-primary-rgb), 0.05); }
}
</style>
