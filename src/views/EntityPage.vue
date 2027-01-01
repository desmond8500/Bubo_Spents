<template>
  <ion-page>
    <app-header :title="pageTitle" :back="def.back" :search="!!def.searchable" @search="toggleSearch">
      <template #end>
        <ion-button v-if="mergeable" aria-label="Fusionner des doublons" @click="openMerge()">
          <ion-icon slot="icon-only" :icon="gitMergeOutline" />
        </ion-button>
      </template>
      <ion-toolbar v-if="inDepenses">
        <ion-segment scrollable :value="entity" @ion-change="onSegment">
          <ion-segment-button value="depenses"><ion-label>Générales</ion-label></ion-segment-button>
          <ion-segment-button value="depenses_personnelles"><ion-label>Personnelles</ion-label></ion-segment-button>
          <ion-segment-button value="evenements"><ion-label>Événements</ion-label></ion-segment-button>
          <ion-segment-button value="charges"><ion-label>Charges</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
      <ion-toolbar v-if="def.searchable && searchShown">
        <ion-searchbar
          ref="searchbar"
          :value="query"
          :placeholder="searchPlaceholder"
          :debounce="100"
          @ion-input="query = $event.detail.value ?? ''"
        />
      </ion-toolbar>
    </app-header>

    <ion-content :class="{ 'with-fab': canCreate(entity) }">
      <ion-refresher slot="fixed" @ion-refresh="onRefresh">
        <ion-refresher-content />
      </ion-refresher>

      <ion-note v-if="state.error" :color="state.offline ? 'medium' : 'danger'" class="ion-padding ion-text-center" style="display: block">
        {{ state.error }}
      </ion-note>
      <ion-note v-else-if="pendingCount() > 0" class="ion-padding ion-text-center" style="display: block">
        {{ nb(pendingCount(), 'élément') }} en attente de synchronisation
      </ion-note>

      <!-- Dépenses : mois affiché et total du mois. -->
      <template v-if="isDepense || entity === 'charges'">
        <div class="month-nav">
          <ion-button fill="clear" aria-label="Mois précédent" @click="shiftMonth(-1)">
            <ion-icon slot="icon-only" :icon="chevronBack" />
          </ion-button>
          <strong>{{ query.trim() ? 'Recherche, tous les mois' : monthLabel }}</strong>
          <ion-button fill="clear" aria-label="Mois suivant" :disabled="isCurrentMonth" @click="shiftMonth(1)">
            <ion-icon slot="icon-only" :icon="chevronForward" />
          </ion-button>
        </div>
        <div v-if="isDepense" class="bubo-card total-row">
          <span class="label">Total des dépenses</span>
          <span class="value out">{{ fmtShort(monthTotal) }}</span>
        </div>
      </template>

      <!-- Charges mensuelles : où en est le mois affiché. -->
      <div v-if="entity === 'charges' && !query.trim() && monthCharges.items.length" class="bubo-card charges-card">
        <div class="charges-line">
          <span>Reste à payer <strong>{{ fmtShort(monthCharges.reste) }}</strong></span>
          <span>Payé <strong class="in">{{ fmtShort(monthCharges.paye) }}</strong></span>
        </div>
        <div class="amber-bar"><span :style="{ width: `${chargesPct}%` }" /></div>
        <small>Total du mois : {{ fmtShort(monthCharges.total) }}</small>
      </div>

      <!-- Revenus : total et évolution sur 6 mois. -->
      <template v-if="entity === 'revenus'">
        <div class="bubo-card total-row">
          <span class="label">{{ incomeLabel }}</span>
          <span class="value in">{{ fmtShort(monthTotal) }}</span>
        </div>
        <div class="bubo-card">
          <div class="card-title"><ion-icon :icon="barChartOutline" class="in" /> Évolution sur 6 mois</div>
          <trend-chart :points="incomeTrend" />
        </div>
      </template>

      <!-- Emprunts : ce que je dois, ce qu'on me doit, raccourcis. -->
      <template v-if="entity === 'emprunts'">
        <div class="stat-grid">
          <div class="bubo-card">
            <span class="stat-label"><ion-icon class="out" :icon="arrowUpRight" /> À rembourser</span>
            <span class="stat-value out">{{ fmtShort(loanTotals.emprunt.reste) }}</span>
          </div>
          <div class="bubo-card">
            <span class="stat-label"><ion-icon class="in" :icon="arrowDownRight" /> À recevoir</span>
            <span class="stat-value in">{{ fmtShort(loanTotals.pret.reste) }}</span>
          </div>
        </div>
        <div class="stat-grid">
          <router-link class="shortcut inline" to="/tabs/emprunts/personnes">
            <ion-icon :icon="peopleOutline" /> <span>Personnes</span> <ion-icon class="chev" :icon="chevronForward" />
          </router-link>
          <router-link class="shortcut inline" to="/tabs/emprunts/remboursements">
            <ion-icon :icon="swapHorizontalOutline" /> <span>Remboursements</span> <ion-icon class="chev" :icon="chevronForward" />
          </router-link>
        </div>
      </template>

      <!-- Événements : payé et reste à payer. -->
      <div v-if="entity === 'evenements' && rows.length" class="stat-grid">
        <div class="bubo-card">
          <span class="stat-label">Payé</span>
          <span class="stat-value out">{{ fmtShort(eventSums.paye) }}</span>
        </div>
        <div class="bubo-card">
          <span class="stat-label">Reste à payer</span>
          <span class="stat-value">{{ fmtShort(eventSums.reste) }}</span>
        </div>
      </div>

      <h2 v-if="entity === 'emprunts' && rows.length" class="section-title">
        {{ query.trim() ? 'Résultats' : 'Emprunts et prêts' }} ({{ rows.length }})
      </h2>

      <template v-if="rows.length">
        <ion-list v-for="g in groups" :key="g.key" inset :class="['rows', listStyle]">
          <ion-item v-if="g.title" button :detail="false" class="group-head" @click="toggleGroup(g.key)">
            <ion-icon slot="start" :icon="calendarOutline" />
            <ion-label>{{ g.title }}</ion-label>
            <ion-icon slot="end" :icon="collapsed.has(g.key) ? chevronDown : chevronUp" />
          </ion-item>
          <template v-if="!collapsed.has(g.key)">
            <ion-item-sliding v-for="row in g.rows" :key="row.uuid">
              <ion-item-options v-if="entity === 'emprunts' && canEdit(entity, row)" side="start">
                <ion-item-option color="success" @click="toggleRepaid(row, $event)">
                  <ion-icon slot="top" :icon="row.rembourse ? arrowUndoOutline : checkmarkDoneOutline" />
                  {{ row.rembourse ? 'Annuler' : 'Soldé' }}
                </ion-item-option>
              </ion-item-options>

              <ion-item button :detail="true" @click="onRowClick(row)">
                <div v-if="def.image || thumb(row) || tileIcon(row)" slot="start" class="avatar" :class="tileTone(row)">
                  <img v-if="thumb(row)" :src="thumb(row)!" alt="" />
                  <ion-icon v-else-if="tileIcon(row)" :icon="tileIcon(row)!" />
                  <span v-else>{{ initial(row) }}</span>
                </div>
                <div v-else-if="initialsStyle" slot="start" class="avatar-initials">{{ initials(row) }}</div>
                <div v-else-if="def.kind" slot="start" class="avatar kind" :class="def.kind?.tone">
                  <ion-icon :icon="def.kind?.icon" />
                </div>
                <ion-label>
                  <h2>{{ rowTitle(row) }}</h2>
                  <p v-if="rowSubtitle(row)" class="sub">
                    <span v-if="modeBadge(row)" class="mode-badge" :class="`m-${row.mode_paiement}`" aria-hidden="true">{{ modeBadge(row) }}</span>
                    {{ rowSubtitle(row) }}
                  </p>
                  <div v-if="entity === 'emprunts'" class="loan-progress">
                    <div class="amber-bar"><span :style="{ width: loanPct(row) + '%' }" /></div>
                  </div>
                </ion-label>
                <div slot="end" class="end">
                  <span
                    v-if="amount(row) !== null"
                    class="amount"
                    :class="[amountTone(row), { done: def.done?.(row) }]"
                  >{{ fmtShort(amount(row)) }}</span>
                  <span v-if="entity === 'emprunts'" class="pct">{{ loanPct(row) }} %</span>
                  <ion-icon v-else-if="!row.synced" class="sync" :icon="cloudOfflineOutline" aria-label="Pas encore synchronisé" />
                </div>
                <ion-button
                  v-if="chargeState(row) && !chargeState(row)!.payee"
                  slot="end"
                  class="pay"
                  size="small"
                  fill="outline"
                  @click.stop="onPay(row)"
                >
                  Payer
                </ion-button>
                <ion-icon v-else-if="chargeState(row)" slot="end" class="paid-check" :icon="checkmarkCircle" aria-label="Payée" />
                <ion-button
                  v-if="quickChild(row)"
                  slot="end"
                  class="plus"
                  aria-label="Ajouter un article"
                  @click.stop="addChild(row)"
                >
                  <ion-icon slot="icon-only" :icon="addOutline" />
                </ion-button>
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
                <ion-item-option v-if="chargeState(row)?.payee" color="medium" @click="onUnpay(row, $event)">
                  <ion-icon slot="top" :icon="arrowUndoOutline" />
                  Pas payée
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
                <ion-item-option v-if="entity === 'evenements' && isSharedWithMe(row)" color="danger" @click="onLeave(row, $event)">
                  <ion-icon slot="top" :icon="exitOutline" />
                  Quitter
                </ion-item-option>
                <ion-item-option v-else-if="canEdit(entity, row)" color="danger" @click="confirmRemove(row, $event)">
                  <ion-icon slot="icon-only" :icon="trashOutline" />
                </ion-item-option>
              </ion-item-options>
            </ion-item-sliding>
          </template>
        </ion-list>
      </template>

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
        <p v-else-if="entity === 'charges'">
          Aucune charge en {{ monthLabel }}. Notez vos dépenses régulières (loyer, internet, courses fixes…) : elles reviennent
          chaque mois, à cocher quand elles sont payées.
        </p>
        <p v-else>Rien pour l'instant.</p>
        <ion-button v-if="canCreate(entity)" size="small" @click="openForm()">
          <ion-icon slot="start" :icon="addOutline" />
          Ajouter
        </ion-button>
      </div>

      <!-- Emprunts : soldes par personne (toucher une personne filtre la liste). -->
      <ion-list v-if="entity === 'emprunts' && balances.length && !query.trim()" inset class="balances">
        <ion-item button :detail="false" @click="showBalances = !showBalances">
          <ion-icon slot="start" :icon="peopleOutline" color="primary" />
          <ion-label>
            <h3>Par personne</h3>
            <p>{{ nb(balances.length, 'personne') }} avec un reste dû</p>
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

      <!-- Affichage progressif : 40 lignes à la fois, la suite se charge en défilant. -->
      <ion-infinite-scroll :disabled="shownRows.length >= rows.length" threshold="300px" @ion-infinite="onInfinite">
        <ion-infinite-scroll-content />
      </ion-infinite-scroll>

      <ion-note v-if="!canCreate(entity)" class="ion-padding ion-text-center" style="display: block">
        Votre rôle (lecteur) permet seulement de consulter les données communes.
      </ion-note>

      <ion-fab v-if="canCreate(entity)" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button :aria-label="`Ajouter : ${def.noun?.label ?? 'élément'}`" @click="openForm()">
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

      <entity-form
        v-if="childEntity"
        entity="articles"
        :is-open="childOpen"
        :defaults="childDefaults"
        @close="childOpen = false"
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
        :evenement="viewing && (lookup('evenements', viewing.uuid) ?? viewing)"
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
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  IonPage, IonToolbar, IonButton, IonContent, IonList,
  IonItem, IonLabel, IonIcon, IonNote, IonFab, IonFabButton, IonItemSliding, IonItemOptions, IonItemOption,
  IonSegment, IonSegmentButton, IonSearchbar, IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent, alertController, toastController,
} from '@ionic/vue'
import { useRouter } from 'vue-router'
import {
  addOutline, arrowUndoOutline, barChartOutline, basketOutline, calendarOutline, checkmarkCircle, checkmarkDoneOutline, chevronBack, chevronForward,
  cloudOfflineOutline, copyOutline, ellipsisHorizontal, exitOutline, chevronDown, chevronUp, flashOutline, gameControllerOutline, gitMergeOutline,
  heartOutline, homeOutline, layersOutline, medkitOutline, moonOutline, peopleOutline, schoolOutline, searchOutline, shirtOutline,
  storefrontOutline, swapHorizontalOutline, trashOutline, busOutline,
} from 'ionicons/icons'
import EntityForm from '../components/EntityForm.vue'
import AppHeader from '../components/AppHeader.vue'
import TrendChart from '../components/TrendChart.vue'
import { arrowDownRight, arrowUpRight } from '../services/icons'
import MergeModal from '../components/MergeModal.vue'
import RecipeView from '../components/RecipeView.vue'
import LoanView from '../components/LoanView.vue'
import EventView from '../components/EventView.vue'
import { chooseTransfer, isTransferable } from '../services/transfer'
import { copyLines, eventStatus, eventTotals, removeEvent } from '../services/events'
import { isSharedWithMe, leaveEvent, shareError, shareLabel } from '../services/sharing'
import { chargesOf, payCharge, paymentDate, unpayCharge } from '../services/charges'
import { balancesByPerson, loanStatus, repaymentsOf, sensOf, settleAll, totalsBySens } from '../services/loans'
import { isMergeable, type MergeableKey } from '../services/merge'
import { entityByKey, fmt, fmtShort, periodeLabel, MODES_PAIEMENT, type EntityKey, type Row } from '../services/entities'
import { state, lookup, duplicate, remove, restore, update, visible, sync, pendingCount } from '../services/store'
import { compareRecent, sortByLabel } from '../services/sorting'
import { periodOf, shiftPeriod } from '../services/stats'
import { depensesMonth } from '../services/viewState'
import { canCreate, canEdit, isMine } from '../services/permissions'
import { nb } from '../services/text'

