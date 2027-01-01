<template>
  <ion-page>
    <app-header title="Catalogue">
      <template #end>
        <ion-button
          :aria-label="mode === 'fournisseur' ? 'Afficher en une seule liste' : 'Ranger par fournisseur'"
          @click="setMode(mode === 'fournisseur' ? 'liste' : 'fournisseur')"
        >
          <ion-icon slot="icon-only" :icon="mode === 'fournisseur' ? listOutline : storefrontOutline" />
        </ion-button>
      </template>
      <ion-toolbar>
        <ion-segment value="achats" @ion-change="onSection">
          <ion-segment-button value="achats" layout="icon-start">
            <ion-icon :icon="cartOutline" />
            <ion-label>Achats à faire</ion-label>
          </ion-segment-button>
          <ion-segment-button value="catalogue" layout="icon-start">
            <ion-icon :icon="layersOutline" />
            <ion-label>Mon catalogue</ion-label>
          </ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </app-header>

    <ion-content class="with-fab">
      <ion-refresher slot="fixed" @ion-refresh="onRefresh">
        <ion-refresher-content />
      </ion-refresher>

      <div class="quick-row">
        <form v-if="writable" class="quick" @submit.prevent="onQuickAdd">
          <ion-icon :icon="addOutline" aria-hidden="true" />
          <input
            v-model="quick"
            :placeholder="chez ? `Ajouter chez ${chezNom}…` : 'Ajouter « riz x3 »'"
            enterkeyhint="done"
            aria-label="Ajouter un achat"
          />
        </form>
        <ion-select
          v-if="fournisseursUtilises.length"
          class="chez"
          :class="{ active: !!chez }"
          interface="action-sheet"
          aria-label="Je suis chez"
          :value="chez"
          :selected-text="chez ? chezNom : 'Je suis chez…'"
          cancel-text="Annuler"
          @ion-change="chez = String($event.detail.value ?? '')"
        >
          <ion-icon slot="start" :icon="locationOutline" aria-hidden="true" />
          <ion-select-option value="">Tous les fournisseurs</ion-select-option>
          <ion-select-option v-for="f in fournisseursUtilises" :key="f.uuid" :value="f.uuid">
            {{ f.nom }} ({{ f.count }})
          </ion-select-option>
        </ion-select>
      </div>

      <p v-if="restants.length" class="summary">
        {{ nb(restants.length, 'article') }} à acheter
        <template v-if="totalRestant"> · environ {{ fmt(totalRestant) }}</template>
        <template v-if="urgents"> · {{ nb(urgents, 'urgent') }}</template>
      </p>

      <div v-if="!groupes.length && !achetes.length" class="empty">
        <ion-icon :icon="cartOutline" />
        <p>Rien à acheter pour l'instant.</p>
        <p class="hint">Notez ce qu'il manque : la liste se range par fournisseur pour faire les courses magasin par magasin.</p>
      </div>
      <p v-else-if="!groupes.length" class="note">Tout est acheté{{ chez ? ` chez ${chezNom}` : '' }}.</p>

      <ion-list v-for="g in groupes" :key="g.key" inset>
        <ion-item button :detail="false" class="group-head" @click="toggleGroup(g.key)">
          <div slot="start" class="shop-logo">
            <img v-if="shopLogo(g.key)" :src="shopLogo(g.key)!" alt="" />
            <span v-else>{{ g.title.charAt(0).toUpperCase() }}</span>
          </div>
          <ion-label>{{ g.title }} ({{ g.items.length }})</ion-label>
          <ion-note v-if="g.total" slot="end" class="group-total">{{ fmt(g.total) }}</ion-note>
          <ion-icon slot="end" :icon="collapsed.has(g.key) ? chevronDown : chevronUp" />
        </ion-item>
        <template v-if="!collapsed.has(g.key)">
          <ion-item-sliding v-for="a in g.items" :key="a.uuid">
            <ion-item button detail @click="edit(a)">
              <ion-checkbox
                slot="start"
                :checked="false"
                :disabled="!canEdit('achats', a)"
                :aria-label="`Acheté : ${label(a)}`"
                @click.stop
                @ion-change="onCheck(a)"
              />
              <div slot="start" class="thumb">
                <img v-if="photo(a)" :src="photo(a)!" alt="" />
                <ion-icon v-else :icon="bagHandleOutline" />
              </div>
              <ion-label class="ion-text-wrap">
                <h2>{{ label(a) }}</h2>
                <p>{{ details(a) }}</p>
              </ion-label>
              <span v-if="a.urgent" slot="end" class="pill-urgent">Urgent</span>
              <ion-note v-else-if="Number(a.montant_estime)" slot="end" class="price">{{ fmt(Number(a.montant_estime)) }}</ion-note>
            </ion-item>
            <ion-item-options v-if="canEdit('achats', a)" side="end">
              <ion-item-option color="danger" @click="onRemove(a, $event)">
                <ion-icon slot="icon-only" :icon="trashOutline" />
              </ion-item-option>
            </ion-item-options>
          </ion-item-sliding>
        </template>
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

      <!-- Accès au catalogue commun. -->
      <div class="tiles">
        <router-link v-for="t in CATALOG_LINKS" :key="t.to" class="shortcut center" :to="t.to">
          <ion-icon :icon="t.icon" />
          <span>{{ t.label }}</span>
        </router-link>
      </div>

      <ion-fab v-if="writable" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button v-add-menu aria-label="Nouvel achat" @click="create()">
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
import { useRouter } from 'vue-router'
import {
  IonPage, IonToolbar, IonContent, IonList, IonItem, IonLabel, IonNote, IonIcon, IonCheckbox, IonButton, IonFab,
  IonFabButton, IonItemSliding, IonItemOptions, IonItemOption, IonSegment, IonSegmentButton, IonSelect, IonSelectOption,
  IonRefresher, IonRefresherContent, toastController,
} from '@ionic/vue'
import {
  addOutline, bagHandleOutline, cartOutline, chevronDown, chevronForward, chevronUp, layersOutline, listOutline,
  locationOutline, receiptOutline, storefrontOutline, trashOutline,
} from 'ionicons/icons'
import EntityForm from '../components/EntityForm.vue'
import AppHeader from '../components/AppHeader.vue'
import { CATALOG_LINKS } from '../services/catalogLinks'
import { fmt, type Row } from '../services/entities'
import { lookup, remove, restore, sync } from '../services/store'
import { canCreate, canEdit } from '../services/permissions'
import { bought, clearBought, fournisseurOf, groups, label, pending, quickAdd, toggle } from '../services/shopping'
import { vAddMenu } from '../services/quickAdd'
import { nb } from '../services/text'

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

