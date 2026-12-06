<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons v-if="def.back" slot="start">
          <ion-back-button :default-href="def.back" text="" />
        </ion-buttons>
        <ion-title>{{ def.title }}</ion-title>
        <ion-buttons slot="end">
          <ion-button v-if="mergeable" aria-label="Fusionner des doublons" @click="openMerge()">
            <ion-icon slot="icon-only" :icon="gitMergeOutline" />
          </ion-button>
          <ion-button :disabled="state.syncing" @click="sync">
            <ion-icon slot="icon-only" :icon="syncOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar v-if="isDepense">
        <ion-segment :value="entity" @ion-change="onSegment">
          <ion-segment-button value="depenses"><ion-label>Générales</ion-label></ion-segment-button>
          <ion-segment-button value="depenses_personnelles"><ion-label>Personnelles</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
      <ion-toolbar v-if="isDepense">
        <div class="month-nav">
          <ion-button fill="clear" aria-label="Mois précédent" @click="shiftMonth(-1)">
            <ion-icon slot="icon-only" :icon="chevronBack" />
          </ion-button>
          <div class="month-title">
            <strong>{{ query.trim() ? 'Recherche, tous les mois' : monthLabel }}</strong>
            <small>{{ rows.length }} dépense(s) · {{ fmt(monthTotal) }}</small>
          </div>
          <ion-button fill="clear" aria-label="Mois suivant" :disabled="isCurrentMonth" @click="shiftMonth(1)">
            <ion-icon slot="icon-only" :icon="chevronForward" />
          </ion-button>
        </div>
      </ion-toolbar>
      <ion-toolbar v-if="entity === 'emprunts' && rows.length">
        <div class="loan-totals" :aria-label="query.trim() ? 'Totaux de la recherche' : 'Totaux des emprunts'">
          <div>
            <small>Total emprunté</small>
            <strong>{{ fmt(loanTotals.total) }}</strong>
            <span>{{ rows.length }} emprunt(s)</span>
          </div>
          <div>
            <small>Remboursé</small>
            <strong class="paid">{{ fmt(loanTotals.rembourse) }}</strong>
            <span>{{ loanTotals.countRembourse }} emprunt(s)</span>
          </div>
          <div>
            <small>Reste à rembourser</small>
            <strong class="due">{{ fmt(loanTotals.reste) }}</strong>
            <span>{{ rows.length - loanTotals.countRembourse }} emprunt(s)</span>
          </div>
        </div>
      </ion-toolbar>
      <ion-toolbar v-if="def.searchable">
        <ion-searchbar
          :value="query"
          placeholder="Rechercher"
          :debounce="100"
          @ion-input="query = $event.detail.value ?? ''"
        />
      </ion-toolbar>
    </ion-header>

    <ion-content :class="{ 'with-fab': canCreate(entity) }">
      <ion-refresher slot="fixed" @ion-refresh="onRefresh">
        <ion-refresher-content />
      </ion-refresher>

      <ion-note v-if="state.error" color="danger" class="ion-padding ion-text-center" style="display: block">
        {{ state.error }}
      </ion-note>
      <ion-note v-else-if="pendingCount() > 0" class="ion-padding ion-text-center" style="display: block">
        {{ pendingCount() }} élément(s) en attente de synchronisation
      </ion-note>

      <ion-list v-if="rows.length" inset>
        <ion-item-sliding v-for="row in shownRows" :key="row.uuid">
          <ion-item-options v-if="entity === 'emprunts' && canEdit(entity, row)" side="start">
            <ion-item-option color="success" @click="toggleRepaid(row, $event)">
              <ion-icon slot="top" :icon="row.rembourse ? arrowUndoOutline : checkmarkDoneOutline" />
              {{ row.rembourse ? 'Annuler' : 'Remboursé' }}
            </ion-item-option>
          </ion-item-options>

          <ion-item button :detail="false" @click="onRowClick(row)">
            <div v-if="def.image" slot="start" class="avatar">
              <img v-if="thumb(row)" :src="thumb(row)!" alt="" />
              <span v-else>{{ initial(row) }}</span>
            </div>
            <div v-else-if="def.kind" slot="start" class="avatar kind" :class="def.kind?.tone">
              <ion-icon :icon="def.kind?.icon" />
            </div>
            <ion-label>
              <h2>{{ def.label(row, lookup) }}</h2>
              <p v-if="subtitle(row)">{{ subtitle(row) }}</p>
            </ion-label>
            <div slot="end" class="end">
              <span
                v-if="amount(row) !== null"
                class="amount"
                :class="[def.tone, { done: def.done?.(row) }]"
              >{{ fmt(amount(row)) }}</span>
              <ion-icon class="sync" :icon="row.synced ? cloudDoneOutline : cloudOfflineOutline" />
            </div>
            <!-- Souris : les actions de glissement (dupliquer, fusionner, supprimer...) s'ouvrent par ce bouton. -->
            <ion-button
              v-if="canEdit(entity, row) || (def.duplicable && canCreate(entity))"
              slot="end"
              class="more"
              fill="clear"
              color="medium"
              aria-label="Actions"
              @click.stop="openActions($event)"
            >
              <ion-icon slot="icon-only" :icon="ellipsisHorizontal" />
            </ion-button>
          </ion-item>

          <ion-item-options v-if="canEdit(entity, row) || (def.duplicable && canCreate(entity))" side="end">
            <ion-item-option
              v-if="entity === 'emprunts' && canEdit(entity, row)"
              class="pointer-only"
              color="success"
              @click="toggleRepaid(row, $event)"
            >
              <ion-icon slot="top" :icon="row.rembourse ? arrowUndoOutline : checkmarkDoneOutline" />
              {{ row.rembourse ? 'Annuler' : 'Remboursé' }}
            </ion-item-option>
            <ion-item-option v-if="mergeable" color="tertiary" @click="openMerge(row, $event)">
              <ion-icon slot="top" :icon="gitMergeOutline" />
              Fusionner
            </ion-item-option>
            <ion-item-option v-if="def.duplicable && canCreate(entity)" color="medium" @click="onDuplicate(row, $event)">
              <ion-icon slot="top" :icon="copyOutline" />
              Dupliquer
            </ion-item-option>
            <ion-item-option v-if="canEdit(entity, row)" color="danger" @click="confirmRemove(row, $event)">
              <ion-icon slot="icon-only" :icon="trashOutline" />
            </ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>

      <div v-else-if="query.trim()" class="empty">
        <ion-icon :icon="searchOutline" />
        <p>Aucun résultat pour « {{ query.trim() }} ».</p>
      </div>
      <div v-else class="empty">
        <ion-icon :icon="moonOutline" />
        <p v-if="isDepense">Aucune dépense en {{ monthLabel }}.</p>
        <p v-else>Rien pour l'instant.</p>
        <ion-button v-if="canCreate(entity)" size="small" @click="openForm()">
          <ion-icon slot="start" :icon="addOutline" />
          Ajouter
        </ion-button>
      </div>

      <!-- Affichage progressif : 40 lignes à la fois, la suite se charge en défilant. -->
      <ion-infinite-scroll :disabled="shownRows.length >= rows.length" threshold="300px" @ion-infinite="onInfinite">
        <ion-infinite-scroll-content />
      </ion-infinite-scroll>

      <ion-note v-if="!canCreate(entity)" class="ion-padding ion-text-center" style="display: block">
        Votre rôle (lecteur) permet seulement de consulter les données communes.
      </ion-note>

      <ion-fab v-if="canCreate(entity)" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button color="secondary" @click="openForm()">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>

      <entity-form
        :entity="entity"
        :is-open="formOpen"
        :row="editing"
        @close="formOpen = false"
        @duplicated="onDuplicated"
      />

      <recipe-view
        v-if="entity === 'recettes'"
        :recette="viewing"
        :is-open="viewOpen"
        @close="viewOpen = false"
        @edit="onEditFromView"
      />

      <merge-modal
        v-if="mergeable"
        :entity="(entity as MergeableKey)"
        :is-open="mergeOpen"
        :start="mergeStart"
        @close="mergeOpen = false"
      />
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonBackButton, IonContent, IonList,
  IonItem, IonLabel, IonIcon, IonNote, IonFab, IonFabButton, IonItemSliding, IonItemOptions, IonItemOption,
  IonSegment, IonSegmentButton, IonSearchbar, IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent, toastController,
} from '@ionic/vue'
import { useRouter } from 'vue-router'
import {
  addOutline, arrowUndoOutline, checkmarkDoneOutline, chevronBack, chevronForward, cloudDoneOutline, cloudOfflineOutline, copyOutline, ellipsisHorizontal,
  gitMergeOutline, moonOutline, searchOutline, syncOutline, trashOutline,
} from 'ionicons/icons'
import EntityForm from '../components/EntityForm.vue'
import MergeModal from '../components/MergeModal.vue'
import RecipeView from '../components/RecipeView.vue'
import { isMergeable, type MergeableKey } from '../services/merge'
import { entityByKey, fmt, type EntityKey, type Row } from '../services/entities'
import { state, lookup, duplicate, remove, restore, update, visible, sync, pendingCount } from '../services/store'
import { compareRecent, sortByLabel } from '../services/sorting'
import { periodOf, shiftPeriod } from '../services/stats'
import { depensesMonth } from '../services/viewState'
import { canCreate, canEdit, isMine } from '../services/permissions'

