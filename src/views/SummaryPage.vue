<template>
  <ion-page>
    <app-header title="Résumé" search @search="router.push('/tabs/depenses')">
      <ion-toolbar>
        <div class="month-nav">
          <ion-button fill="clear" aria-label="Mois précédent" @click="shift(-1)">
            <ion-icon slot="icon-only" :icon="chevronBack" />
          </ion-button>
          <strong class="month-label">{{ monthLabel }}</strong>
          <ion-button fill="clear" aria-label="Mois suivant" :disabled="isCurrent" @click="shift(1)">
            <ion-icon slot="icon-only" :icon="chevronForward" />
          </ion-button>
        </div>
      </ion-toolbar>
    </app-header>

    <ion-content class="wide with-fab">
      <ion-refresher slot="fixed" @ion-refresh="onRefresh">
        <ion-refresher-content />
      </ion-refresher>

      <div class="dashboard">
        <div class="col col-main">
          <!-- Solde du mois : revenus − vos dépenses. -->
          <button class="hero" type="button" @click="router.push('/tabs/resume/stats')">
            <ion-icon class="hero-icon" :icon="walletOutline" />
            <span class="hero-text">
              <span class="hero-label">{{ solde < 0 ? 'Déficit' : 'Solde' }}</span>
              <span class="hero-value">{{ solde < 0 ? '−' : '' }}{{ fmtShort(Math.abs(solde)) }}</span>
            </span>
            <ion-icon class="chev" :icon="chevronForward" />
          </button>

          <div class="stat-grid">
            <button class="bubo-card stat" type="button" @click="router.push('/tabs/revenus')">
              <span class="stat-label"><ion-icon class="in" :icon="arrowUpRight" /> Revenus</span>
              <span class="stat-value in">{{ fmtShort(totals.revenus) }}</span>
            </button>
            <button class="bubo-card stat" type="button" @click="router.push('/tabs/depenses')">
              <span class="stat-label"><ion-icon class="out" :icon="arrowDownRight" /> Dépenses</span>
              <span class="stat-value out">{{ fmtShort(totals.mesDepenses) }}</span>
            </button>
          </div>

          <!-- Budget commun : dépenses générales du foyer sur le crédit du mois. -->
          <div class="bubo-card budget" role="button" tabindex="0" @click="openBudget" @keydown.enter="openBudget">
            <div class="budget-head">
              <ion-icon :icon="layersOutline" />
              <strong>Budget commun</strong>
              <ion-icon class="chev" :icon="chevronForward" />
            </div>
            <template v-if="budget.active">
              <div class="budget-figures">
                <span class="budget-amount">{{ fmtNum(budget.depenses) }} / {{ fmtShort(budget.disponible) }}</span>
                <span class="budget-pct" :class="{ out: enDeficit }">{{ budgetPct }} %</span>
              </div>
              <div class="amber-bar" :class="{ over: enDeficit }" role="img" :aria-label="`${budgetPct} % du budget dépensé`">
                <span :style="{ width: Math.min(100, budgetPct) + '%' }" />
              </div>
              <p class="hint">
                {{ enDeficit ? `Déficit de ${fmt(Math.abs(budget.reste))}, retiré du mois suivant.` : `Restant ${fmt(budget.reste)}, reporté sur le mois suivant.` }}
              </p>
            </template>
            <p v-else-if="budget.start" class="hint">Le budget commence en {{ startLabel }}.</p>
            <p v-else class="hint">Définissez le solde de départ : il servira de budget mensuel pour tous.</p>
            <ion-button v-if="canCreate('budgets')" size="small" fill="outline" class="credit" @click.stop="credit()">
              <ion-icon slot="start" :icon="addOutline" />
              {{ budget.start ? 'Créditer' : 'Définir le solde de départ' }}
            </ion-button>
          </div>

          <div class="stat-grid">
            <button class="bubo-card stat" type="button" @click="router.push('/tabs/emprunts')">
              <span class="stat-label"><ion-icon class="out" :icon="arrowUpRight" /> À rembourser</span>
              <span class="stat-value out">{{ fmtShort(aRembourser.emprunt.reste) }}</span>
            </button>
            <button class="bubo-card stat" type="button" @click="router.push('/tabs/emprunts')">
              <span class="stat-label"><ion-icon class="in" :icon="arrowDownRight" /> À recevoir</span>
              <span class="stat-value in">{{ fmtShort(aRembourser.pret.reste) }}</span>
            </button>
          </div>

          <button class="bubo-card row-card" type="button" @click="router.push('/tabs/catalogue')">
            <ion-icon class="row-icon" :icon="cartOutline" />
            <strong>Achats à faire</strong>
            <span v-if="achatsUrgents" class="urgent-dot" :aria-label="`${achatsUrgents} urgent(s)`" />
            <span class="row-note">
              {{ achatsRestants.length }} article{{ achatsRestants.length > 1 ? 's' : '' }}
            </span>
            <ion-icon class="chev" :icon="chevronForward" />
          </button>

          <div class="shortcut-grid">
            <router-link class="shortcut" to="/tabs/resume/stats">
              <ion-icon :icon="barChartOutline" />
              <span class="row">Statistiques <ion-icon class="chev" :icon="chevronForward" /></span>
            </router-link>
            <router-link class="shortcut" to="/settings">
              <ion-icon :icon="settingsOutline" />
              <span class="row">Réglages <ion-icon class="chev" :icon="chevronForward" /></span>
            </router-link>
            <button class="shortcut" type="button" :disabled="state.syncing" @click="sync">
              <ion-icon :class="{ spin: state.syncing }" :icon="syncOutline" />
              <span class="row">Synchro <ion-icon class="chev" :icon="chevronForward" /></span>
            </button>
          </div>
        </div>

        <div class="col col-side">
          <h2 class="section-title">Détails du mois</h2>

          <ion-list inset>
            <ion-item>
              <div slot="start" class="icon-tile small"><ion-icon :icon="peopleOutline" /></div>
              <ion-label>
                <h3>Générales saisies par vous</h3>
                <p>Comptées dans votre solde</p>
              </ion-label>
              <ion-note slot="end" class="total">{{ fmt(totals.generalesSaisies) }}</ion-note>
            </ion-item>
            <ion-item>
              <div slot="start" class="icon-tile small amber"><ion-icon :icon="personOutline" /></div>
              <ion-label>
                <h3>Personnelles</h3>
                <p>Visibles par vous seul</p>
              </ion-label>
              <ion-note slot="end" class="total">{{ fmt(totals.perso) }}</ion-note>
            </ion-item>
          </ion-list>

          <ion-list inset>
            <ion-list-header>
              <ion-label>Dépenses générales du foyer</ion-label>
            </ion-list-header>
            <ion-item>
              <ion-label>
                <h3>Total du mois</h3>
                <p>{{ generales.length }} dépense(s)</p>
              </ion-label>
              <ion-note slot="end" class="total">{{ fmt(totals.generalesTous) }}</ion-note>
            </ion-item>
            <ion-item v-for="p in parPersonne" :key="p.key">
              <ion-label>
                <h3>{{ p.name }}</h3>
                <div class="amber-bar thin"><span :style="{ width: (p.total / parPersonne[0].total) * 100 + '%' }" /></div>
              </ion-label>
              <ion-note slot="end" class="total">{{ fmt(p.total) }}</ion-note>
            </ion-item>
          </ion-list>

          <ion-list v-if="byPoste.length" inset>
            <ion-list-header>
              <ion-label>Vos dépenses par poste</ion-label>
            </ion-list-header>
            <ion-item v-for="a in byPoste" :key="a.key">
              <ion-label>
                <h3>{{ a.name }}</h3>
                <div class="amber-bar thin"><span :style="{ width: (a.total / byPoste[0].total) * 100 + '%' }" /></div>
              </ion-label>
              <ion-note slot="end" class="total">{{ fmt(a.total) }}</ion-note>
            </ion-item>
          </ion-list>
          <div v-else class="empty">
            <ion-icon :icon="moonOutline" />
            <p>Aucune dépense de votre part ce mois-ci.</p>
          </div>
        </div>
      </div>

      <ion-fab v-if="canCreate('depenses')" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button aria-label="Nouvelle dépense" @click="expenseOpen = true">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>

      <entity-form entity="depenses" :is-open="expenseOpen" @close="expenseOpen = false" />
      <entity-form
        entity="budgets"
        :is-open="creditOpen"
        :defaults="creditDefaults"
        @close="creditOpen = false"
      />
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  IonPage, IonToolbar, IonButton, IonContent, IonIcon, IonList, IonListHeader, IonItem, IonLabel, IonNote,
  IonFab, IonFabButton, IonRefresher, IonRefresherContent,
} from '@ionic/vue'
import {
  addOutline, barChartOutline, cartOutline, chevronBack, chevronForward, layersOutline, moonOutline, peopleOutline,
  personOutline, settingsOutline, syncOutline, walletOutline,
} from 'ionicons/icons'
import { fmt, fmtShort, type EntityKey, type Row } from '../services/entities'
import EntityForm from '../components/EntityForm.vue'
import AppHeader from '../components/AppHeader.vue'
import { arrowDownRight, arrowUpRight } from '../services/icons'
import { budgetFor } from '../services/budget'
import { canCreate, isMine } from '../services/permissions'
import { session } from '../services/session'
import { lookup, state, sync, visible } from '../services/store'
import { sensOf, totalsBySens } from '../services/loans'
import { pending } from '../services/shopping'

