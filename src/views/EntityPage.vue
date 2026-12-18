<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons v-if="def.back" slot="start">
          <ion-back-button :default-href="def.back" text="" />
        </ion-buttons>
        <ion-title>{{ def.title }}</ion-title>
        <ion-buttons slot="end">
          <ion-button v-if="entity === 'emprunts'" router-link="/tabs/emprunts/personnes" aria-label="Personnes">
            <ion-icon slot="icon-only" :icon="peopleOutline" />
          </ion-button>
          <ion-button v-if="mergeable" aria-label="Fusionner des doublons" @click="openMerge()">
            <ion-icon slot="icon-only" :icon="gitMergeOutline" />
          </ion-button>
          <ion-button :disabled="state.syncing" @click="sync">
            <ion-icon slot="icon-only" :icon="syncOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar v-if="isDepense || entity === 'evenements'">
        <ion-segment :value="entity" @ion-change="onSegment">
          <ion-segment-button value="depenses"><ion-label>Générales</ion-label></ion-segment-button>
          <ion-segment-button value="depenses_personnelles"><ion-label>Personnelles</ion-label></ion-segment-button>
          <ion-segment-button value="evenements"><ion-label>Événements</ion-label></ion-segment-button>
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
            <small>Je dois</small>
            <strong class="due">{{ fmt(loanTotals.emprunt.reste) }}</strong>
            <span>sur {{ fmt(loanTotals.emprunt.total) }} emprunté · {{ loanTotals.emprunt.open }} en cours</span>
          </div>
          <div>
            <small>On me doit</small>
            <strong class="owed">{{ fmt(loanTotals.pret.reste) }}</strong>
            <span>sur {{ fmt(loanTotals.pret.total) }} prêté · {{ loanTotals.pret.open }} en cours</span>
          </div>
        </div>
      </ion-toolbar>
      <ion-toolbar v-if="entity === 'evenements' && rows.length">
        <div class="loan-totals" :aria-label="query.trim() ? 'Totaux de la recherche' : 'Totaux des événements'">
          <div>
            <small>Payé</small>
            <strong class="due">{{ fmt(eventSums.paye) }}</strong>
            <span>{{ eventSums.dons ? `${fmt(eventSums.dons)} de participations` : `sur ${rows.length} événement(s)` }}</span>
          </div>
          <div>
            <small>Reste à payer</small>
            <strong>{{ fmt(eventSums.reste) }}</strong>
            <span>dépenses prévues non payées</span>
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

      <template v-if="entity === 'emprunts' && balances.length && !query.trim()">
        <ion-list inset class="balances">
          <ion-item button :detail="false" @click="showBalances = !showBalances">
            <ion-icon slot="start" :icon="peopleOutline" color="primary" />
            <ion-label>
              <h3>Par personne</h3>
              <p>{{ balances.length }} personne(s) avec un reste dû</p>
            </ion-label>
            <ion-icon slot="end" :icon="showBalances ? chevronUp : chevronDown" color="medium" />
          </ion-item>
          <template v-if="showBalances">
            <ion-item v-for="b in balances" :key="b.personne_uuid" button :detail="false" @click="filterPerson(b.personne_uuid)">
              <ion-label>
                <h3>{{ personName(b.personne_uuid) }}</h3>
                <p>
                  <span v-if="b.jeDois">Je lui dois {{ fmt(b.jeDois) }}</span>
                  <span v-if="b.jeDois && b.onMeDoit"> · </span>
                  <span v-if="b.onMeDoit">me doit {{ fmt(b.onMeDoit) }}</span>
                </p>
              </ion-label>
              <strong slot="end" :class="b.onMeDoit - b.jeDois >= 0 ? 'owed' : 'due'">
                {{ b.onMeDoit - b.jeDois >= 0 ? '+' : '−' }}{{ fmt(Math.abs(b.onMeDoit - b.jeDois)) }}
              </strong>
            </ion-item>
          </template>
        </ion-list>
      </template>

      <ion-list v-if="rows.length" inset>
        <ion-item-sliding v-for="row in shownRows" :key="row.uuid">
          <ion-item-options v-if="entity === 'emprunts' && canEdit(entity, row)" side="start">
            <ion-item-option color="success" @click="toggleRepaid(row, $event)">
              <ion-icon slot="top" :icon="row.rembourse ? arrowUndoOutline : checkmarkDoneOutline" />
              {{ row.rembourse ? 'Annuler' : 'Soldé' }}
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
              {{ row.rembourse ? 'Annuler' : 'Soldé' }}
            </ion-item-option>
            <ion-item-option
              v-if="isTransferable(entity) && canEdit(entity, row)"
              color="secondary"
              @click="onTransfer(row, $event)"
            >
              <ion-icon slot="top" :icon="swapHorizontalOutline" />
              Déplacer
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
        <p v-else-if="entity === 'evenements'">
          Préparez un mariage, un baptême ou un voyage : notez les dépenses prévues, puis cochez-les à mesure qu'elles sont payées.
        </p>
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

      <loan-view
        v-if="entity === 'emprunts'"
        :emprunt="viewing"
        :is-open="viewOpen"
        @close="viewOpen = false"
        @edit="onEditFromView"
      />

      <event-view
        v-if="entity === 'evenements'"
        :evenement="viewing"
        :is-open="viewOpen"
        @close="viewOpen = false"
        @edit="onEditFromView"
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
  chevronDown, chevronUp, gitMergeOutline, moonOutline, peopleOutline, searchOutline, swapHorizontalOutline, syncOutline, trashOutline,
} from 'ionicons/icons'
import EntityForm from '../components/EntityForm.vue'
import MergeModal from '../components/MergeModal.vue'
import RecipeView from '../components/RecipeView.vue'
import LoanView from '../components/LoanView.vue'
import EventView from '../components/EventView.vue'
import { chooseTransfer, isTransferable } from '../services/transfer'
import { copyLines, eventStatus, eventTotals, removeEvent } from '../services/events'
import { balancesByPerson, loanStatus, repaymentsOf, sensOf, settleAll, totalsBySens } from '../services/loans'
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
const SEGMENTS: Record<string, string> = {
  depenses: '/tabs/depenses',
  depenses_personnelles: '/tabs/depenses/perso',
  evenements: '/tabs/depenses/evenements',
}
function onSegment(ev: CustomEvent) {
  const target = SEGMENTS[String(ev.detail.value)] ?? '/tabs/depenses'
  if (ev.detail.value !== props.entity) router.replace(target)
}

