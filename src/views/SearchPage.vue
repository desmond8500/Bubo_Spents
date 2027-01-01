<template>
  <ion-page>
    <app-header title="Rechercher" back="/tabs/resume">
      <ion-toolbar>
        <ion-searchbar
          ref="bar"
          :value="searchQuery"
          placeholder="Nom, note, catégorie, montant…"
          enterkeyhint="search"
          :debounce="150"
          @ion-input="searchQuery = $event.detail.value ?? ''"
        />
      </ion-toolbar>
    </app-header>

    <ion-content>
      <p v-if="groups.length" class="count" aria-live="polite">{{ nb(total, 'résultat') }}</p>

      <section v-for="g in groups" :key="g.key">
        <h2 class="group-title"><ion-icon :icon="g.icon" /> {{ g.title }} <span>{{ g.hits.length }}</span></h2>
        <ion-list inset>
          <ion-item v-for="h in shown(g)" :key="h.row.uuid" button detail @click="openHit(g, h.row)">
            <div v-if="h.thumb || h.look" slot="start" class="icon-tile" :class="h.thumb ? '' : h.look?.tone">
              <img v-if="h.thumb" :src="h.thumb" alt="" />
              <ion-icon v-else :icon="h.look?.icon" />
            </div>
            <ion-label>
              <h3>{{ h.title }}</h3>
              <p v-if="h.subtitle">{{ h.subtitle }}</p>
            </ion-label>
            <strong v-if="h.amount !== null" slot="end" class="amount">{{ fmtShort(h.amount) }}</strong>
          </ion-item>
          <ion-item v-if="g.hits.length > PAGE && !expanded.has(g.key)" button :detail="false" lines="none" @click="expanded.add(g.key)">
            <ion-label color="primary">Voir les {{ g.hits.length }} résultats</ion-label>
          </ion-item>
        </ion-list>
      </section>

      <div v-if="!groups.length" class="empty">
        <ion-icon :icon="searchOutline" />
        <p v-if="searchQuery.trim().length >= 2">Aucun résultat pour « {{ searchQuery.trim() }} ».</p>
        <p v-else>Cherchez dans vos dépenses, revenus, emprunts, événements, achats, articles et recettes, tous mois confondus.</p>
      </div>

      <event-view :evenement="of('evenements')" :is-open="view === 'evenements'" @close="closeView('evenements')" @edit="edit('evenements', $event)" />
      <loan-view :emprunt="of('emprunts')" :is-open="view === 'emprunts'" @close="closeView('emprunts')" @edit="edit('emprunts', $event)" />
      <recipe-view :recette="of('recettes')" :is-open="view === 'recettes'" @close="closeView('recettes')" @edit="edit('recettes', $event)" />
      <entity-form :entity="form.entity" :row="form.row" :is-open="form.open" @close="form.open = false" @duplicated="onDuplicated" />
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  IonPage, IonToolbar, IonContent, IonSearchbar, IonList, IonItem, IonLabel, IonIcon, onIonViewDidEnter,
} from '@ionic/vue'
import { searchOutline } from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import EntityForm from '../components/EntityForm.vue'
import EventView from '../components/EventView.vue'
import LoanView from '../components/LoanView.vue'
import RecipeView from '../components/RecipeView.vue'
import { fmtShort, type EntityKey, type Row } from '../services/entities'
import { copyLines } from '../services/events'
import { canEdit } from '../services/permissions'
import { search, searchQuery, type SearchGroup } from '../services/search'
import { lookup } from '../services/store'
import { nb } from '../services/text'
import { depensesMonth } from '../services/viewState'

/** Résultats montrés par rubrique avant « Voir les … ». */
const PAGE = 5

const groups = computed(() => search(searchQuery.value))
const total = computed(() => groups.value.reduce((n, g) => n + g.hits.length, 0))
const expanded = reactive(new Set<EntityKey>())
const shown = (g: SearchGroup) => (expanded.has(g.key) ? g.hits : g.hits.slice(0, PAGE))
watch(searchQuery, () => expanded.clear())

const bar = ref<{ $el: HTMLIonSearchbarElement } | null>(null)
onIonViewDidEnter(() => {
  if (!searchQuery.value) void bar.value?.$el?.setFocus()
})

// --- Ouverture d'un résultat : sa fiche, son formulaire, ou sa liste si l'on ne peut pas le modifier
type Fiche = 'evenements' | 'emprunts' | 'recettes'
const view = ref<Fiche | null>(null)
const viewed = reactive<Record<Fiche, string>>({ evenements: '', emprunts: '', recettes: '' })
const of = (key: Fiche) => lookup(key, viewed[key]) ?? null
const form = reactive<{ open: boolean; entity: EntityKey; row: Row | null }>({ open: false, entity: 'depenses', row: null })
const router = useRouter()

function openView(key: Fiche, uuid: string) {
  viewed[key] = uuid
  view.value = key
}
function closeView(key: Fiche) {
  if (view.value === key) view.value = null
}
function openForm(entity: EntityKey, row: Row) {
  form.entity = entity
  form.row = row
  form.open = true
}
/** « Modifier » depuis une fiche : le formulaire s'ouvre une fois la fiche refermée. */
function edit(key: Fiche, row: Row) {
  view.value = null
  setTimeout(() => openForm(key, row), 350)
}
async function onDuplicated(copy: Row) {
  const { entity, row } = form
  if (entity === 'evenements' && row) await copyLines(row.uuid, copy.uuid)
  form.open = false
  setTimeout(() => openForm(entity, copy), 350)
}

function openHit(g: SearchGroup, row: Row) {
  if (g.key === 'evenements' || g.key === 'emprunts' || g.key === 'recettes') return openView(g.key, row.uuid)
  // Le contenu d'un événement se lit dans sa fiche.
  if (row.evenement_uuid && lookup('evenements', row.evenement_uuid)) return openView('evenements', row.evenement_uuid)
  if (canEdit(g.key, row)) return openForm(g.key, row)
  if (g.key === 'depenses') depensesMonth.value = String(row.date ?? '').slice(0, 7) || depensesMonth.value
  void router.push(g.to)
}
</script>

<style scoped>
.count { margin: 4px 20px 0; font-size: 14px; color: var(--ion-color-medium); }
.group-title { display: flex; align-items: center; gap: 8px; margin: 18px 20px 8px; font-size: 16px; font-weight: 700; }
.group-title ion-icon { font-size: 20px; color: var(--ion-color-primary); }
.group-title span { font-weight: 500; color: var(--ion-color-medium); }
ion-item h3 { font-size: 16px; font-weight: 600; }
.icon-tile { width: 40px; height: 40px; margin-inline-end: 12px; border-radius: 11px; font-size: 22px; overflow: hidden; }
.icon-tile img { width: 100%; height: 100%; object-fit: cover; }
.amount { font-size: 16px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
