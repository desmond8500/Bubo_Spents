<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/tabs/catalogue" text="" />
        </ion-buttons>
        <ion-title>Achats à faire</ion-title>
        <ion-buttons slot="end">
          <ion-button :disabled="state.syncing" aria-label="Synchroniser" @click="sync">
            <ion-icon slot="icon-only" :icon="syncOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment :value="mode" @ion-change="setMode(String($event.detail.value))">
          <ion-segment-button value="fournisseur"><ion-label>Par fournisseur</ion-label></ion-segment-button>
          <ion-segment-button value="liste"><ion-label>Liste</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
      <ion-toolbar v-if="fournisseursUtilises.length">
        <ion-select
          class="shop-filter"
          interface="action-sheet"
          label="Je suis chez"
          label-placement="start"
          :value="chez"
          cancel-text="Annuler"
          @ion-change="chez = String($event.detail.value ?? '')"
        >
          <ion-select-option value="">Tous les fournisseurs</ion-select-option>
          <ion-select-option v-for="f in fournisseursUtilises" :key="f.uuid" :value="f.uuid">
            {{ f.nom }} ({{ f.count }})
          </ion-select-option>
        </ion-select>
      </ion-toolbar>
    </ion-header>

    <ion-content class="with-fab">
      <form v-if="writable" class="quick" @submit.prevent="onQuickAdd">
        <ion-input
          v-model="quick"
          :placeholder="chez ? `Ajouter chez ${chezNom}…` : 'Ajouter : « 2 savons », « riz x3 »…'"
          enterkeyhint="done"
          aria-label="Ajouter un achat"
          fill="outline"
          shape="round"
        />
        <ion-button type="submit" shape="round" :disabled="!quick.trim()" aria-label="Ajouter">
          <ion-icon slot="icon-only" :icon="addOutline" />
        </ion-button>
      </form>

      <p v-if="restants.length" class="summary">
        {{ restants.length }} article(s) à acheter
        <template v-if="totalRestant"> · environ {{ fmt(totalRestant) }}</template>
        <template v-if="urgents"> · {{ urgents }} urgent(s)</template>
      </p>

      <div v-if="!groupes.length && !achetes.length" class="empty">
        <ion-icon :icon="cartOutline" />
        <p>Rien à acheter pour l'instant.</p>
        <p class="hint">Notez ce qu'il manque : la liste se range par fournisseur pour faire les courses magasin par magasin.</p>
      </div>
      <p v-else-if="!groupes.length" class="note">Tout est acheté{{ chez ? ` chez ${chezNom}` : '' }}.</p>

      <ion-list v-for="g in groupes" :key="g.key" inset>
        <ion-list-header>
          <ion-label>
            {{ g.title }} · {{ g.items.length }}
          </ion-label>
          <ion-note v-if="g.total" class="group-total">{{ fmt(g.total) }}</ion-note>
        </ion-list-header>
        <ion-item-sliding v-for="a in g.items" :key="a.uuid">
          <ion-item :detail="false">
            <ion-checkbox
              slot="start"
              :checked="false"
              :disabled="!canEdit('achats', a)"
              :aria-label="`Acheté : ${label(a)}`"
              @ion-change="onCheck(a)"
            />
            <ion-label class="ion-text-wrap" @click="edit(a)">
              <h3 :class="{ urgent: a.urgent }">
                <ion-icon v-if="a.urgent" :icon="flameOutline" color="danger" aria-label="Urgent" />
                {{ label(a) }}
                <span v-if="Number(a.quantite) > 1" class="qty">x{{ a.quantite }}</span>
              </h3>
              <p v-if="details(a)">{{ details(a) }}</p>
            </ion-label>
            <ion-note v-if="Number(a.montant_estime)" slot="end" class="price">{{ fmt(Number(a.montant_estime)) }}</ion-note>
          </ion-item>
          <ion-item-options v-if="canEdit('achats', a)" side="end">
            <ion-item-option color="danger" @click="onRemove(a, $event)">
              <ion-icon slot="icon-only" :icon="trashOutline" />
            </ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>

      <template v-if="achetes.length">
        <ion-item lines="none" button :detail="false" class="bought-toggle" @click="showBought = !showBought">
          <ion-icon slot="start" :icon="showBought ? chevronDown : chevronForward" />
          <ion-label>Achetés · {{ achetes.length }}</ion-label>
          <ion-button v-if="writable" slot="end" fill="clear" size="small" @click.stop="onClear">Retirer de la liste</ion-button>
        </ion-item>
        <ion-list v-if="showBought" inset>
          <ion-item-sliding v-for="a in achetes" :key="a.uuid">
            <ion-item :detail="false">
              <ion-checkbox
                slot="start"
                :checked="true"
                :disabled="!canEdit('achats', a)"
                :aria-label="`Remettre dans la liste : ${label(a)}`"
                @ion-change="toggle(a)"
              />
              <ion-label class="ion-text-wrap done" @click="edit(a)">
                <h3>{{ label(a) }} <span v-if="Number(a.quantite) > 1" class="qty">x{{ a.quantite }}</span></h3>
                <p>{{ [fournisseurNom(a), a.fait_le].filter(Boolean).join(' · ') }}</p>
              </ion-label>
            </ion-item>
            <ion-item-options side="end">
              <ion-item-option color="secondary" @click="recordExpense(a, $event)">
                <ion-icon slot="top" :icon="receiptOutline" />
                En dépense
              </ion-item-option>
              <ion-item-option v-if="canEdit('achats', a)" color="danger" @click="onRemove(a, $event)">
                <ion-icon slot="icon-only" :icon="trashOutline" />
              </ion-item-option>
            </ion-item-options>
          </ion-item-sliding>
        </ion-list>
      </template>

      <ion-fab v-if="writable" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button color="secondary" aria-label="Nouvel achat" @click="create()">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>

      <entity-form entity="achats" :is-open="formOpen" :row="editing" :defaults="defaults" @close="formOpen = false" />
      <entity-form
        :entity="expense.entity"
        :is-open="expense.open"
        :row="null"
        :defaults="expense.defaults"
        @close="expense.open = false"
      />
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonList, IonListHeader, IonItem,
  IonLabel, IonNote, IonIcon, IonCheckbox, IonInput, IonButton, IonFab, IonFabButton, IonItemSliding, IonItemOptions,
  IonItemOption, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, toastController,
} from '@ionic/vue'
import {
  addOutline, cartOutline, chevronDown, chevronForward, flameOutline, receiptOutline, syncOutline, trashOutline,
} from 'ionicons/icons'
import EntityForm from '../components/EntityForm.vue'
import { fmt, type Row } from '../services/entities'
import { lookup, remove, restore, state, sync } from '../services/store'
import { canCreate, canEdit } from '../services/permissions'
import { bought, clearBought, fournisseurOf, groups, label, pending, quickAdd, toggle } from '../services/shopping'