const props = defineProps<{ entity: EntityKey }>()

const def = computed(() => entityByKey(props.entity))
const router = useRouter()

const isDepense = computed(() => props.entity === 'depenses' || props.entity === 'depenses_personnelles')

/** Générales, personnelles, événements et charges mensuelles : les parties de l'onglet Dépenses. */
const inDepenses = computed(() => props.entity in SEGMENTS)

/** Bascule entre les dépenses générales et personnelles (deux routes sœurs dans l'onglet Dépenses). */
const SEGMENTS: Record<string, string> = {
  depenses: '/tabs/depenses',
  depenses_personnelles: '/tabs/depenses/perso',
  evenements: '/tabs/depenses/evenements',
  charges: '/tabs/depenses/charges',
}
function onSegment(ev: CustomEvent) {
  const target = SEGMENTS[String(ev.detail.value)] ?? '/tabs/depenses'
  if (ev.detail.value !== props.entity) router.replace(target)
}

/** Les quatre parties de l'onglet Dépenses partagent le titre « Dépenses ». */
const pageTitle = computed(() => (inDepenses.value ? 'Dépenses' : def.value.title))

// --- Recherche (sans tenir compte des accents ni de la casse)
const query = ref('')
/** Barre de recherche visible d'emblée pour les dépenses et le catalogue, sinon ouverte par la loupe. */
const SEARCH_OPEN: EntityKey[] = ['depenses', 'depenses_personnelles', 'articles', 'categories', 'marques', 'fournisseurs']
const searchShown = ref(SEARCH_OPEN.includes(props.entity))
const searchbar = ref<{ $el: HTMLIonSearchbarElement } | null>(null)
async function toggleSearch() {
  if (searchShown.value && !query.value) searchShown.value = false
  else {
    searchShown.value = true
    await nextTick()
    setTimeout(() => searchbar.value?.$el?.setFocus(), 50)
  }
}
const PLACEHOLDERS: Partial<Record<EntityKey, string>> = {
  depenses: 'Rechercher une dépense…',
  depenses_personnelles: 'Rechercher une dépense…',
  fournisseurs: 'Rechercher un magasin…',
  categories: 'Rechercher une catégorie…',
  marques: 'Rechercher une marque…',
  articles: 'Rechercher un article…',
  revenus: 'Rechercher un revenu…',
  charges: 'Rechercher une charge…',
  emprunts: 'Rechercher un emprunt ou une personne…',
}
const searchPlaceholder = computed(() => PLACEHOLDERS[props.entity] ?? 'Rechercher')
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const searchText = (row: Row) => [def.value.label(row, lookup), subtitle(row), row.description, row.date].filter(Boolean).join(' ')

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
const monthTotal = computed(() => {
  // Revenus : total du mois en cours (la liste, elle, montre tous les mois).
  const list = props.entity === 'revenus' && !query.value.trim()
    ? rows.value.filter((r) => String(r.date ?? '').slice(0, 7) === currentMonth)
    : rows.value
  return list.reduce((sum, r) => sum + (def.value.amount ? def.value.amount(r) : 0), 0)
})