const router = useRouter()
const fmtNum = (n: unknown) => new Intl.NumberFormat('fr-FR').format(Number(n) || 0)
const expenseOpen = ref(false)

function openBudget() {
  if (budget.value.start) router.push('/tabs/resume/budget')
  else if (canCreate('budgets')) credit()
}

async function onRefresh(ev: CustomEvent) {
  await sync()
  ;(ev.target as unknown as { complete: () => void }).complete()
}

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const currentKey = keyOf(new Date())

const month = ref(currentKey) // "AAAA-MM"
const isCurrent = computed(() => month.value === currentKey)

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
})

function shift(delta: number) {
  const [y, m] = month.value.split('-').map(Number)
  month.value = keyOf(new Date(y, m - 1 + delta, 1))
}

const inMonth = (key: EntityKey) => visible(key).filter((r) => String(r.date ?? '').startsWith(month.value))
const sum = (rows: Row[]) => rows.reduce((s, r) => s + (Number(r.montant) || 0), 0)

/** Dépenses générales : celles de tous les utilisateurs (données communes). */
const generales = computed(() => inMonth('depenses'))
const generalesSaisies = computed(() => generales.value.filter(isMine))
const personnelles = computed(() => inMonth('depenses_personnelles'))

const totals = computed(() => {
  const perso = sum(personnelles.value)
  const saisies = sum(generalesSaisies.value)
  return {
    revenus: sum(inMonth('revenus')),
    // Argent emprunté ce mois-ci (les prêts que je fais ne sont pas des entrées d'argent).
    emprunts: sum(inMonth('emprunts').filter((r) => sensOf(r) === 'emprunt')),
    perso,
    generalesSaisies: saisies,
    generalesTous: sum(generales.value),
    // Votre solde ne compte que ce que vous avez dépensé : vos dépenses personnelles et les générales que vous avez saisies.
    mesDepenses: perso + saisies,
  }
})