const MODE_KEY = 'bubo_spents_achats_mode'
const readMode = () => {
  try {
    return localStorage.getItem(MODE_KEY) === 'liste' ? 'liste' : 'fournisseur'
  } catch {
    return 'fournisseur'
  }
}
const mode = ref<'fournisseur' | 'liste'>(readMode())
function setMode(v: string) {
  mode.value = v === 'liste' ? 'liste' : 'fournisseur'
  try {
    localStorage.setItem(MODE_KEY, mode.value)
  } catch {
    /* stockage indisponible : le choix vaut pour cette visite */
  }
}

const writable = computed(() => canCreate('achats'))
const chez = ref('')
const chezNom = computed(() => lookup('fournisseurs', chez.value)?.nom ?? '')

const restants = computed(() => pending())
const filtres = computed(() => (chez.value ? restants.value.filter((a) => fournisseurOf(a) === chez.value) : restants.value))
const groupes = computed(() => groups(filtres.value, mode.value === 'fournisseur'))
const achetes = computed(() => bought())
const totalRestant = computed(() => groupes.value.reduce((s, g) => s + g.total, 0))
const urgents = computed(() => filtres.value.filter((a) => a.urgent).length)
const showBought = ref(false)

/** Fournisseurs présents dans la liste restante, pour le filtre « Je suis chez ». */
const fournisseursUtilises = computed(() => {
  const counts = new Map<string, number>()
  for (const a of restants.value) {
    const f = fournisseurOf(a)
    if (f) counts.set(f, (counts.get(f) ?? 0) + 1)
  }
  if (chez.value && !counts.has(chez.value)) counts.set(chez.value, 0)
  return [...counts.entries()]
    .map(([uuid, count]) => ({ uuid, count, nom: lookup('fournisseurs', uuid)?.nom ?? 'Fournisseur supprimé' }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
})

const fournisseurNom = (a: Row) => lookup('fournisseurs', fournisseurOf(a))?.nom ?? ''
const details = (a: Row) =>
  [mode.value === 'liste' ? fournisseurNom(a) : '', a.note].filter(Boolean).join(' · ')

async function toast(message: string, buttons: any[] = [], color?: string) {
  const t = await toastController.create({ message, color, duration: buttons.length ? 4500 : 2500, position: 'bottom', buttons })
  await t.present()
}

// --- Ajout et modification
const quick = ref('')
async function onQuickAdd() {
  const text = quick.value
  if (!text.trim()) return
  quick.value = ''
  await quickAdd(text, chez.value || null)
}

const formOpen = ref(false)
const editing = ref<Row | null>(null)
const defaults = ref<Record<string, any> | undefined>(undefined)
function create() {
  editing.value = null
  defaults.value = { quantite: 1, fournisseur_uuid: chez.value || null, fait: false }
  formOpen.value = true
}
function edit(a: Row) {
  editing.value = a
  defaults.value = undefined
  formOpen.value = true
}

const closeSliding = (ev: Event) =>
  ((ev.target as HTMLElement | null)?.closest('ion-item-sliding') as (HTMLElement & { close?: () => void }) | null)?.close?.()

// --- Cocher : la ligne passe dans « Achetés », avec la possibilité d'enregistrer la dépense tout de suite.
async function onCheck(a: Row) {
  await toggle(a)
  await toast(`« ${label(a)} » acheté`, [
    { text: 'En dépense', handler: () => void openExpense(a) },
    { text: 'Annuler', role: 'cancel', handler: () => void toggle(a) },
  ])
}

async function onRemove(a: Row, ev: Event) {
  closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(a))
  await remove('achats', a.uuid)
  await toast(`« ${label(snapshot)} » retiré`, [{ text: 'Annuler', role: 'cancel', handler: () => void restore('achats', snapshot) }])
}

async function onClear() {
  const { count, undo } = await clearBought()
  if (count) await toast(`${count} achat(s) retiré(s) de la liste`, [{ text: 'Annuler', role: 'cancel', handler: () => void undo() }])
}

// --- Enregistrer un achat comme dépense : générale s'il vient du catalogue, sinon perso (modifiable dans le formulaire).
const expense = reactive<{ open: boolean; entity: 'depenses' | 'depenses_personnelles'; defaults?: Record<string, any> }>({
  open: false,
  entity: 'depenses',
})
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function openExpense(a: Row) {
  const article = lookup('articles', a.article_uuid)
  const common = {
    quantite: Number(a.quantite) || 1,
    montant: Number(a.montant_estime) || (article ? Number(article.prix) * (Number(a.quantite) || 1) : null),
    date: a.fait_le || today(),
    categorie_uuid: article?.categorie_uuid ?? null,
  }
  if (article && canCreate('depenses')) {
    expense.entity = 'depenses'
    expense.defaults = { ...common, article_uuid: article.uuid }
  } else {
    expense.entity = 'depenses_personnelles'
    expense.defaults = { ...common, designation: label(a) }
  }
  expense.open = true
}
function recordExpense(a: Row, ev: Event) {
  closeSliding(ev)
  openExpense(a)
}
</script>

<style scoped>
.quick {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 12px 16px 0;
}
.quick ion-input {
  flex: 1;
  --padding-start: 16px;
}
.quick ion-button {
  margin: 0;
}
.summary,
.note {
  margin: 10px 32px 0;
  font-size: 13px;
  color: var(--ion-color-medium);
}
.shop-filter {
  padding: 0 16px;
}
.group-total {
  margin-right: 16px;
  font-variant-numeric: tabular-nums;
}
h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
h3.urgent {
  font-weight: 700;
}
.qty {
  font-size: 13px;
  font-weight: 700;
  color: var(--ion-color-secondary-shade);
}
.price {
  font-variant-numeric: tabular-nums;
}
.done h3 {
  text-decoration: line-through;
  color: var(--ion-color-medium);
}
.bought-toggle {
  margin: 18px 16px 0;
  --background: transparent;
  font-weight: 600;
}
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 56px 32px;
  text-align: center;
  color: var(--ion-color-medium);
}
.empty ion-icon {
  font-size: 56px;
  margin-bottom: 8px;
}
.empty p {
  margin: 4px 0;
}
.empty .hint {
  font-size: 13px;
  max-width: 320px;
  line-height: 1.4;
}
</style>
