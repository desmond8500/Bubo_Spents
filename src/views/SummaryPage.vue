<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Résumé</ion-title>
        <ion-buttons slot="end">
          <ion-button router-link="/tabs/resume/stats" aria-label="Statistiques">
            <ion-icon slot="icon-only" :icon="barChartOutline" />
          </ion-button>
          <ion-button :disabled="state.syncing" aria-label="Synchroniser" @click="sync">
            <ion-icon slot="icon-only" :icon="syncOutline" />
          </ion-button>
          <ion-button router-link="/settings" aria-label="Paramètres">
            <ion-icon slot="icon-only" :icon="settingsOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="wide">
      <div class="dashboard">
      <div class="col col-main">
      <section class="hero">
        <div class="month">
          <ion-button fill="clear" color="light" @click="shift(-1)">
            <ion-icon slot="icon-only" :icon="chevronBack" />
          </ion-button>
          <strong class="month-label">{{ monthLabel }}</strong>
          <ion-button fill="clear" color="light" :disabled="isCurrent" @click="shift(1)">
            <ion-icon slot="icon-only" :icon="chevronForward" />
          </ion-button>
        </div>

        <div class="solde-label">{{ solde < 0 ? 'Votre déficit du mois' : 'Votre restant du mois' }}</div>
        <div class="solde" :class="{ negative: solde < 0 }">{{ fmt(Math.abs(solde)) }}</div>

        <div v-if="totals.revenus > 0" class="gauge" role="img" :aria-label="`${usedPct} % des revenus dépensés`">
          <div class="gauge-fill" :class="{ over: usedPct > 100 }" :style="{ width: Math.min(100, usedPct) + '%' }" />
        </div>
        <div v-if="totals.revenus > 0" class="gauge-text">{{ usedPct }} % des revenus dépensés</div>

        <div class="chips">
          <div class="chip">
            <span>Revenus</span>
            <strong class="in">{{ fmt(totals.revenus) }}</strong>
          </div>
          <div class="chip">
            <span>Vos dépenses</span>
            <strong class="out">{{ fmt(totals.mesDepenses) }}</strong>
          </div>
          <div class="chip">
            <span>Emprunts</span>
            <strong class="loan">{{ fmt(totals.emprunts) }}</strong>
          </div>
        </div>
      </section>

      <ion-card class="budget">
        <ion-card-header>
          <ion-card-subtitle>Budget commun · visible par tous</ion-card-subtitle>
          <ion-card-title v-if="budget.active" :color="enDeficit ? 'danger' : 'success'">
            <small>{{ enDeficit ? 'Déficit' : 'Restant' }}</small>
            {{ fmt(Math.abs(budget.reste)) }}
          </ion-card-title>
          <ion-card-title v-else>Aucun budget</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <template v-if="budget.active">
            <!-- Résumé du mois : ce qui a été crédité, ce qui a été dépensé, et ce qui reste (ou manque). -->
            <div class="budget-chips">
              <div class="bchip">
                <span>Crédit</span>
                <strong class="in">{{ fmt(budget.disponible) }}</strong>
              </div>
              <div class="bchip">
                <span>Dépenses</span>
                <strong class="out">{{ fmt(budget.depenses) }}</strong>
              </div>
              <div class="bchip" :class="enDeficit ? 'deficit' : 'reste'">
                <span>{{ enDeficit ? 'Déficit' : 'Restant' }}</span>
                <strong>{{ fmt(Math.abs(budget.reste)) }}</strong>
              </div>
            </div>

            <ion-progress-bar
              :value="budget.disponible > 0 ? Math.min(1, budget.depenses / budget.disponible) : 1"
              :color="enDeficit ? 'danger' : 'primary'"
            />
            <div class="gauge-caption">
              {{ budget.disponible > 0 ? `${budgetPct} % du crédit dépensé` : 'Aucun crédit disponible ce mois-ci' }}
            </div>

            <div class="budget-lines">
              <div>
                <span>{{ budget.report < 0 ? 'Déficit reporté du mois précédent' : 'Report du mois précédent' }}</span>
                <strong :class="{ neg: budget.report < 0 }">{{ fmt(budget.report) }}</strong>
              </div>
              <div><span>Crédits ajoutés ce mois-ci</span><strong>{{ fmt(budget.credits) }}</strong></div>
            </div>
            <p class="hint">
              {{
                enDeficit
                  ? 'Les dépenses dépassent le crédit : le déficit sera retiré du budget du mois suivant.'
                  : 'Le reste sera reporté sur le budget du mois suivant.'
              }}
            </p>
          </template>
          <p v-else-if="budget.start" class="hint">Le budget commence en {{ startLabel }}.</p>
          <p v-else class="hint">Définissez le solde de départ : il servira de budget mensuel pour tous.</p>

          <div class="budget-actions">
            <ion-button v-if="canCreate('budgets')" size="small" @click="credit()">
              <ion-icon slot="start" :icon="addCircleOutline" />
              {{ budget.start ? 'Créditer' : 'Définir le solde de départ' }}
            </ion-button>
            <ion-button v-if="budget.start" size="small" fill="outline" router-link="/tabs/resume/budget">
              Historique
            </ion-button>
          </div>
        </ion-card-content>
      </ion-card>
      </div>

      <div class="col col-side">

      <ion-list inset>
        <ion-list-header>
          <ion-label>Vos dépenses</ion-label>
        </ion-list-header>
        <ion-item>
          <div slot="start" class="dot primary"><ion-icon :icon="peopleOutline" /></div>
          <ion-label>
            <h3>Générales saisies par vous</h3>
            <p>Comptées dans votre solde</p>
          </ion-label>
          <ion-note slot="end" class="total">{{ fmt(totals.generalesSaisies) }}</ion-note>
        </ion-item>
        <ion-item>
          <div slot="start" class="dot secondary"><ion-icon :icon="personOutline" /></div>
          <ion-label>
            <h3>Personnelles</h3>
            <p>Visibles par vous seul</p>
          </ion-label>
          <ion-note slot="end" class="total">{{ fmt(totals.perso) }}</ion-note>
        </ion-item>
      </ion-list>

      <ion-list v-if="achatsRestants.length" inset>
        <ion-item router-link="/tabs/catalogue/achats" detail>
          <div slot="start" class="dot secondary"><ion-icon :icon="cartOutline" /></div>
          <ion-label>
            <h3>Achats à faire</h3>
            <p>
              {{ achatsRestants.length }} article(s)<template v-if="achatsUrgents"> dont {{ achatsUrgents }} urgent(s)</template>
            </p>
          </ion-label>
          <ion-note v-if="achatsTotal" slot="end" class="total">{{ fmt(achatsTotal) }}</ion-note>
        </ion-item>
      </ion-list>

      <ion-list v-if="aRembourser.emprunt.open || aRembourser.pret.open" inset>
        <ion-list-header>
          <ion-label>Emprunts et prêts</ion-label>
        </ion-list-header>
        <ion-item v-if="aRembourser.emprunt.open" router-link="/tabs/emprunts" detail>
          <ion-label>
            <h3>Je dois</h3>
            <p>{{ aRembourser.emprunt.open }} emprunt(s) en cours, tous mois confondus</p>
          </ion-label>
          <ion-note slot="end" class="total">{{ fmt(aRembourser.emprunt.reste) }}</ion-note>
        </ion-item>
        <ion-item v-if="aRembourser.pret.open" router-link="/tabs/emprunts" detail>
          <ion-label>
            <h3>On me doit</h3>
            <p>{{ aRembourser.pret.open }} prêt(s) en cours, tous mois confondus</p>
          </ion-label>
          <ion-note slot="end" class="total">{{ fmt(aRembourser.pret.reste) }}</ion-note>
        </ion-item>
      </ion-list>

      <ion-list inset>
        <ion-list-header>
          <ion-label>Dépenses générales (visibles par tous)</ion-label>
        </ion-list-header>
        <ion-item>
          <div slot="start" class="dot primary"><ion-icon :icon="peopleOutline" /></div>
          <ion-label>
            <h3>Total du mois</h3>
            <p>{{ generales.length }} dépense(s)</p>
          </ion-label>
          <ion-note slot="end" class="total">{{ fmt(totals.generalesTous) }}</ion-note>
        </ion-item>
        <ion-item v-for="p in parPersonne" :key="p.key">
          <ion-label>
            <h3>{{ p.name }}</h3>
            <ion-progress-bar :value="p.total / parPersonne[0].total" color="primary" class="bar" />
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
            <ion-progress-bar :value="a.total / byPoste[0].total" color="danger" class="bar" />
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
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonIcon, IonList,
  IonListHeader, IonItem, IonLabel, IonNote, IonProgressBar, IonCard, IonCardHeader, IonCardSubtitle,
  IonCardTitle, IonCardContent,
} from '@ionic/vue'
import {
  addCircleOutline, barChartOutline, cartOutline, chevronBack, chevronForward, moonOutline, peopleOutline, personOutline, settingsOutline, syncOutline,
} from 'ionicons/icons'
import { fmt, type EntityKey, type Row } from '../services/entities'
import EntityForm from '../components/EntityForm.vue'
import { budgetFor } from '../services/budget'
import { canCreate, isMine } from '../services/permissions'
import { session } from '../services/session'
import { lookup, state, sync, visible } from '../services/store'
import { sensOf, totalsBySens } from '../services/loans'
import { pending } from '../services/shopping'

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
/* Le bandeau garde les mêmes couleurs en clair et en sombre : texte blanc sur indigo profond. */
.hero {
  position: relative;
  overflow: hidden;
  margin: 8px 16px 16px;
  padding: 8px 16px 20px;
  border-radius: 24px;
  color: #fff;
  background: linear-gradient(135deg, #4a48b5 0%, #27256f 100%);
  box-shadow: 0 10px 24px rgba(39, 37, 111, 0.28);
}
/* Les deux yeux du hibou : seul ornement de l'écran, discret derrière le solde. */
.hero::before,
.hero::after {
  content: '';
  position: absolute;
  top: 54px;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  border: 2px solid rgba(242, 169, 59, 0.28);
  background: radial-gradient(circle, rgba(242, 169, 59, 0.5) 0 9px, transparent 10px);
  pointer-events: none;
}
.hero::before { left: -22px; }
.hero::after { right: -22px; }
.hero > * { position: relative; }
.gauge {
  height: 6px;
  margin: -6px 12% 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.16);
  overflow: hidden;
}
.gauge-fill {
  height: 100%;
  border-radius: 3px;
  background: #f2a93b;
  transition: width 0.4s ease;
}
.gauge-fill.over { background: #ffb4ae; }
.gauge-text {
  margin-bottom: 14px;
  text-align: center;
  font-size: 12px;
  opacity: 0.75;
}
.month {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.month-label {
  text-transform: capitalize;
}
.solde-label {
  text-align: center;
  font-size: 13px;
  opacity: 0.75;
}
.solde {
  text-align: center;
  font-size: 38px;
  font-weight: 800;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  margin: 4px 0 18px;
}
.solde.negative {
  color: #ffb4ae;
}
.chips {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.chip {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 12px;
  min-width: 0;
}
.chip strong {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.chip .in {
  color: #8ff0bf;
}
.chip .out {
  color: #ffb4ae;
}
.chip .loan {
  color: #ffd27d;
}
.budget ion-card-title small {
  display: block;
  font-size: 13px;
  font-weight: 400;
  color: var(--ion-color-medium);
}
.budget ion-card-title {
  font-variant-numeric: tabular-nums;
}
/* Même présentation que le bandeau revenus / dépenses, sur fond clair. */
.budget-chips {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}
.bchip {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 10px;
  border-radius: 14px;
  font-size: 12px;
  color: var(--ion-color-medium);
  background: rgba(var(--ion-color-primary-rgb), 0.08);
}
.bchip strong {
  font-size: 13px;
  color: var(--ion-text-color);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.bchip .in { color: var(--ion-color-success); }
.bchip .out { color: var(--ion-color-danger); }
.bchip.reste { background: rgba(var(--ion-color-success-rgb), 0.12); }
.bchip.reste strong { color: var(--ion-color-success); }
.bchip.deficit { background: rgba(var(--ion-color-danger-rgb), 0.12); }
.bchip.deficit strong { color: var(--ion-color-danger); }
.gauge-caption {
  margin-top: 6px;
  font-size: 12px;
  color: var(--ion-color-medium);
}
.budget-lines .neg {
  color: var(--ion-color-danger);
}
.budget-lines {
  margin-top: 12px;
  display: grid;
  gap: 6px;
  font-size: 14px;
}
.budget-lines div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.budget-lines span {
  color: var(--ion-color-medium);
}
.budget-lines strong {
  font-variant-numeric: tabular-nums;
}
.hint {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--ion-color-medium);
}
.budget-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
/* Même code couleur que les listes : indigo = dépense générale, ambre = dépense personnelle. */
.dot {
  width: 36px;
  height: 36px;
  margin-inline-end: 12px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 20px;
}
.dot.primary {
  color: var(--ion-color-primary);
  background: rgba(var(--ion-color-primary-rgb), 0.14);
}
.dot.secondary {
  color: var(--ion-color-secondary-shade);
  background: rgba(var(--ion-color-secondary-rgb), 0.2);
}
.bar {
  margin-top: 8px;
  border-radius: 4px;
}
.total {
  font-weight: 700;
  color: var(--ion-text-color);
  font-variant-numeric: tabular-nums;
}
.empty {
  text-align: center;
  padding: 40px 24px;
  color: var(--ion-color-medium);
}
.empty ion-icon {
  font-size: 48px;
  opacity: 0.5;
}

/* Ordinateur : bandeau et budget à gauche, détails à droite. */
@media (min-width: 992px) {
  .dashboard {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
    padding-top: 12px;
  }
  .hero { padding: 12px 24px 24px; }
  .solde { font-size: 46px; }
  .chip strong, .bchip strong { font-size: 15px; }
}
</style>