/** « Revenus de janvier » : le total ne porte que sur le mois en cours, alors que la liste montre tous les mois. */
const incomeLabel = computed(() => {
  if (query.value.trim()) return 'Total trouvé'
  const [y, m] = currentMonth.split('-').map(Number)
  const mois = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long' })
  return `Revenus ${/^[aeiou]/.test(mois) ? "d'" : 'de '}${mois}`
})

/** Revenus des 6 derniers mois (mois en cours compris), pour la courbe. */
const incomeTrend = computed(() => {
  const totals = new Map<string, number>()
  for (const r of visible('revenus')) {
    const k = String(r.date ?? '').slice(0, 7)
    totals.set(k, (totals.get(k) ?? 0) + (Number(r.montant) || 0))
  }
  return Array.from({ length: 6 }, (_, i) => {
    const k = shiftPeriod(currentMonth, 'month', i - 5)
    const [y, m] = k.split('-').map(Number)
    const label = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' }).replace(/^./, (c) => c.toUpperCase())
    return { label, value: totals.get(k) ?? 0 }
  })
})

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

// --- Charges mensuelles du mois affiché
const monthCharges = computed(() =>
  props.entity === 'charges' ? chargesOf(depensesMonth.value) : { items: [], paye: 0, reste: 0, total: 0 },
)
const chargesPct = computed(() => (monthCharges.value.total ? Math.round((monthCharges.value.paye / monthCharges.value.total) * 100) : 0))
const chargeStates = computed(() => new Map(monthCharges.value.items.map((i) => [i.charge.uuid, i])))
/** État de la charge dans le mois affiché ; absent pendant une recherche, qui porte sur toutes les charges. */
const chargeState = (row: Row) => (query.value.trim() ? undefined : chargeStates.value.get(row.uuid))