const props = defineProps<{ entity: EntityKey }>()

const def = computed(() => entityByKey(props.entity))
const router = useRouter()

const isDepense = computed(() => props.entity === 'depenses' || props.entity === 'depenses_personnelles')

/** Bascule entre les dépenses générales et personnelles (deux routes sœurs dans l'onglet Dépenses). */
function onSegment(ev: CustomEvent) {
  const target = ev.detail.value === 'depenses_personnelles' ? '/tabs/depenses/perso' : '/tabs/depenses'
  if (ev.detail.value !== props.entity) router.replace(target)
}

// --- Recherche (sans tenir compte des accents ni de la casse)
const query = ref('')
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const searchText = (row: Row) =>
  [def.value.label(row, lookup), def.value.subtitle?.(row, lookup), row.description].filter(Boolean).join(' ')

/** Données datées : les plus récentes d'abord ; catalogue : ordre alphabétique. */
const ordered = computed(() => {
  const all = visible(props.entity)
  return def.value.fields.some((f) => f.key === 'date')
    ? [...all].sort(compareRecent)
    : sortByLabel(all, (r) => def.value.label(r, lookup))
})

// --- Mois affiché (dépenses uniquement) : une recherche porte sur tous les mois
const currentMonth = periodOf(new Date().toISOString().slice(0, 10), 'month')
const isCurrentMonth = computed(() => depensesMonth.value === currentMonth)
const monthLabel = computed(() => {
  const [y, m] = depensesMonth.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
})
const shiftMonth = (delta: number) => {
  depensesMonth.value = shiftPeriod(depensesMonth.value, 'month', delta)
}
const monthTotal = computed(() =>
  rows.value.reduce((sum, r) => sum + (def.value.amount ? def.value.amount(r) : 0), 0),
)