// --- Recherche (sans tenir compte des accents ni de la casse)
const query = ref('')
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const searchText = (row: Row) => [def.value.label(row, lookup), subtitle(row), row.description].filter(Boolean).join(' ')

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

/** Emprunts : ce que je dois et ce qu'on me doit, sur les lignes affichées (toutes, ou celles de la recherche). */
const loanTotals = computed(() => totalsBySens(rows.value))
/** Événements : payé et reste à payer sur les lignes affichées. */
const eventSums = computed(() => (props.entity === 'evenements' ? eventTotals(rows.value) : { paye: 0, reste: 0, dons: 0 }))
const balances = computed(() => (props.entity === 'emprunts' ? balancesByPerson() : []))
const showBalances = ref(false)
const personName = (uuid: string) => (uuid ? lookup('personnes', uuid)?.nom ?? 'Personne supprimée' : 'Sans personne')
/** Toucher une personne filtre la liste sur son nom (les totaux suivent). */
function filterPerson(uuid: string) {
  if (uuid) query.value = personName(uuid)
}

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
/** Emprunt : sens, personnes et reste dû. */
function loanSubtitle(row: Row) {
  const st = loanStatus(row)
  const names = st.parts.map((p) => (p.personne_uuid ? personName(p.personne_uuid) : '')).filter(Boolean)
  const sens = sensOf(row) === 'pret' ? 'Prêté' : 'Emprunté'
  const who = names.length ? `${sens} à ${names.join(', ')}` : sens
  const etat = st.settled ? 'Soldé' : st.rembourse > 0 ? `Reste ${fmt(st.reste)}` : 'À rembourser'
  return [who, row.date, etat].filter(Boolean).join(' · ')
}