const rows = computed(() => {
  if (props.entity === 'charges' && !query.value.trim()) return monthCharges.value.items.map((i) => i.charge)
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

// --- Regroupement : les dépenses par jour (repliables), le reste en une seule carte
const collapsed = reactive(new Set<string>())
const toggleGroup = (key: string) => (collapsed.has(key) ? collapsed.delete(key) : collapsed.add(key))
const shortDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return y && m && day ? new Date(y, m - 1, day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : d
}
const dayLabel = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return y && m && day ? new Date(y, m - 1, day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Sans date'
}
const groups = computed(() => {
  if (!isDepense.value) return [{ key: 'all', title: '', rows: shownRows.value }]
  const out: Array<{ key: string; title: string; rows: Row[] }> = []
  for (const r of shownRows.value) {
    const key = String(r.date ?? '').slice(0, 10) || 'sans-date'
    const last = out[out.length - 1]
    if (last?.key === key) last.rows.push(r)
    else out.push({ key, title: dayLabel(key), rows: [r] })
  }
  return out
})
/** Revenus, emprunts et personnes : une carte par ligne, avec un cercle à initiales. */
const CARD_ROWS: EntityKey[] = ['revenus', 'emprunts']
const listStyle = computed(() => (CARD_ROWS.includes(props.entity) ? 'cards' : isDepense.value ? 'grouped' : ''))
const initialsStyle = computed(() => ['revenus', 'emprunts', 'personnes'].includes(props.entity))
function initials(row: Row) {
  const words = rowTitle(row).split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[words.length - 1][0] : words[0]?.[1] ?? '')).toUpperCase()
}