/** Emprunts : totaux des lignes affichées (toutes, ou celles de la recherche). */
const loanTotals = computed(() => {
  let total = 0
  let rembourse = 0
  let countRembourse = 0
  for (const r of rows.value) {
    const m = Number(r.montant) || 0
    total += m
    if (r.rembourse) {
      rembourse += m
      countRembourse++
    }
  }
  return { total, rembourse, reste: total - rembourse, countRembourse }
})

const rows = computed(() => {
  const all =
    isDepense.value && !query.value.trim()
      ? ordered.value.filter((r) => String(r.date ?? '').slice(0, 7) === depensesMonth.value)
      : ordered.value
  const q = normalize(query.value.trim())
  return q ? all.filter((r) => normalize(searchText(r)).includes(q)) : all
})

// --- Affichage progressif : on ne dessine que les premières lignes, la suite arrive au défilement
const PAGE = 40
const limit = ref(PAGE)
const shownRows = computed(() => rows.value.slice(0, limit.value))
watch([query, depensesMonth, () => props.entity], () => (limit.value = PAGE))

function onInfinite(ev: Event) {
  limit.value += PAGE
  setTimeout(() => (ev.target as unknown as { complete: () => void }).complete(), 0)
}

// --- Affichage d'une ligne
const thumb = (row: Row) => def.value.image?.(row) ?? null
/** Type de dépense, détail, et auteur quand la ligne commune vient de quelqu'un d'autre. */
const subtitle = (row: Row) => {
  const parts = [def.value.kind?.label, def.value.subtitle?.(row, lookup) ?? '']
  if (def.value.shared && !isMine(row) && row.auteur?.name) parts.push(`par ${row.auteur.name}`)
  return parts.filter(Boolean).join(' · ')
}
const amount = (row: Row) => (def.value.amount ? def.value.amount(row) : null)
const initial = (row: Row) => (def.value.label(row, lookup).trim().charAt(0) || '?').toUpperCase()

// --- Formulaire
const formOpen = ref(false)
const editing = ref<Row | null>(null)

function openForm(row?: Row) {
  editing.value = row ?? null
  formOpen.value = true
}

// --- Recettes : on ouvre d'abord la fiche (lecture), « Modifier » mène au formulaire
const viewing = ref<Row | null>(null)
const viewOpen = ref(false)

function onRowClick(row: Row) {
  if (props.entity === 'recettes') {
    viewing.value = row
    viewOpen.value = true
  } else if (canEdit(props.entity, row)) {
    openForm(row)
  }
}

function onEditFromView(row: Row) {
  viewOpen.value = false
  setTimeout(() => openForm(row), 350)
}