const usedPct = computed(() =>
  totals.value.revenus > 0 ? Math.round((totals.value.mesDepenses / totals.value.revenus) * 100) : 0,
)
const solde = computed(() => totals.value.revenus - totals.value.mesDepenses)

/** Restes dus des emprunts et des prêts, tous mois confondus. */
const aRembourser = computed(() => totalsBySens(visible('emprunts')))

/** Liste d'achats du foyer : ce qui reste à acheter (tous mois confondus). */
const achatsRestants = computed(() => pending())
const achatsUrgents = computed(() => achatsRestants.value.filter((a) => a.urgent).length)
const achatsTotal = computed(() => achatsRestants.value.reduce((s, a) => s + (Number(a.montant_estime) || 0), 0))

/** Budget commun du mois affiché (report des mois précédents + crédits − dépenses générales). */
const budget = computed(() => budgetFor(month.value))
const enDeficit = computed(() => budget.value.reste < 0)
const budgetPct = computed(() =>
  budget.value.disponible > 0 ? Math.round((budget.value.depenses / budget.value.disponible) * 100) : 0,
)

const startLabel = computed(() => {
  if (!budget.value.start) return ''
  const [y, m] = budget.value.start.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
})

const creditOpen = ref(false)
const creditDefaults = ref<Record<string, any>>({})

function credit() {
  creditDefaults.value = budget.value.start ? {} : { description: 'Solde de départ' }
  creditOpen.value = true
}

