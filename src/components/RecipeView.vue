<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')" @willPresent="onOpen">
    <app-header title="Recette">
      <template #start>
        <ion-button aria-label="Fermer" @click="emit('close')">
          <ion-icon slot="icon-only" :icon="chevronBack" />
        </ion-button>
      </template>
      <template v-if="recette && canEdit('recettes', recette)" #end>
        <ion-button aria-label="Modifier" @click="emit('edit', recette)">
          <ion-icon slot="icon-only" :icon="createOutline" />
        </ion-button>
      </template>
    </app-header>

    <ion-content v-if="recette">
      <div v-if="images.length" class="photos">
        <img v-for="(src, i) in images" :key="i" :src="src" alt="" />
      </div>

      <div class="head">
        <h1>{{ recette.nom }}</h1>
        <div class="tags">
          <span v-for="m in moments" :key="m" class="tag">{{ momentLabel(m) }}</span>
          <span v-if="recette.type_plat" class="tag soft">{{ typePlatLabel(recette.type_plat) }}</span>
        </div>
        <div class="meta">
          <span v-if="recette.duree"><ion-icon :icon="timeOutline" /> {{ dureeLabel(recette.duree) }}</span>
          <span v-if="recette.difficulte"><ion-icon :icon="speedometerOutline" /> {{ difficulteLabel(recette.difficulte) }}</span>
        </div>
        <p v-if="recette.description" class="description">{{ recette.description }}</p>
      </div>

      <template v-if="ingredients.length">
        <div class="section-head">
          <p class="section-title">Ingrédients</p>
          <div class="servings" aria-label="Nombre de personnes">
            <ion-button fill="clear" size="small" aria-label="Moins de personnes" :disabled="personnes <= 1" @click="personnes--">
              <ion-icon slot="icon-only" :icon="removeOutline" />
            </ion-button>
            <span><ion-icon :icon="peopleOutline" /> {{ personnes }}</span>
            <ion-button fill="clear" size="small" aria-label="Plus de personnes" @click="personnes++">
              <ion-icon slot="icon-only" :icon="addOutline" />
            </ion-button>
          </div>
        </div>
        <ion-list inset>
          <ion-item v-for="(line, i) in ingredients" :key="i" button :detail="false" @click="toggle(i)">
            <ion-icon
              slot="start"
              :icon="checked.has(i) ? checkmarkCircle : ellipseOutline"
              :color="checked.has(i) ? 'success' : 'medium'"
            />
            <ion-label class="ion-text-wrap" :class="{ done: checked.has(i) }">{{ scale(line) }}</ion-label>
          </ion-item>
        </ion-list>
        <p v-if="base && personnes !== base" class="note">
          Quantités recalculées pour {{ nb(personnes, 'personne') }} (recette prévue pour {{ base }}).
        </p>
      </template>

      <template v-if="etapes.length">
        <p class="section-title">Préparation</p>
        <ol class="steps">
          <li v-for="(e, i) in etapes" :key="i">
            <span class="num">{{ i + 1 }}</span>
            <span>{{ e }}</span>
          </li>
        </ol>
      </template>

      <p v-if="!ingredients.length && !etapes.length" class="note">
        Pas encore d'ingrédients ni d'étapes : touchez « Modifier » pour les ajouter.
      </p>
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  IonModal, IonButton, IonContent, IonList, IonItem, IonLabel, IonIcon,
} from '@ionic/vue'
import { chevronBack, createOutline,
  addOutline, checkmarkCircle, ellipseOutline, peopleOutline, removeOutline, speedometerOutline, timeOutline,
} from 'ionicons/icons'
import AppHeader from './AppHeader.vue'
import { difficulteLabel, dureeLabel, momentLabel, typePlatLabel, type Row } from '../services/entities'
import { canEdit } from '../services/permissions'
import { nb } from '../services/text'

const props = defineProps<{ recette: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: []; edit: [row: Row] }>()

const lines = (text: unknown) =>
  String(text ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)

const images = computed<string[]>(() => (Array.isArray(props.recette?.images) ? props.recette!.images : []))
const moments = computed<string[]>(() => (Array.isArray(props.recette?.moments) ? props.recette!.moments : []))
const ingredients = computed(() => lines(props.recette?.ingredients))
const etapes = computed(() => lines(props.recette?.etapes))

const base = computed(() => Number(props.recette?.personnes) || 0)
const personnes = ref(4)
const checked = ref(new Set<number>())

function onOpen() {
  personnes.value = base.value || 4
  checked.value = new Set()
}

function toggle(i: number) {
  const next = new Set(checked.value)
  if (next.has(i)) next.delete(i)
  else next.add(i)
  checked.value = next
}

/** « 1/2 kg de riz » pour 4 → « 1 kg de riz » pour 8 : seul le nombre en tête de ligne est recalculé. */
function scale(line: string) {
  if (!base.value || personnes.value === base.value) return line
  const m = line.match(/^(\d+(?:[.,]\d+)?)(?:\/(\d+))?(?=\s|[a-zA-Zµ]|$)/)
  if (!m) return line
  const value = Number(m[1].replace(',', '.')) / (m[2] ? Number(m[2]) : 1)
  const scaled = Math.round(((value * personnes.value) / base.value) * 100) / 100
  return new Intl.NumberFormat('fr-FR').format(scaled) + line.slice(m[0].length)
}
</script>

<style scoped>
.photos {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  padding: 12px 16px 0;
}
.photos img {
  flex: 0 0 100%;
  height: 220px;
  object-fit: cover;
  border-radius: 18px;
  scroll-snap-align: center;
}
.photos img:only-child {
  flex-basis: 100%;
}
.head {
  padding: 8px 20px 4px;
}
.head h1 {
  margin: 10px 0 8px;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tag {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: var(--ion-color-primary);
  color: var(--ion-color-primary-contrast);
}
.tag.soft {
  background: rgba(var(--ion-color-secondary-rgb), 0.25);
  color: var(--ion-text-color);
}
.meta {
  display: flex;
  gap: 16px;
  margin-top: 10px;
  color: var(--ion-color-medium);
  font-size: 14px;
  font-weight: 600;
}
.meta ion-icon {
  vertical-align: -2px;
}
.description {
  margin: 12px 0 0;
  line-height: 1.5;
}
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-right: 16px;
}
.section-title {
  margin: 18px 32px 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ion-color-medium);
}
.servings {
  display: flex;
  align-items: center;
  margin-top: 10px;
  border-radius: 12px;
  background: rgba(var(--ion-color-primary-rgb), 0.08);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.servings ion-icon {
  vertical-align: -2px;
}
.done {
  text-decoration: line-through;
  opacity: 0.5;
}
.steps {
  list-style: none;
  margin: 0 16px 24px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.steps li {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 18px;
  border: 1px solid var(--ion-border-color);
  background: var(--ion-item-background);
  line-height: 1.45;
}
.num {
  flex: 0 0 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 800;
  background: var(--ion-color-secondary);
  color: var(--ion-color-secondary-contrast);
}
.note {
  margin: 8px 32px 16px;
  font-size: 13px;
  color: var(--ion-color-medium);
}
</style>