/** Emprunt : les personnes concernées en titre, le sens en sous-titre. */
function loanPeople(row: Row) {
  return loanStatus(row).parts.map((p) => (p.personne_uuid ? personName(p.personne_uuid) : '')).filter(Boolean)
}
const rowTitle = (row: Row) => {
  if (props.entity === 'emprunts') return loanPeople(row).join(', ') || def.value.label(row, lookup)
  return def.value.label(row, lookup)
}
function rowSubtitle(row: Row) {
  if (props.entity === 'emprunts') {
    const sens = sensOf(row) === 'pret' ? 'On me doit' : 'Je dois'
    const st = loanStatus(row)
    return [sens, st.settled && 'Soldé'].filter(Boolean).join(' · ')
  }
  if (CATALOG_PARENTS[props.entity]) {
    const n = childCount(row)
    return [row.description, `${n} article${n > 1 ? 's' : ''}`].filter(Boolean).join(' · ')
  }
  // Dépenses (regroupées par jour) : quantité et mode de paiement seulement ; revenus : date courte.
  if (isDepense.value) {
    const mode = MODES_PAIEMENT.find((m) => m.value === row.mode_paiement)?.label
    const by = def.value.shared && !isMine(row) && row.auteur?.name ? `par ${row.auteur.name}` : ''
    const cat = props.entity === 'depenses_personnelles' ? lookup('categories', row.categorie_uuid)?.nom : ''
    return [Number(row.quantite) > 1 && `x${row.quantite}`, cat, mode, by]
      .filter(Boolean)
      .join(' · ')
  }
  if (props.entity === 'charges') return chargeSubtitle(row)
  if (props.entity === 'revenus') return String(row.date ?? '').startsWith(currentMonth.slice(0, 4)) ? shortDate(String(row.date)) : periodeLabel(row.date)
  return subtitle(row)
}
/** Pastille du mode de paiement (Wave, Orange Money…) devant le sous-titre d'une dépense. */
const MODE_BADGES: Record<string, string> = { wave: 'W', orange_money: 'OM', espece: '₣', virement: '⇄', cheque: '✓' }
const modeBadge = (row: Row) => (isDepense.value ? MODE_BADGES[String(row.mode_paiement)] ?? null : null)