/** Dépenses générales regroupées par personne qui les a saisies. */
const parPersonne = computed(() => {
  const groups = new Map<string, { key: string; name: string; total: number }>()
  for (const d of generales.value) {
    const mine = isMine(d)
    const key = mine ? 'moi' : String(d.user_id ?? d.auteur?.name ?? '?')
    const name = mine ? `${session.user?.name ?? 'Vous'} (vous)` : (d.auteur?.name ?? 'Inconnu')
    const g = groups.get(key) ?? { key, name, total: 0 }
    g.total += Number(d.montant) || 0
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total)
})

/** Vos dépenses (générales saisies par vous + personnelles), regroupées par article ou désignation. */
const byPoste = computed(() => {
  const groups = new Map<string, { key: string; name: string; total: number }>()
  const add = (key: string, name: string, amount: unknown) => {
    const g = groups.get(key) ?? { key, name, total: 0 }
    g.total += Number(amount) || 0
    groups.set(key, g)
  }

  for (const d of generalesSaisies.value) {
    add(`a:${d.article_uuid}`, lookup('articles', d.article_uuid)?.nom ?? 'Article supprimé', d.montant)
  }
  // Les dépenses personnelles sont regroupées par désignation (sans tenir compte de la casse).
  for (const p of personnelles.value) {
    const name = String(p.designation ?? '').trim() || 'Sans désignation'
    add(`p:${name.toLowerCase()}`, name, p.montant)
  }

  return [...groups.values()].sort((a, b) => b.total - a.total).slice(0, 8)
})
</script>

<style scoped>
.month-nav { display: flex; align-items: center; justify-content: space-between; }
.month-label { text-transform: capitalize; font-size: 16px; }

/* Carte « Solde » : indigo plein, texte blanc, en clair comme en sombre. */
.hero {
  display: flex;
  align-items: center;
  gap: 18px;
  width: calc(100% - 32px);
  margin: 4px 16px 12px;
  padding: 20px 22px;
  border: 1px solid var(--bubo-hero-border);
  border-radius: 18px;
  color: #fff;
  background: var(--bubo-hero);
  font: inherit;
  text-align: start;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(67, 64, 166, 0.22);
}
.hero-icon { font-size: 52px; flex: none; }
.hero-text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.hero-label { font-size: 19px; font-weight: 600; }
.hero-value { font-size: clamp(30px, 10vw, 42px); font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; white-space: nowrap; }
.hero .chev { color: #fff; font-size: 26px; }

.stat { display: flex; flex-direction: column; text-align: start; font: inherit; cursor: pointer; }
.stat .stat-value { font-size: clamp(22px, 7.4vw, 32px); }

.budget { cursor: pointer; }
.budget-head { display: flex; align-items: center; gap: 12px; font-size: 18px; }
.budget-head ion-icon:first-child { font-size: 26px; }
.budget-head strong { flex: 1; font-weight: 700; }
.budget-figures { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 10px 0 8px; }
.budget-amount { font-size: clamp(19px, 6vw, 26px); font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
.budget-pct { font-size: 18px; font-weight: 600; }
.hint { margin: 10px 0 0; font-size: 13px; color: var(--ion-color-medium); }
.credit { margin: 10px 0 0; }

.row-card { display: flex; align-items: center; gap: 14px; font: inherit; cursor: pointer; }
.row-card .row-icon { font-size: 30px; flex: none; }
.row-card strong { flex: 1; font-size: 18px; font-weight: 700; }
.row-card .row-note { display: inline-flex; align-items: center; gap: 8px; font-size: 16px; color: var(--ion-color-medium); white-space: nowrap; }
.row-card strong { white-space: nowrap; }
.urgent-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ion-color-danger); flex: none; margin-inline-start: -6px; }
.shortcut:disabled { opacity: 0.6; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.icon-tile.small { width: 38px; height: 38px; font-size: 20px; border-radius: 11px; margin-inline-end: 12px; }
.icon-tile.amber { color: var(--ion-color-secondary-shade); background: rgba(var(--ion-color-secondary-rgb), 0.18); }
.amber-bar.thin { height: 8px; margin-top: 8px; }
.total { font-weight: 700; color: var(--ion-text-color); font-variant-numeric: tabular-nums; }

/* Ordinateur : cartes à gauche, détails à droite. */
@media (min-width: 992px) {
  .dashboard {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
    padding-top: 8px;
  }
  .col-side .section-title { margin-top: 4px; }
}
</style>