/** Événement : type, date, et où en sont les dépenses. */
function eventSubtitle(row: Row) {
  const st = eventStatus(row)
  const etat = !st.count
    ? 'Aucune dépense'
    : st.reste > 0
      ? `Reste ${fmt(st.reste)} à payer`
      : st.marge !== null && st.marge < 0
        ? `Budget dépassé de ${fmt(-st.marge)}`
        : 'Tout est payé'
  const dons = st.dons + st.donsNature
  return [def.value.subtitle?.(row, lookup), etat, dons > 0 && `${fmt(dons)} de participations`].filter(Boolean).join(' · ')
}

const subtitle = (row: Row) => {
  if (props.entity === 'emprunts') return loanSubtitle(row)
  if (props.entity === 'evenements') return eventSubtitle(row)
  const parts = [def.value.kind?.label, def.value.subtitle?.(row, lookup) ?? '']
  if (def.value.shared && !isMine(row) && row.auteur?.name) parts.push(`par ${row.auteur.name}`)
  return parts.filter(Boolean).join(' · ')
}
const amount = (row: Row) =>
  props.entity === 'evenements' ? eventStatus(row).paye : def.value.amount ? def.value.amount(row) : null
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
  if (props.entity === 'recettes' || props.entity === 'emprunts' || props.entity === 'evenements') {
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

/** Déplacer vers les dépenses générales, perso ou un événement (annulable). */
async function onTransfer(row: Row, ev: Event) {
  closeSliding(ev)
  if (isTransferable(props.entity)) await chooseTransfer(props.entity, row)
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
  // Un événement copié reprend ses dépenses, comme prévisions (ex. même fête l'an prochain).
  if (copy && props.entity === 'evenements') await copyLines(row.uuid, copy.uuid)
  if (copy) openForm(copy) // la copie s'ouvre pour être ajustée tout de suite
}

/** La copie s'ouvre une fois le formulaire d'origine refermé. */
async function onDuplicated(copy: Row) {
  if (props.entity === 'evenements' && editing.value) await copyLines(editing.value.uuid, copy.uuid)
  formOpen.value = false
  await nextTick()
  setTimeout(() => openForm(copy), 350)
}

/**
 * Glissement « Soldé » : enregistre un versement du reste pour chaque personne (annulable).
 * « Annuler » sur un emprunt soldé : retire la case d'un ancien emprunt, sinon ouvre la fiche pour choisir le versement.
 */
async function toggleRepaid(row: Row, ev: Event) {
  closeSliding(ev)
  if (!row.rembourse) {
    const before = new Set(repaymentsOf(row.uuid).map((r) => r.uuid))
    const date = new Date().toISOString().slice(0, 10)
    await settleAll(row, date)
    const created = repaymentsOf(row.uuid).filter((r) => !before.has(r.uuid))
    const toast = await toastController.create({
      message: `« ${row.description} » soldé`,
      duration: 4000,
      position: 'bottom',
      buttons: [
        {
          text: 'Annuler',
          role: 'cancel',
          handler: () => {
            if (created.length) for (const r of created) void remove('remboursements', r.uuid)
            else void update('emprunts', row.uuid, { rembourse: false, date_remboursement: null })
          },
        },
      ],
    })
    await toast.present()
  } else if (!repaymentsOf(row.uuid).length) {
    await update('emprunts', row.uuid, { rembourse: false, date_remboursement: null })
  } else {
    onRowClick(row)
  }
}

/** Supprime tout de suite, avec un bouton pour annuler (plus rapide qu'une confirmation). */
async function confirmRemove(row: Row, ev?: Event) {
  if (ev) closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(row))
  const entity = props.entity
  // Un événement part avec ses dépenses, et revient avec elles si l'on annule.
  const undo = entity === 'evenements' ? await removeEvent(row) : null
  if (!undo) await remove(entity, row.uuid)

  const toast = await toastController.create({
    message: `« ${def.value.label(snapshot, lookup)} » supprimé`,
    duration: 4000,
    position: 'bottom',
    buttons: [{ text: 'Annuler', role: 'cancel', handler: () => void (undo ? undo() : restore(entity, snapshot)) }],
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
  grid-template-columns: repeat(2, 1fr);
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
.loan-totals .owed,
.balances .owed {
  color: var(--ion-color-success);
}
.balances strong {
  font-variant-numeric: tabular-nums;
}
.balances .due {
  color: var(--ion-color-danger);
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