const loanPct = (row: Row) => {
  const st = loanStatus(row)
  return st.total > 0 ? Math.round((st.rembourse / st.total) * 100) : 0
}
const amountTone = (row: Row) => (props.entity === 'emprunts' ? (sensOf(row) === 'pret' ? 'success' : 'danger') : def.value.tone)

/** Catégories, marques, fournisseurs : nombre d'articles, et « + » pour en ajouter un tout de suite. */
const CATALOG_PARENTS: Partial<Record<EntityKey, string>> = {
  categories: 'categorie_uuid',
  marques: 'marque_uuid',
  fournisseurs: 'fournisseur_uuid',
}
const childCounts = computed(() => {
  const field = CATALOG_PARENTS[props.entity]
  const map = new Map<string, number>()
  if (field) for (const a of visible('articles')) if (a[field]) map.set(a[field], (map.get(a[field]) ?? 0) + 1)
  return map
})
const childCount = (row: Row) => childCounts.value.get(row.uuid) ?? 0
const childEntity = computed(() => !!CATALOG_PARENTS[props.entity] && canCreate('articles'))
const quickChild = (_row: Row) => childEntity.value
const childOpen = ref(false)
const childDefaults = ref<Record<string, any>>({})
function addChild(row: Row) {
  childDefaults.value = { [CATALOG_PARENTS[props.entity]!]: row.uuid }
  childOpen.value = true
}

