<template>
  <ion-page>
    <app-header class="mobile-only" title="Résumé" search @search="router.push('/tabs/depenses')">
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

    <ion-content class="wide with-fab dash">
      <ion-refresher slot="fixed" @ion-refresh="onRefresh">
        <ion-refresher-content />
      </ion-refresher>

      <!-- Ordinateur et web (≥ 992 px) : tableau de bord de la maquette « Tableau de bord financier ». -->
      <div class="desk desk-only">
        <header class="desk-head">
          <h1>Résumé</h1>
          <div class="month-box">
            <button type="button" aria-label="Mois précédent" @click="shift(-1)"><ion-icon :icon="chevronBack" /></button>
            <strong>{{ monthLabel }}</strong>
            <button type="button" aria-label="Mois suivant" :disabled="isCurrent" @click="shift(1)"><ion-icon :icon="chevronForward" /></button>
          </div>
          <span class="spacer" />
          <button type="button" class="square" aria-label="Synchroniser" title="Synchroniser" :disabled="state.syncing" @click="sync">
            <ion-icon :class="{ spin: state.syncing }" :icon="syncOutline" />
          </button>
          <button type="button" class="square" aria-label="Réglages" title="Réglages" @click="router.push('/settings')">
            <ion-icon :icon="settingsOutline" />
          </button>
          <button v-if="canCreate('depenses')" type="button" class="cta" @click="expenseOpen = true">
            <ion-icon :icon="addOutline" /> Nouvelle dépense
          </button>
        </header>

        <div class="kpis">
          <button type="button" class="kpi hero-kpi" @click="router.push('/tabs/resume/stats')">
            <ion-icon class="kpi-icon" :icon="walletOutline" />
            <span class="kpi-text">
              <span class="kpi-label">{{ solde < 0 ? 'Déficit' : 'Solde' }}</span>
              <span class="kpi-value">{{ solde < 0 ? '−' : '' }}{{ fmtShort(Math.abs(solde)) }}</span>
            </span>
          </button>
          <button type="button" class="kpi" @click="router.push('/tabs/revenus')">
            <ion-icon class="kpi-icon in" :icon="downloadOutline" />
            <span class="kpi-text">
              <span class="kpi-label">Revenus</span>
              <span class="kpi-value in">{{ fmtShort(totals.revenus) }}</span>
            </span>
          </button>
          <button type="button" class="kpi" @click="router.push('/tabs/depenses')">
            <ion-icon class="kpi-icon out" :icon="arrowUpOutline" />
            <span class="kpi-text">
              <span class="kpi-label">Dépenses</span>
              <span class="kpi-value out">{{ fmtShort(totals.mesDepenses) }}</span>
            </span>
          </button>
          <div class="kpi kpi-budget" role="button" tabindex="0" @click="openBudget" @keydown.enter.self="openBudget">
            <span class="kb-top">
              <ion-icon class="kpi-icon" :icon="peopleOutline" />
              <span class="kpi-text">
                <span class="kpi-label">Budget commun</span>
                <span v-if="budget.active" class="kb-amount">{{ fmtNum(budget.depenses) }} / {{ fmtShort(budget.disponible) }}</span>
                <span v-else class="kb-hint">{{ budget.start ? `Commence en ${startLabel}` : 'Solde de départ à définir' }}</span>
              </span>
              <span v-if="budget.active && budget.disponible > 0" class="pill" :class="{ over: enDeficit }">{{ budgetPct }} %</span>
            </span>
            <span v-if="budget.active" class="amber-bar" :class="{ over: enDeficit }">
              <span :style="{ width: Math.min(100, Math.max(0, budgetPct)) + '%' }" />
            </span>
            <button v-if="canCreate('budgets')" type="button" class="kb-credit" @click.stop="credit()">
              <ion-icon :icon="addOutline" /> {{ budget.start ? 'Créditer' : 'Définir le solde de départ' }}
            </button>
          </div>
        </div>

        <div v-if="soldeAnnuel" class="panel year-note">
          <p>
            <strong>{{ soldeAnnuel.montant > 0 ? 'Reste' : 'Déficit' }} de {{ soldeAnnuel.annee }} : {{ fmt(Math.abs(soldeAnnuel.montant)) }}</strong>
            {{ soldeAnnuel.ajoute ? 'Ajouté à vos emprunts.' : 'Non reporté : le budget repart à 0 chaque année.' }}
          </p>
          <ion-button v-if="!soldeAnnuel.ajoute" size="small" fill="outline" @click="loanOpen = true">
            <ion-icon slot="start" :icon="addOutline" />
            Ajouter à un emprunt
          </ion-button>
        </div>

        <div class="desk-grid">
          <operations-table :operations="operations" :limit="6" @open="openOperation" />

          <div class="desk-side">
            <charges-card class="panel" :month="month" :solde="solde" />
            <section class="panel">
              <h2>Répartition des dépenses</h2>
              <expense-donut v-if="repartition.length" :items="repartition" />
              <p v-else class="panel-empty">Aucune dépense de votre part ce mois-ci.</p>
            </section>

            <section class="panel">
              <h2 class="with-icon"><ion-icon :icon="swapHorizontalOutline" /> Emprunts</h2>
              <div class="loan-grid">
                <button type="button" class="loan in" @click="router.push('/tabs/emprunts')">
                  <span class="loan-label"><ion-icon :icon="downloadOutline" /> À recevoir</span>
                  <span class="loan-value">{{ fmtShort(aRembourser.pret.reste) }}</span>
                </button>
                <button type="button" class="loan out" @click="router.push('/tabs/emprunts')">
                  <span class="loan-label"><ion-icon :icon="arrowUpOutline" /> À rembourser</span>
                  <span class="loan-value">{{ fmtShort(aRembourser.emprunt.reste) }}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      <div class="dashboard mobile-only">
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
                {{ enDeficit ? `Déficit de ${fmt(Math.abs(budget.reste))}` : `Restant ${fmt(budget.reste)}` }}, {{ suiteBudget }}
              </p>
            </template>
            <p v-else-if="budget.start" class="hint">Le budget commence en {{ startLabel }}.</p>
            <p v-else class="hint">Définissez le solde de départ du budget du foyer, puis créditez-le quand vous l'alimentez.</p>
            <ion-button v-if="canCreate('budgets')" size="small" fill="outline" class="credit" @click.stop="credit()">
              <ion-icon slot="start" :icon="addOutline" />
              {{ budget.start ? 'Créditer' : 'Définir le solde de départ' }}
            </ion-button>
          </div>

          <div v-if="soldeAnnuel" class="bubo-card year-note">
            <p>
              <strong>{{ soldeAnnuel.montant > 0 ? 'Reste' : 'Déficit' }} de {{ soldeAnnuel.annee }} : {{ fmt(Math.abs(soldeAnnuel.montant)) }}</strong>
              {{ soldeAnnuel.ajoute ? 'Ajouté à vos emprunts.' : 'Non reporté : le budget repart à 0 chaque année.' }}
            </p>
            <ion-button v-if="!soldeAnnuel.ajoute" size="small" fill="outline" @click="loanOpen = true">
              <ion-icon slot="start" :icon="addOutline" />
              Ajouter à un emprunt
            </ion-button>
          </div>

          <charges-card class="bubo-card" :month="month" :solde="solde" />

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
            <span v-if="achatsUrgents" class="urgent-dot" :aria-label="nb(achatsUrgents, 'urgent')" />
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
                <p>{{ nb(generales.length, 'dépense') }}</p>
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

      <ion-fab v-if="canCreate('depenses')" class="mobile-only" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button aria-label="Nouvelle dépense" @click="expenseOpen = true">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>

      <entity-form entity="depenses" :is-open="expenseOpen" @close="expenseOpen = false" />
      <entity-form
        v-if="editEntity"
        :entity="editEntity"
        :is-open="!!editRow"
        :row="editRow"
        @close="editRow = null"
      />
      <entity-form
        entity="budgets"
        :is-open="creditOpen"
        :defaults="creditDefaults"
        @close="creditOpen = false"
      />
      <entity-form entity="emprunts" :is-open="loanOpen" :defaults="loanDefaults" @close="loanOpen = false" />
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
  personOutline, settingsOutline, syncOutline, walletOutline, downloadOutline, arrowUpOutline, cashOutline, swapHorizontalOutline,
  carOutline, waterOutline, flashOutline, restaurantOutline, briefcaseOutline, medkitOutline, wifiOutline, homeOutline,
} from 'ionicons/icons'
import { fmt, fmtShort, type EntityKey, type Row } from '../services/entities'
import ChargesCard from '../components/ChargesCard.vue'
import EntityForm from '../components/EntityForm.vue'
import ExpenseDonut, { type DonutPart } from '../components/ExpenseDonut.vue'
import OperationsTable, { type Operation } from '../components/OperationsTable.vue'
import AppHeader from '../components/AppHeader.vue'
import { arrowDownRight, arrowUpRight } from '../services/icons'
import { budgetFor, yearEndBalance, yearLoanLabel } from '../services/budget'
import { canCreate, canEdit, isMine } from '../services/permissions'
import { session } from '../services/session'
import { lookup, state, sync, visible } from '../services/store'
import { sensOf, totalsBySens } from '../services/loans'
import { pending } from '../services/shopping'
import { nb } from '../services/text'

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