// --- Actions sur une ligne
/** Referme la ligne glissée après une action. */
/** Ouvre les actions d'une ligne sans glisser (souris, clavier). */
function openActions(ev: Event) {
  const sliding = (ev.target as HTMLElement | null)?.closest('ion-item-sliding') as
    | (HTMLElement & { open?: (side: 'start' | 'end') => Promise<void> })
    | null
  sliding?.open?.('end')
}

function closeSliding(ev: Event) {
  const sliding = (ev.target as HTMLElement | null)?.closest('ion-item-sliding') as
    | (HTMLElement & { close?: () => Promise<void> })
    | null
  sliding?.close?.()
}

async function onDuplicate(row: Row, ev: Event) {
  closeSliding(ev)
  const copy = await duplicate(props.entity, row.uuid)
  if (copy) openForm(copy) // la copie s'ouvre pour être ajustée tout de suite
}

/** La copie s'ouvre une fois le formulaire d'origine refermé. */
async function onDuplicated(copy: Row) {
  formOpen.value = false
  await nextTick()
  setTimeout(() => openForm(copy), 350)
}

async function toggleRepaid(row: Row, ev: Event) {
  closeSliding(ev)
  const done = !row.rembourse
  await update('emprunts', row.uuid, {
    rembourse: done,
    date_remboursement: done ? new Date().toISOString().slice(0, 10) : null,
  })
}

/** Supprime tout de suite, avec un bouton pour annuler (plus rapide qu'une confirmation). */
async function confirmRemove(row: Row, ev?: Event) {
  if (ev) closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(row))
  const entity = props.entity
  await remove(entity, row.uuid)

  const toast = await toastController.create({
    message: `« ${def.value.label(snapshot, lookup)} » supprimé`,
    duration: 4000,
    position: 'bottom',
    buttons: [{ text: 'Annuler', role: 'cancel', handler: () => void restore(entity, snapshot) }],
  })
  await toast.present()
}

// --- Fusion des doublons (marques, fournisseurs, articles)
const mergeable = computed(() => isMergeable(props.entity) && canCreate(props.entity))
const mergeOpen = ref(false)
const mergeStart = ref<Row | null>(null)

function openMerge(row?: Row, ev?: Event) {
  if (ev) closeSliding(ev)
  mergeStart.value = row ?? null
  mergeOpen.value = true
}

async function onRefresh(ev: CustomEvent) {
  await sync()
  ;(ev.target as unknown as { complete: () => void }).complete()
}
</script>

<style scoped>
.loan-totals {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 4px 12px 8px;
}
.loan-totals > div {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 14px;
  background: rgba(var(--ion-color-primary-rgb), 0.07);
}
.loan-totals small,
.loan-totals span {
  font-size: 11px;
  color: var(--ion-color-medium);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.loan-totals strong {
  font-size: 15px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.loan-totals .paid {
  color: var(--ion-color-success);
}
.loan-totals .due {
  color: var(--ion-color-danger);
}

.month-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
}
.month-title {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.month-title strong {
  text-transform: capitalize;
}
.month-title small {
  color: var(--ion-color-medium);
  font-variant-numeric: tabular-nums;
}
.avatar {
  width: 44px;
  height: 44px;
  margin-inline-end: 12px;
  border-radius: 12px;
  overflow: hidden;
  display: grid;
  place-items: center;
  font-weight: 700;
  color: var(--ion-color-primary);
  background: rgba(var(--ion-color-primary-rgb), 0.14);
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.avatar.kind {
  font-size: 22px;
}
.avatar.kind.secondary {
  color: var(--ion-color-secondary-shade);
  background: rgba(var(--ion-color-secondary-rgb), 0.2);
}
.end {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
.amount {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.amount.success {
  color: var(--ion-color-success);
}
.amount.danger {
  color: var(--ion-color-danger);
}
.amount.secondary {
  color: var(--ion-color-secondary-shade);
}
.amount.medium {
  color: var(--ion-color-medium);
}
.amount.done {
  text-decoration: line-through;
  opacity: 0.55;
}
.sync {
  font-size: 13px;
  color: var(--ion-color-medium);
  opacity: 0.7;
}
.empty {
  text-align: center;
  padding: 72px 24px;
  color: var(--ion-color-medium);
}
.empty ion-icon {
  font-size: 56px;
  opacity: 0.5;
}

/* Bouton « Actions » et option « Remboursé » en bout de ligne : seulement avec une souris. */
.more,
.pointer-only {
  display: none;
}
@media (hover: hover) and (pointer: fine) {
  .more {
    display: inline-flex;
    margin-inline-start: 4px;
  }
  .pointer-only {
    display: flex;
  }
}
</style>