/** Icône de catégorie devinée d'après son nom (à défaut d'image). */
const CATEGORY_ICONS: Array<[RegExp, string]> = [
  [/alim|nourr|course|march/i, basketOutline],
  [/maison|logement|loyer/i, homeOutline],
  [/transport|carbur|taxi|voiture/i, busOutline],
  [/sant|pharma|m[ée]dic/i, heartOutline],
  [/[ée]nergie|[ée]lectri|eau|gaz/i, flashOutline],
  [/loisir|jeu|sortie/i, gameControllerOutline],
  [/[ée]cole|scolar|[ée]tude/i, schoolOutline],
  [/v[êe]tement|habit/i, shirtOutline],
  [/hygi|soin/i, medkitOutline],
]
/** Teinte de la tuile d'icône, pour distinguer les catégories d'un coup d'œil. */
const TONES = ['t-indigo', 't-blue', 't-green', 't-pink', 't-amber', 't-violet']
function tileTone(row: Row) {
  if (thumb(row)) return ''
  if (props.entity === 'categories' || props.entity === 'fournisseurs') {
    const i = [...String(row.nom ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
    return TONES[i % TONES.length]
  }
  return ''
}
function tileIcon(row: Row) {
  if (props.entity === 'categories') return CATEGORY_ICONS.find(([re]) => re.test(String(row.nom ?? '')))?.[1] ?? layersOutline
  if (props.entity === 'fournisseurs') return storefrontOutline
  return null
}

// --- Affichage d'une ligne
/** Photo de la ligne ; une dépense générale reprend celle de son article. */
const thumb = (row: Row) =>
  def.value.image?.(row) ?? (props.entity === 'depenses' ? lookup('articles', row.article_uuid)?.images?.[0] ?? null : null)
/** Type de dépense, détail, et auteur quand la ligne commune vient de quelqu'un d'autre. */
/** Emprunt : sens, personnes et reste dû. */
function loanSubtitle(row: Row) {
  const st = loanStatus(row)
  const names = st.parts.map((p) => (p.personne_uuid ? personName(p.personne_uuid) : '')).filter(Boolean)
  const sens = sensOf(row) === 'pret' ? 'Prêté' : 'Emprunté'
  const who = names.length ? `${sens} à ${names.join(', ')}` : sens
  const etat = st.settled ? 'Soldé' : st.rembourse > 0 ? `Reste ${fmt(st.reste)}` : 'À rembourser'
  return [who, periodeLabel(row.date), etat].filter(Boolean).join(' · ')
}

/** Charge : échéance du mois (ou jour habituel pendant une recherche), catégorie et note. */
function chargeSubtitle(row: Row) {
  const st = chargeState(row)
  const jour = Number(String(row.date_debut ?? '').slice(8, 10))
  const quand = !st
    ? `Le ${jour} du mois`
    : st.payee
      ? `Payée le ${shortDate(String(st.paiements[0].row.date))}`
      : `${st.enRetard ? 'En retard, prévue' : 'Pour'} le ${shortDate(st.due)}`
  return [quand, def.value.subtitle?.(row, lookup)].filter(Boolean).join(' · ')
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
  return [shareLabel(row), def.value.subtitle?.(row, lookup), etat, dons > 0 && `${fmt(dons)} de participations`].filter(Boolean).join(' · ')
}

const subtitle = (row: Row) => {
  if (props.entity === 'emprunts') return loanSubtitle(row)
  if (props.entity === 'evenements') return eventSubtitle(row)
  const parts = [def.value.kind?.label, def.value.subtitle?.(row, lookup) ?? '']
  if (def.value.shared && !isMine(row) && row.auteur?.name) parts.push(`par ${row.auteur.name}`)
  return parts.filter(Boolean).join(' · ')
}
const amount = (row: Row) =>
  chargeState(row)?.payee
    ? chargeState(row)!.paye // montant réellement payé ce mois-ci
    :   props.entity === 'evenements'
    ? eventStatus(row).paye
    : props.entity === 'emprunts'
      ? loanStatus(row).reste // ce qui reste à rembourser (ou à recevoir)
      : def.value.amount
        ? def.value.amount(row)
        : null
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

/** Quitter un événement partagé avec moi : il reste intact chez son propriétaire, mais lui seul peut me redonner l'accès. */
async function onLeave(row: Row, ev: Event) {
  closeSliding(ev)
  const alert = await alertController.create({
    header: `Quitter « ${row.nom} » ?`,
    message: `L'événement disparaîtra de votre liste. ${row.proprietaire?.name ?? 'Son propriétaire'} le garde et pourra vous le partager à nouveau.`,
    buttons: [{ text: 'Annuler', role: 'cancel' }, { text: 'Quitter', role: 'destructive' }],
  })
  await alert.present()
  if ((await alert.onDidDismiss()).role !== 'destructive') return
  let message = `Vous avez quitté « ${row.nom} »`
  try {
    await leaveEvent(row.uuid)
  } catch (e) {
    message = shareError(e)
  }
  const toast = await toastController.create({ message, duration: 3500, position: 'bottom' })
  await toast.present()
}

/** « Payer » : montant et date proposés, modifiables (une facture varie d'un mois à l'autre). Crée la dépense, annulable. */
async function onPay(row: Row) {
  const month = depensesMonth.value
  const alert = await alertController.create({
    header: `Payer « ${row.designation} »`,
    message: `Enregistré dans vos dépenses ${row.destination === 'generale' && canCreate('depenses') ? 'générales' : 'personnelles'}.`,
    inputs: [
      { name: 'montant', type: 'number', min: 0, value: row.montant, attributes: { inputmode: 'decimal', 'aria-label': 'Montant' } },
      { name: 'date', type: 'date', value: paymentDate(row, month), attributes: { 'aria-label': 'Date du paiement' } },
    ],
    buttons: [{ text: 'Annuler', role: 'cancel' }, { text: 'Payer', role: 'confirm' }],
  })
  await alert.present()
  const { role, data } = await alert.onDidDismiss()
  if (role !== 'confirm') return
  const montant = Number(data?.values?.montant)
  const date = String(data?.values?.date ?? '')
  if (!(montant > 0) || !date.startsWith(month)) {
    await notify(montant > 0 ? `Choisissez une date en ${monthLabel.value}.` : 'Indiquez un montant.')
    return
  }
  try {
    const undo = await payCharge(row, montant, date)
    await notify(`« ${row.designation} » payée (${fmt(montant)})`, undo)
  } catch (e: any) {
    await notify(e?.message ?? 'Paiement impossible.')
  }
}

async function onUnpay(row: Row, ev: Event) {
  closeSliding(ev)
  const undo = await unpayCharge(row, depensesMonth.value)
  await notify(`« ${row.designation} » à payer, dépense supprimée`, undo)
}

async function notify(message: string, undo?: () => Promise<void>) {
  const toast = await toastController.create({
    message,
    duration: 4000,
    position: 'bottom',
    buttons: undo ? [{ text: 'Annuler', role: 'cancel', handler: () => void undo() }] : [],
  })
  await toast.present()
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
.month-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 8px 4px;
}
.month-nav strong { text-transform: capitalize; font-size: 16px; }
.charges-card { display: grid; gap: 10px; }
.charges-line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; font-size: 16px; }
.charges-line strong { font-size: 19px; white-space: nowrap; }
.charges-card small { color: var(--ion-color-medium); font-size: 14px; }
.pay { margin-inline-start: 10px; }
.paid-check { margin-inline-start: 10px; font-size: 28px; color: var(--ion-color-success); }
.total-row .label { font-size: 19px; }
.card-title { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 700; }
.card-title ion-icon { font-size: 24px; }
.section-title { margin-top: 8px; }

/* En-tête de jour (dépenses) : calendrier, date, repli. */
.group-head { --min-height: 50px; font-size: 18px; font-weight: 700; }
.group-head ion-icon { font-size: 22px; color: var(--ion-text-color); }
.group-head ion-icon[slot='start'] { margin-inline-end: 12px; }

/* Revenus et emprunts : une carte par ligne. */
ion-list.cards { background: transparent; border: 0; box-shadow: none; overflow: visible; }
ion-list.cards ion-item-sliding {
  display: block;
  margin-bottom: 12px;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid var(--ion-border-color);
  box-shadow: var(--bubo-card-shadow);
}
ion-list.cards ion-item { --border-width: 0; --inner-border-width: 0; --min-height: 72px; }

.rows ion-item { --min-height: 68px; }
.rows ion-item h2 { font-size: 18px; }
.sub { display: flex; align-items: center; gap: 6px; }
.mode-badge {
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 4px;
  border-radius: 11px;
  font-size: 10px;
  font-weight: 800;
  color: #fff;
  background: var(--ion-color-medium);
}
.mode-badge.m-wave { background: #1dc3f2; }
.mode-badge.m-orange_money { background: #111; color: #ff7900; }
.mode-badge.m-espece { background: var(--ion-color-success); }
.mode-badge.m-virement { background: var(--ion-color-primary); color: var(--ion-color-primary-contrast); }
.avatar-initials { margin-inline-end: 14px; }
.loan-progress { margin-top: 8px; max-width: 220px; }
.loan-progress .amber-bar { height: 8px; }

.balances .owed { color: var(--ion-color-success); }
.balances .due { color: var(--ion-color-danger); }
.balances strong { font-variant-numeric: tabular-nums; }

.avatar {
  width: 56px;
  height: 56px;
  margin: 6px 14px 6px 0;
  border-radius: 14px;
  overflow: hidden;
  display: grid;
  place-items: center;
  font-size: 22px;
  font-weight: 700;
  color: var(--ion-color-primary);
  background: var(--bubo-lavender);
}
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar.t-blue { color: #2f6fd6; background: rgba(47, 111, 214, 0.14); }
.avatar.t-green { color: #1e8a3c; background: rgba(30, 138, 60, 0.14); }
.avatar.t-pink { color: #d6336c; background: rgba(214, 51, 108, 0.13); }
.avatar.t-amber { color: #d89120; background: rgba(245, 165, 36, 0.18); }
.avatar.t-violet { color: #7c4dcc; background: rgba(124, 77, 204, 0.14); }
.avatar ion-icon { font-size: 28px; }
.avatar.kind { width: 48px; height: 48px; font-size: 22px; }
.avatar.kind.secondary { color: var(--ion-color-secondary-shade); background: rgba(var(--ion-color-secondary-rgb), 0.2); }
.end { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.amount { font-size: 20px; font-weight: 800; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.amount.success { color: var(--ion-color-success); }
.amount.danger { color: var(--ion-color-danger); }
.amount.secondary { color: var(--ion-color-secondary-shade); }
.amount.medium { color: var(--ion-color-medium); }
.amount.done { text-decoration: line-through; opacity: 0.55; }
.pct { font-size: 14px; color: var(--ion-color-medium); }
.sync { font-size: 14px; color: var(--ion-color-medium); opacity: 0.7; }

/* « + » ambre en bout de ligne (catégories, marques, fournisseurs) : ajoute un article rattaché. */
.plus {
  --background: var(--ion-color-secondary);
  --background-activated: var(--ion-color-secondary-shade);
  --color: #fff;
  --border-radius: 12px;
  --padding-start: 0;
  --padding-end: 0;
  width: 40px;
  height: 40px;
  margin-inline-start: 10px;
}
.plus ion-icon { font-size: 24px; }

/* Bouton « Actions » et option « Remboursé » en bout de ligne : seulement avec une souris. */
.more,
.pointer-only { display: none; }
@media (hover: hover) and (pointer: fine) {
  .more { display: inline-flex; margin-inline-start: 4px; opacity: 0; transition: opacity 0.15s ease; }
  ion-item:hover .more, .more:focus-visible { opacity: 1; }
  .pointer-only { display: flex; }
}
</style>