const router = useRouter()
/** « Mon catalogue » : la liste des articles, catégories, marques et fournisseurs. */
function onSection(ev: CustomEvent) {
  if (ev.detail.value === 'catalogue') router.replace('/tabs/catalogue/liste')
}

async function onRefresh(ev: CustomEvent) {
  await sync()
  ;(ev.target as unknown as { complete: () => void }).complete()
}

const collapsed = reactive(new Set<string>())
const toggleGroup = (key: string) => (collapsed.has(key) ? collapsed.delete(key) : collapsed.add(key))
const shopLogo = (key: string) => lookup('fournisseurs', key)?.logo ?? null
const photo = (a: Row) => lookup('articles', a.article_uuid)?.images?.[0] ?? null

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
/** « x3 (1 kg) » : quantité et conditionnement de l'article, puis fournisseur (vue liste) et note. */
function details(a: Row) {
  const article = lookup('articles', a.article_uuid)
  const pack = article?.poids && article?.unite ? `(${String(article.poids).replace('.', ',')} ${article.unite})` : ''
  return [[`x${Number(a.quantite) || 1}`, pack].filter(Boolean).join(' '), mode.value === 'liste' ? fournisseurNom(a) : '', a.note]
    .filter(Boolean)
    .join(' · ')
}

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
  if (count) await toast(`${nb(count, 'achat retiré', 'achats retirés')} de la liste`, [{ text: 'Annuler', role: 'cancel', handler: () => void undo() }])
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
.quick-row { display: flex; gap: 10px; align-items: stretch; margin: 0 16px 12px; }
.quick {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  min-height: 48px;
  border-radius: 14px;
  border: 1px solid var(--ion-border-color);
  background: var(--ion-item-background);
}
.quick ion-icon { font-size: 22px; flex: none; }
.quick input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ion-text-color);
  font: inherit;
  font-size: 16px;
}
.quick input::placeholder { color: var(--ion-text-color); opacity: 0.75; }
.chez {
  flex: none;
  max-width: 48%;
  min-height: 48px;
  padding: 0 12px;
  border-radius: 14px;
  color: var(--bubo-lavender-text);
  background: var(--bubo-lavender);
  font-weight: 600;
  --placeholder-opacity: 1;
}
.chez ion-icon { font-size: 20px; margin-inline-end: 6px; }
.chez.active { color: #fff; background: var(--ion-color-primary); }
.summary,
.note { margin: 0 32px 10px; font-size: 13px; color: var(--ion-color-medium); }
.group-head { --min-height: 54px; font-size: 18px; font-weight: 700; }
.group-head ion-icon { font-size: 22px; color: var(--ion-text-color); }
.group-total { margin-inline-end: 8px; font-size: 14px; font-variant-numeric: tabular-nums; }
.shop-logo {
  width: 30px;
  height: 30px;
  margin-inline-end: 12px;
  border-radius: 8px;
  overflow: hidden;
  display: grid;
  place-items: center;
  font-size: 16px;
  font-weight: 800;
  color: #fff;
  background: var(--ion-color-danger);
}
.shop-logo img { width: 100%; height: 100%; object-fit: cover; }
ion-checkbox { margin-inline-end: 12px; }
.thumb {
  width: 56px;
  height: 56px;
  margin: 6px 14px 6px 0;
  border-radius: 12px;
  overflow: hidden;
  display: grid;
  place-items: center;
  font-size: 26px;
  color: var(--ion-color-primary);
  background: var(--bubo-lavender);
}
.thumb img { width: 100%; height: 100%; object-fit: cover; }
.pill-urgent { margin-inline-end: 4px; }
.qty { font-size: 13px; font-weight: 700; color: var(--ion-color-secondary-shade); }
.price { font-variant-numeric: tabular-nums; }
.done h3 { text-decoration: line-through; color: var(--ion-color-medium); }
.bought-toggle { margin: 8px 16px 0; --background: transparent; font-weight: 600; }
.tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 16px 16px 12px; max-width: calc(100% - 96px); }
.tiles .shortcut { padding: 10px 4px; gap: 6px; }
.tiles .shortcut span { font-size: 13px; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.empty { display: flex; flex-direction: column; align-items: center; }
.empty p { margin: 4px 0; }
.empty .hint { font-size: 13px; max-width: 320px; line-height: 1.4; }
@media (min-width: 768px) {
  .tiles { max-width: none; }
}
</style>