/** Budget commun du mois affiché (report des mois précédents de l'année + crédits − dépenses générales). */
const budget = computed(() => budgetFor(month.value))
const enDeficit = computed(() => budget.value.reste < 0)
const budgetPct = computed(() =>
  budget.value.disponible > 0 ? Math.round((budget.value.depenses / budget.value.disponible) * 100) : 0,
)

/** Ce que devient le reste du mois : reporté, sauf en décembre (le budget est annuel). */
const suiteBudget = computed(() => {
  if (month.value.endsWith('-12')) return 'non reporté : le budget repart à 0 en janvier.'
  return enDeficit.value ? 'retiré du mois suivant.' : 'reporté sur le mois suivant.'
})

/** En janvier : solde de l'année passée, que chacun peut ajouter à la main à ses emprunts. */
const soldeAnnuel = computed(() => {
  const montant = month.value.endsWith('-01') ? yearEndBalance(month.value) : 0
  if (!montant) return null
  const annee = Number(month.value.slice(0, 4)) - 1
  return { montant, annee, ajoute: visible('emprunts').some((e) => String(e.description ?? '').trim() === yearLoanLabel(annee)) }
})
const loanOpen = ref(false)
const loanDefaults = computed(() =>
  soldeAnnuel.value
    ? { description: yearLoanLabel(soldeAnnuel.value.annee), montant: Math.abs(soldeAnnuel.value.montant) }
    : undefined,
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

// --- Tableau de bord ordinateur

const norm = (t: unknown) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/** Articles du catalogue par nom : une dépense perso créée depuis un article en reprend le nom, donc la photo. */
const articleByName = computed(() => {
  const map = new Map<string, Row>()
  for (const a of visible('articles')) if (a.images?.[0] && !map.has(norm(a.nom))) map.set(norm(a.nom), a)
  return map
})

/** Icône d'une opération sans photo, devinée du libellé ou de la catégorie (sinon l'icône du type d'opération). */
const ICONS: Array<[RegExp, string]> = [
  [/transport|taxi|bus|car rapide|essence|carburant|voiture|yango|uber/, carOutline],
  [/eau|sen.?eau|sde/, waterOutline],
  [/electri|woyofal|senelec|courant/, flashOutline],
  [/riz|aliment|nourriture|repas|cuisine|marche|legume|viande|poisson|huile|pain/, restaurantOutline],
  [/salaire|prestation|prime|travail|honoraire|facturation/, briefcaseOutline],
  [/sante|pharmacie|medic|hopital|clinique/, medkitOutline],
  [/internet|credit|telephone|forfait|wifi/, wifiOutline],
  [/loyer|maison|logement/, homeOutline],
]
function iconFor(label: unknown, category: unknown, fallback: string) {
  const text = `${norm(label)} ${norm(category)}`
  return ICONS.find(([re]) => re.test(text))?.[1] ?? fallback
}

/** Vos opérations du mois (celles qui font votre solde) : dépenses générales saisies par vous, personnelles, revenus. */
const operations = computed<Operation[]>(() => {
  const ops: Operation[] = []
  for (const r of generalesSaisies.value) {
    const article = lookup('articles', r.article_uuid)
    ops.push({
      key: `d:${r.uuid}`, entity: 'depenses', row: r, date: String(r.date ?? ''),
      label: article?.nom ?? 'Article supprimé', thumb: article?.images?.[0] ?? null,
      icon: iconFor(article?.nom, lookup('categories', r.categorie_uuid || article?.categorie_uuid)?.nom, cartOutline), tone: 'out',
      mode: String(r.mode_paiement ?? ''), amount: -(Number(r.montant) || 0),
    })
  }
  for (const r of personnelles.value) {
    const label = String(r.designation ?? '') || 'Sans désignation'
    ops.push({
      key: `p:${r.uuid}`, entity: 'depenses_personnelles', row: r, date: String(r.date ?? ''),
      label, thumb: articleByName.value.get(norm(label))?.images?.[0] ?? null,
      icon: iconFor(label, lookup('categories', r.categorie_uuid)?.nom, personOutline), tone: 'perso',
      mode: String(r.mode_paiement ?? ''), amount: -(Number(r.montant) || 0),
    })
  }
  for (const r of inMonth('revenus')) {
    ops.push({
      key: `r:${r.uuid}`, entity: 'revenus', row: r, date: String(r.date ?? ''),
      label: String(r.description ?? '') || 'Revenu', thumb: null, icon: iconFor(r.description, '', cashOutline), tone: 'in',
      mode: String(r.mode_paiement ?? ''), amount: Number(r.montant) || 0,
    })
  }
  return ops
})

/** Vos dépenses du mois par catégorie (celle de la dépense, sinon celle de l'article). */
const repartition = computed<DonutPart[]>(() => {
  const map = new Map<string, DonutPart>()
  const add = (catUuid: unknown, amount: unknown) => {
    const cat = catUuid ? lookup('categories', String(catUuid)) : undefined
    const key = cat ? String(cat.uuid) : 'none'
    const part = map.get(key) ?? { key, label: cat?.nom ?? 'Sans catégorie', value: 0 }
    part.value += Number(amount) || 0
    map.set(key, part)
  }
  for (const d of generalesSaisies.value) add(d.categorie_uuid || lookup('articles', d.article_uuid)?.categorie_uuid, d.montant)
  for (const p of personnelles.value) add(p.categorie_uuid, p.montant)
  return [...map.values()]
})

const editEntity = ref<EntityKey | null>(null)
const editRow = ref<Row | null>(null)
function openOperation(op: Operation) {
  if (!canEdit(op.entity, op.row)) {
    router.push(op.entity === 'revenus' ? '/tabs/revenus' : op.entity === 'depenses' ? '/tabs/depenses' : '/tabs/depenses/perso')
    return
  }
  editEntity.value = op.entity
  editRow.value = op.row
}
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

.year-note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.year-note p { flex: 1 1 220px; margin: 0; font-size: 14px; color: var(--ion-color-medium); }
.year-note strong { display: block; font-size: 16px; color: var(--ion-text-color); }
.desk .year-note { margin-bottom: 20px; }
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

/* =====================================================================
 * Ordinateur et web (≥ 992 px) : maquette « Tableau de bord financier » (version compacte)
 * ===================================================================== */
@media (min-width: 992px) {
  ion-content.dash { --page-max: 1480px; --padding-bottom: 20px; }
}
.desk { padding: 14px 20px 4px; }
.desk-head { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
.desk-head h1 { margin: 0 24px 0 0; font-size: 32px; font-weight: 800; letter-spacing: -0.02em; color: var(--bubo-lavender-text); }
.month-box {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--ion-border-color);
  border-radius: 12px;
  background: var(--bubo-surface);
  box-shadow: var(--bubo-card-shadow);
}
.month-box strong { min-width: 160px; text-align: center; font-size: 16px; font-weight: 500; text-transform: capitalize; }
.month-box button,
.square {
  display: grid;
  place-items: center;
  border: 0;
  background: none;
  color: var(--ion-text-color);
  font-size: 18px;
  cursor: pointer;
}
.month-box button { width: 34px; height: 34px; border-radius: 9px; }
.month-box button:hover:not(:disabled) { background: rgba(var(--ion-color-medium-rgb), 0.12); }
.month-box button:disabled { opacity: 0.3; cursor: default; }
.spacer { flex: 1; }
.square {
  width: 44px;
  height: 44px;
  border: 1px solid var(--ion-border-color);
  border-radius: 12px;
  background: var(--bubo-surface);
  box-shadow: var(--bubo-card-shadow);
  font-size: 20px;
}
.square:hover:not(:disabled) { border-color: rgba(var(--ion-color-primary-rgb), 0.45); }
.square:disabled { opacity: 0.6; }
.cta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  padding: 0 20px;
  border: 0;
  border-radius: 12px;
  background: var(--ion-color-secondary);
  color: #1d1600;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(var(--ion-color-secondary-rgb), 0.28);
}
.cta ion-icon { font-size: 20px; }
.cta:hover { background: var(--ion-color-secondary-tint); }

.panel,
.kpi {
  border: 1px solid var(--ion-border-color);
  border-radius: 16px;
  background: var(--bubo-surface);
  box-shadow: var(--bubo-card-shadow);
}
.kpis { display: grid; grid-template-columns: 1fr 0.9fr 0.9fr 1.3fr; gap: 14px; margin-bottom: 16px; }
.kpi {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 22px;
  font: inherit;
  text-align: start;
  color: var(--ion-text-color);
  cursor: pointer;
  transition: border-color 0.15s;
}
.kpi:hover { border-color: rgba(var(--ion-color-primary-rgb), 0.45); }
.kpi-icon { flex: none; align-self: flex-start; margin-top: 2px; font-size: 26px; }
.kpi-icon.in, .kpi-value.in { color: var(--ion-color-success); }
.kpi-icon.out, .kpi-value.out { color: var(--ion-color-danger); }
.kpi-text { align-self: flex-start; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.kpi-label { font-size: 16px; font-weight: 500; }
.kpi-value { font-size: clamp(22px, 2vw, 30px); font-weight: 800; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.hero-kpi { color: #fff; background: var(--bubo-hero); border-color: var(--bubo-hero-border); box-shadow: 0 6px 16px rgba(67, 64, 166, 0.22); }
.hero-kpi .kpi-icon { color: #fff; }
.kpi-budget { flex-direction: column; align-items: stretch; justify-content: center; gap: 12px; }
.kb-top { display: flex; align-items: flex-start; gap: 14px; }
.kb-top .kpi-text { flex: 1; }
.kb-amount { font-size: clamp(18px, 1.5vw, 21px); font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.kb-hint { font-size: 14px; color: var(--ion-color-medium); }
.kpi-budget .amber-bar { height: 10px; }
.kb-credit {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 6px;
  padding: 6px 14px;
  border: 1px solid var(--ion-color-primary);
  border-radius: 999px;
  background: transparent;
  color: var(--ion-color-primary);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.kb-credit:hover { background: rgba(var(--ion-color-primary-rgb), 0.08); }
.pill {
  padding: 4px 12px;
  border-radius: 9px;
  font-size: 16px;
  font-weight: 700;
  color: var(--ion-color-secondary-shade);
  background: rgba(var(--ion-color-secondary-rgb), 0.18);
}
.pill.over { color: var(--ion-color-danger); background: rgba(var(--ion-color-danger-rgb), 0.12); }

.desk-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(320px, 0.85fr); gap: 16px; align-items: start; }
.desk-side { display: grid; gap: 16px; }
.panel { padding: 16px 18px 18px; }
.panel h2 { margin: 0 0 12px; font-size: 24px; font-weight: 800; letter-spacing: -0.01em; color: var(--ion-text-color); }
.panel h2.with-icon { display: flex; align-items: center; gap: 10px; font-size: 22px; }
.panel h2.with-icon ion-icon { font-size: 24px; }
.panel-empty { margin: 0; padding: 24px 0; text-align: center; color: var(--ion-color-medium); }

.loan-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.loan {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 12px;
  font: inherit;
  text-align: start;
  color: var(--ion-text-color);
  cursor: pointer;
}
.loan.in { border: 1px solid rgba(var(--ion-color-success-rgb), 0.3); background: rgba(var(--ion-color-success-rgb), 0.08); }
.loan.out { border: 1px solid rgba(var(--ion-color-danger-rgb), 0.3); background: rgba(var(--ion-color-danger-rgb), 0.07); }
.loan-label { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 500; white-space: nowrap; }
.loan-label ion-icon { font-size: 20px; flex: none; }
.loan.in ion-icon, .loan.in .loan-value { color: var(--ion-color-success); }
.loan.out ion-icon, .loan.out .loan-value { color: var(--ion-color-danger); }
.loan-value { font-size: clamp(20px, 1.7vw, 24px); font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Écrans d'ordinateur plus étroits : budget commun sur toute la largeur, colonnes empilées. */
@media (max-width: 1200px) {
  .kpis { grid-template-columns: repeat(3, 1fr); }
  .kpi-budget { grid-column: 1 / -1; }
  .desk-grid { grid-template-columns: minmax(0, 1fr); }
  .desk-side { grid-template-columns: 1fr 1fr; align-items: start; }
}
</style>
