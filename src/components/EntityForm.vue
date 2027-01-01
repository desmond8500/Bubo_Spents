<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <app-header :title="title">
      <template #start>
        <ion-button aria-label="Annuler" @click="emit('close')">
          <ion-icon slot="icon-only" :icon="chevronBack" />
        </ion-button>
      </template>
    </app-header>

    <ion-content class="form-content">
      <!-- Dépense personnelle : repartir d'un article du catalogue (désignation, catégorie et prix). -->
      <template v-if="entity === 'depenses_personnelles' && !row">
        <p class="section-title">Raccourci</p>
        <ion-list inset>
          <ref-picker
            v-model="pick"
            label="Partir d'un article du catalogue"
            :options="articleOptions"
            placeholder="Facultatif"
          />
        </ion-list>
      </template>

      <template v-for="sec in sections" :key="sec.title">
        <p v-if="sec.title" class="section-title">{{ sec.title }}</p>

        <!-- Champs secondaires repliés tant qu'ils sont vides -->
        <ion-list v-if="sec.collapsed" inset>
          <ion-item button :detail="false" @click="showAdvanced = true">
            <ion-icon slot="start" :icon="addOutline" color="primary" />
            <ion-label color="primary">
              Ajouter : {{ sec.rows.flat().map((f) => f.label.toLowerCase()).join(', ') }}
            </ion-label>
          </ion-item>
        </ion-list>

        <ion-list v-else inset>
          <div v-for="(r, i) in sec.rows" :key="i" class="row" :class="{ pair: r.length > 1 }">
            <div v-for="f in r" :key="f.key" class="cell" :class="{ missing: isMissing(f) }">
              <!-- Montant mis en avant -->
              <div v-if="f.emphasis" class="hero">
                <label :for="`f-${f.key}`">{{ fieldLabel(f) }}</label>
                <div class="hero-input">
                  <input
                    :id="`f-${f.key}`"
                    v-model="form[f.key]"
                    inputmode="decimal"
                    placeholder="0"
                    autocomplete="off"
                    :readonly="f.readonlyIf?.(form)"
                    @focus="!f.readonlyIf?.(form) && selectAll($event)"
                  />
                  <span v-if="currency" class="currency">{{ currency }}</span>
                </div>
                <small v-if="f.key === 'montant' && prixArticle !== null" class="hint">
                  Prix de l'article {{ fmt(prixArticle) }} × quantité
                </small>
              </div>

              <!-- Parts d'un emprunt : une ligne par personne -->
              <div v-else-if="f.type === 'parts'" class="parts">
                <div v-for="(p, i) in form[f.key]" :key="i" class="part">
                  <ref-picker
                    v-model="p.personne_uuid"
                    class="part-person"
                    :label="`Personne ${form[f.key].length > 1 ? i + 1 : ''}`"
                    :options="refOptions(f)"
                    placeholder="Choisir"
                  >
                    <template v-if="canCreate('personnes')" #end>
                      <ion-button slot="end" fill="clear" size="small" aria-label="Nouvelle personne" @click.stop="openQuick(f, i)">
                        <ion-icon slot="icon-only" :icon="addCircleOutline" />
                      </ion-button>
                    </template>
                  </ref-picker>
                  <div class="part-amount">
                    <input
                      v-model="p.montant"
                      inputmode="decimal"
                      placeholder="Montant"
                      :aria-label="`Montant de la personne ${i + 1}`"
                      @focus="selectAll"
                    />
                    <ion-button
                      fill="clear"
                      size="small"
                      color="medium"
                      aria-label="Retirer cette personne"
                      @click="form[f.key].splice(i, 1)"
                    >
                      <ion-icon slot="icon-only" :icon="closeOutline" />
                    </ion-button>
                  </div>
                </div>
                <ion-button fill="clear" size="small" class="add-part" @click="addPart(f)">
                  <ion-icon slot="start" :icon="personAddOutline" />
                  {{ form[f.key].length ? 'Ajouter une personne' : fieldLabel(f) }}
                </ion-button>
                <small v-if="form[f.key].length > 1" class="hint parts-hint">
                  Le montant total est la somme des parts.
                </small>
              </div>

              <ref-picker
                v-else-if="f.type === 'ref'"
                v-model="form[f.key]"
                :label="fieldLabel(f)"
                :options="fieldOptions(f)"
                :required="f.required"
                :placeholder="f.required ? 'Choisir' : 'Aucun'"
              >
                <template v-if="f.quickAdd && canCreate(f.ref!)" #end>
                  <ion-button
                    slot="end"
                    fill="clear"
                    size="small"
                    :aria-label="`Nouveau : ${entityByKey(f.ref!).title}`"
                    @click.stop="openQuick(f)"
                  >
                    <ion-icon slot="icon-only" :icon="addCircleOutline" />
                  </ion-button>
                </template>
              </ref-picker>

              <!-- Liste courte : pastilles -->
              <div v-else-if="f.type === 'select' && f.chips" class="chips-field">
                <span class="chips-label">{{ fieldLabel(f) }}</span>
                <div class="chips" role="radiogroup" :aria-label="f.label">
                  <button
                    v-for="o in f.options"
                    :key="o.value"
                    type="button"
                    role="radio"
                    class="chip"
                    :class="{ on: form[f.key] === o.value }"
                    :aria-checked="form[f.key] === o.value"
                    @click="form[f.key] = form[f.key] === o.value && !f.required ? '' : o.value"
                  >{{ o.label }}</button>
                </div>
              </div>

              <!-- Plusieurs choix : pastilles à cocher -->
              <div v-else-if="f.type === 'multi'" class="chips-field">
                <span class="chips-label">{{ fieldLabel(f) }}</span>
                <div class="chips" role="group" :aria-label="f.label">
                  <button
                    v-for="o in f.options"
                    :key="o.value"
                    type="button"
                    class="chip"
                    :class="{ on: (form[f.key] ?? []).includes(o.value) }"
                    :aria-pressed="(form[f.key] ?? []).includes(o.value)"
                    @click="toggleMulti(f, o.value)"
                  >{{ o.label }}</button>
                </div>
              </div>

              <ion-item v-else-if="f.type === 'select'">
                <ion-select
                  v-model="form[f.key]"
                  :label="fieldLabel(f)"
                  label-placement="stacked"
                  interface="action-sheet"
                  :placeholder="f.required ? 'Choisir' : 'Non précisé'"
                  cancel-text="Annuler"
                >
                  <ion-select-option v-if="!f.required" value="">Non précisé</ion-select-option>
                  <ion-select-option v-for="o in sortedOptions(f)" :key="o.value" :value="o.value">{{ o.label }}</ion-select-option>
                </ion-select>
              </ion-item>

              <ion-item v-else-if="f.type === 'toggle'">
                <ion-toggle :checked="!!form[f.key]" @ion-change="form[f.key] = $event.detail.checked">
                  {{ f.label }}
                </ion-toggle>
              </ion-item>

              <ion-item v-else-if="f.type === 'textarea'">
                <ion-textarea
                  v-model="form[f.key]"
                  :label="fieldLabel(f)"
                  label-placement="stacked"
                  :auto-grow="true"
                  :rows="2"
                  :placeholder="f.placeholder"
                />
              </ion-item>

              <!-- Quantité : boutons − et + -->
              <ion-item v-else-if="f.stepper">
                <ion-label>{{ fieldLabel(f) }}</ion-label>
                <div slot="end" class="stepper">
                  <ion-button fill="clear" size="small" aria-label="Moins" :disabled="toNumber(form[f.key]) <= 1" @click="step(f, -1)">
                    <ion-icon slot="icon-only" :icon="removeOutline" />
                  </ion-button>
                  <input v-model="form[f.key]" inputmode="decimal" :aria-label="f.label" @focus="selectAll" />
                  <ion-button fill="clear" size="small" aria-label="Plus" @click="step(f, 1)">
                    <ion-icon slot="icon-only" :icon="addOutline" />
                  </ion-button>
                </div>
              </ion-item>

              <ion-item v-else-if="f.type === 'date'">
                <ion-input v-model="form[f.key]" :label="fieldLabel(f)" label-placement="stacked" type="date" />
                <!-- Ni pour une échéance, ni pour deux dates sur une ligne (les raccourcis masqueraient la date). -->
                <div v-if="!f.half && !f.future" slot="end" class="quick-dates">
                  <button type="button" class="chip small" :class="{ on: form[f.key] === today() }" @click="form[f.key] = today()">
                    Aujourd'hui
                  </button>
                  <button type="button" class="chip small" :class="{ on: form[f.key] === yesterday() }" @click="form[f.key] = yesterday()">
                    Hier
                  </button>
                </div>
              </ion-item>

              <div v-else-if="isImage(f)" class="images">
                <image-picker v-model="form[f.key]" :label="fieldLabel(f)" :multiple="f.type === 'images'" />
              </div>

              <ion-item v-else>
                <ion-input
                  v-model="form[f.key]"
                  :label="fieldLabel(f)"
                  label-placement="stacked"
                  :type="inputType(f)"
                  :inputmode="f.type === 'number' ? 'decimal' : undefined"
                  :placeholder="f.placeholder"
                  autocapitalize="sentences"
                />
              </ion-item>

              <small v-if="isMissing(f)" class="error">Obligatoire</small>
            </div>
          </div>
        </ion-list>
      </template>

      <!-- Ajout rapide d'un élément lié (ex. un nouvel article depuis une dépense). -->
      <EntityForm
        v-if="quick.open"
        :entity="quick.entity"
        :is-open="quick.open"
        @close="quick.open = false"
        @saved="onQuickSaved"
      />
    </ion-content>

    <ion-footer class="ion-no-border">
      <ion-toolbar>
        <div class="footer-actions">
          <ion-note v-if="tried && !valid" color="danger" class="missing-note">Il manque : {{ missing.join(', ') }}</ion-note>
          <div class="buttons">
            <ion-button
              v-if="row && def.duplicable && canCreate(entity)"
              fill="outline"
              :disabled="saving"
              aria-label="Dupliquer"
              @click="onDuplicate"
            >
              <ion-icon slot="icon-only" :icon="copyOutline" />
            </ion-button>
            <ion-button class="save" expand="block" :disabled="saving" @click="save">
              <ion-icon slot="start" :icon="saveOutline" />
              Enregistrer
            </ion-button>
          </div>
        </div>
      </ion-toolbar>
    </ion-footer>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  IonModal, IonFooter, IonNote, IonList, IonToolbar, IonButton, IonContent, IonItem, IonIcon, IonInput,
  IonTextarea, IonSelect, IonSelectOption, IonToggle, IonLabel, toastController,
} from '@ionic/vue'
import {
  addCircleOutline, addOutline, chevronBack, closeOutline, copyOutline, personAddOutline, removeOutline, saveOutline,
} from 'ionicons/icons'
import AppHeader from './AppHeader.vue'
import { loanStatus, partsOf } from '../services/loans'
import ImagePicker from './ImagePicker.vue'
import RefPicker, { type PickerOption } from './RefPicker.vue'
import { entityByKey, fmt, type EntityKey, type Field, type Row } from '../services/entities'
import { settings } from '../services/settings'
import { add, duplicate, lookup, update, visible } from '../services/store'
import { canCreate, canEdit } from '../services/permissions'
import { sortByLabel } from '../services/sorting'

const props = defineProps<{
  entity: EntityKey
  isOpen: boolean
  /** Ligne à modifier ; absente pour une création. */
  row?: Row | null
  /** Valeurs proposées pour une création (ex. description « Solde de départ »). */
  defaults?: Record<string, any>
}>()

const emit = defineEmits<{
  close: []
  saved: [uuid: string]
  /** Copie créée depuis une ligne existante (à ouvrir pour l'ajuster). */
  duplicated: [row: Row]
}>()

const def = computed(() => entityByKey(props.entity))

/** Éléments liés proposés par un champ, triés par ordre alphabétique. */
const refOptions = (f: Field): PickerOption[] => {
  const target = entityByKey(f.ref!)
  return sortByLabel(
    // Un événement reçu en consultation seule ne peut rien recevoir.
    visible(f.ref!).filter((o) => f.ref !== 'evenements' || canEdit('evenements', o)).map((o) => ({ uuid: o.uuid, label: target.label(o, lookup), sub: target.subtitle?.(o, lookup) || undefined })),
    (o) => o.label,
  )
}
const fieldLabel = (f: Field) => (f.labelFor?.(form) ?? f.label) + (f.required ? ' *' : '')
const sortedOptions = (f: Field) => sortByLabel(f.options ?? [], (o) => o.label)
const articleOptions = computed(() => refOptions({ key: 'article_uuid', label: '', type: 'ref', ref: 'articles' }))
const form = reactive<Record<string, any>>({})

/** Date locale « AAAA-MM-JJ » (toISOString donnerait la veille après minuit hors fuseau UTC). */
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = () => isoDay(new Date())
const yesterday = () => isoDay(new Date(Date.now() - 86_400_000))
const toNumber = (v: unknown) => Number(String(v).replace(',', '.'))
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== '')

/** Valeur vide d'un champ (pour une ligne existante qui ne l'a pas encore). */
function blank(f: Field) {
  if (f.type === 'images' || f.type === 'multi' || f.type === 'parts') return []
  if (f.type === 'image') return null
  if (f.type === 'toggle') return false
  return ''
}

/** Valeur initiale d'un nouveau champ : défaut du champ, sinon aujourd'hui pour une date. */
function initial(f: Field) {
  if (props.defaults && f.key in props.defaults) return props.defaults[f.key]
  if (f.default !== undefined) return f.default
  if (f.type === 'date') return today()
  return blank(f)
}

// Pour une dépense : dernier article et dernière quantité pris en compte dans le calcul du montant.
const seen = { article: '', quantite: '' }
/** Article du catalogue choisi pour préremplir une dépense personnelle (non enregistré). */
const pick = ref('')
/** Après un essai d'enregistrement, les champs obligatoires vides sont signalés. */
const tried = ref(false)
/** Champs secondaires dépliés (sinon repliés tant qu'ils sont vides). */
const showAdvanced = ref(false)

function init() {
  for (const k of Object.keys(form)) delete form[k]
  for (const f of def.value.fields) {
    const v = props.row?.[f.key]
    form[f.key] = props.row ? (v ?? blank(f)) : initial(f)
    // Les parts sont des objets : on édite une copie, pas la ligne enregistrée.
    if (f.type === 'parts') form[f.key] = JSON.parse(JSON.stringify(form[f.key] ?? []))
  }
  pick.value = ''
  tried.value = false
  showAdvanced.value = false
  seen.article = String(form.article_uuid ?? '')
  seen.quantite = String(form.quantite ?? '')
}

/** Montant = prix de l'article × quantité. */
const PRIX_ARTICLE: EntityKey[] = ['depenses', 'depenses_personnelles', 'charges']

/** Article qui pilote le prérempli : celui de la dépense générale, ou celui choisi pour une dépense perso. */
const articleChoisi = () => (props.entity === 'depenses_personnelles' ? pick.value : String(form.article_uuid ?? ''))

watch(() => props.isOpen, (open) => open && init(), { immediate: true })

const visibleFields = computed(() => def.value.fields.filter((f) => !f.showIf || f.showIf(form)))
/** Type HTML du champ de saisie (les images et listes ont leurs propres composants). */
const inputType = (f: Field): 'text' | 'number' | 'date' => (f.type === 'number' || f.type === 'date' ? f.type : 'text')
const isImage = (f: Field) => f.type === 'image' || f.type === 'images'

// --- Mise en page : cartes par section, deux champs courts par ligne, champs secondaires repliés
interface Section { title: string; rows: Field[][]; collapsed: boolean }
const sections = computed<Section[]>(() => {
  const list: Section[] = []
  for (const f of visibleFields.value) {
    const title = f.section ?? ''
    let sec = list.find((s) => s.title === title)
    if (!sec) list.push((sec = { title, rows: [], collapsed: false }))
    const last = sec.rows[sec.rows.length - 1]
    if (f.half && last?.length === 1 && last[0].half) last.push(f)
    else sec.rows.push([f])
  }
  for (const sec of list) {
    const fields = sec.rows.flat()
    sec.collapsed = !showAdvanced.value && fields.every((f) => f.advanced && !filled(form[f.key]))
  }
  return list
})

const title = computed(() => {
  const noun = def.value.noun
  if (!noun) return props.row ? 'Modifier' : 'Nouveau'
  const voyelle = /^[aeiouyéèh]/i.test(noun.label)
  if (!props.row) return `${noun.feminine ? 'Nouvelle' : voyelle ? 'Nouvel' : 'Nouveau'} ${noun.label}`
  const article = voyelle ? "l'" : noun.feminine ? 'la ' : 'le '
  return `Modifier ${article}${noun.label}`
})

const currency = computed(() => settings.currency.trim())
/** Prix unitaire de l'article choisi (dépenses), affiché sous le montant. */
const prixArticle = computed(() => {
  if (!PRIX_ARTICLE.includes(props.entity)) return null
  const p = lookup('articles', articleChoisi())
  return p ? Number(p.prix) : null
})

// --- Emprunts : parts par personne
function addPart(f: Field) {
  form[f.key] = [...(form[f.key] ?? []), { personne_uuid: '', montant: '' }]
}
function cleanParts(v: unknown) {
  return (Array.isArray(v) ? v : [])
    .filter((p: any) => p?.personne_uuid && toNumber(p.montant) > 0)
    .map((p: any) => ({ personne_uuid: p.personne_uuid, montant: toNumber(p.montant) }))
}
// Le montant de l'emprunt est la somme des parts dès qu'il y en a.
watch(
  () => (props.entity === 'emprunts' ? JSON.stringify(form.parts ?? []) : ''),
  () => {
    if (props.entity !== 'emprunts' || !Array.isArray(form.parts) || !form.parts.length) return
    const total = form.parts.reduce((s: number, p: any) => s + (toNumber(p?.montant) || 0), 0)
    if (total > 0) form.montant = Math.round(total * 100) / 100
  },
)

// --- Remboursement : seules les personnes de l'emprunt sont proposées, et leur reste dû est prérempli
const empruntChoisi = computed(() =>
  props.entity === 'remboursements' ? lookup('emprunts', form.emprunt_uuid) : undefined,
)
function fieldOptions(f: Field): PickerOption[] {
  const all = refOptions(f)
  if (props.entity === 'remboursements' && f.key === 'personne_uuid' && empruntChoisi.value) {
    const status = loanStatus(empruntChoisi.value).parts
    const ids = new Set(partsOf(empruntChoisi.value).map((p) => p.personne_uuid))
    return all
      .filter((o) => ids.has(o.uuid))
      .map((o) => {
        const p = status.find((x) => x.personne_uuid === o.uuid)
        return p ? { ...o, sub: `Reste ${fmt(p.reste)} sur ${fmt(p.montant)}` } : o
      })
  }
  if (props.entity === 'remboursements' && f.key === 'emprunt_uuid') {
    // Les emprunts déjà remboursés passent après, avec leur reste dû en sous-titre.
    const rows = all.map((o) => {
      const e = lookup('emprunts', o.uuid)
      const st = e ? loanStatus(e) : null
      const option: PickerOption = { ...o, sub: st ? (st.settled ? 'Remboursé' : `Reste ${fmt(st.reste)}`) : o.sub }
      return { option, settled: !!st?.settled }
    })
    return rows.sort((a, b) => Number(a.settled) - Number(b.settled)).map((r) => r.option)
  }
  // Événement partagé : la personne choisie par un autre utilisateur n'est pas dans les miennes, mais garde son nom.
  const autre = props.row?.personne_nom
  if (props.entity === 'participations_evenements' && f.key === 'personne_uuid' && autre && !all.some((o) => o.uuid === props.row!.personne_uuid)) {
    return [{ uuid: props.row!.personne_uuid, label: autre, sub: 'Ajoutée par une autre personne' }, ...all]
  }
  return all
}
watch(
  () => [form.emprunt_uuid, form.personne_uuid],
  ([emprunt, personne], old) => {
    if (props.entity !== 'remboursements' || props.row || !empruntChoisi.value) return
    const status = loanStatus(empruntChoisi.value).parts
    // Une seule personne sur l'emprunt : on la choisit d'office.
    if (emprunt !== old?.[0] && status.length === 1) form.personne_uuid = status[0].personne_uuid
    const p = status.find((x) => x.personne_uuid === (form.personne_uuid || ''))
    if (p && p.reste > 0) form.montant = p.reste
  },
)

function toggleMulti(f: Field, value: string) {
  const list: string[] = Array.isArray(form[f.key]) ? form[f.key] : []
  form[f.key] = list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

function step(f: Field, delta: number) {
  const n = toNumber(form[f.key])
  form[f.key] = Number.isFinite(n) ? Math.max(1, Math.round((n + delta) * 100) / 100) : 1
}
/** Un montant ou une quantité se retape d'un coup : tout est sélectionné à l'entrée dans le champ. */
const selectAll = (e: FocusEvent) => (e.target as HTMLInputElement).select()

const isMissing = (f: Field) => tried.value && !!f.required && !filled(form[f.key])

/** Parts incomplètes : une personne sans montant, ou un montant sans personne. */
const partsIncompletes = computed(() =>
  Array.isArray(form.parts) &&
  form.parts.some((p: any) => !!p?.personne_uuid !== (toNumber(p?.montant) > 0) && (p?.personne_uuid || filled(p?.montant))),
)
const missing = computed(() => [
  ...visibleFields.value.filter((f) => f.required && !filled(form[f.key])).map((f) => f.label),
  ...(partsIncompletes.value ? ['une personne ou un montant dans les parts'] : []),
  ...(props.entity === 'achats' && !filled(form.article_uuid) && !filled(form.designation)
    ? ['un article ou une désignation']
    : []),
  ...(props.entity === 'charges' && filled(form.date_fin) && String(form.date_fin) < String(form.date_debut)
    ? ['une fin après la première échéance']
    : []),
])
const valid = computed(() => missing.value.length === 0)

/**
 * Dépense : choisir un article (ou changer la quantité) recalcule le montant (prix × quantité) ;
 * un nouvel article préremplit aussi la catégorie, et la désignation d'une dépense perso.
 * Les valeurs d'ouverture sont mémorisées pour ne pas écraser le montant d'une dépense existante.
 */
watch(
  () => [form.article_uuid, pick.value, form.quantite],
  async () => {
    if (!PRIX_ARTICLE.includes(props.entity)) return
    const article = articleChoisi()
    const quantite = String(form.quantite ?? '')
    if (article === seen.article && quantite === seen.quantite) return

    const articleChange = article !== seen.article
    seen.article = article
    seen.quantite = quantite
    await nextTick()

    const produit = lookup('articles', article)
    if (!produit) return

    if (articleChange) {
      if (produit.categorie_uuid) form.categorie_uuid = produit.categorie_uuid
      if (props.entity !== 'depenses') form.designation = produit.nom
    }
    const q = toNumber(quantite)
    if (q > 0) form.montant = Math.round(Number(produit.prix) * q * 100) / 100
  },
)

/**
 * Achat : choisir un article reprend son fournisseur et sa catégorie de prix ; le prix estimé suit prix × quantité
 * tant qu'il n'a pas été saisi à la main. La désignation reste vide (le nom de l'article s'affiche).
 */
watch(
  () => [form.article_uuid, form.quantite],
  ([article, quantite], [prevArticle, prevQuantite]) => {
    if (props.entity !== 'achats') return
    const produit = lookup('articles', article)
    if (!produit) return
    if (article !== prevArticle && produit.fournisseur_uuid && !filled(form.fournisseur_uuid)) {
      form.fournisseur_uuid = produit.fournisseur_uuid
    }
    const q = toNumber(quantite) || 1
    const ancien = lookup('articles', prevArticle)
    const attendu = ancien ? Math.round(Number(ancien.prix) * (toNumber(prevQuantite) || 1) * 100) / 100 : null
    // On ne remplace qu'un prix vide ou encore égal au calcul précédent.
    if (!filled(form.montant_estime) || Number(form.montant_estime) === attendu) {
      form.montant_estime = Math.round(Number(produit.prix) * q * 100) / 100
    }
  },
)

/** Emprunt : cocher « remboursé » propose la date du jour ; décocher efface la date. */
watch(
  () => form.rembourse,
  (done) => {
    if (props.entity !== 'emprunts') return
    if (done && !form.date_remboursement) form.date_remboursement = today()
    if (!done) form.date_remboursement = ''
  },
)

/** Dépense d'événement : la marquer payée reprend le montant prévu et la date du jour. */
watch(
  () => form.effectuee,
  (done) => {
    if (props.entity !== 'depenses_evenements' || !done) return
    if (!filled(form.montant) && filled(form.montant_prevu)) form.montant = form.montant_prevu
    if (!filled(form.date)) form.date = today()
  },
)

const saving = ref(false)

/** Duplique la ligne ouverte (les modifications non enregistrées ne sont pas reprises) puis ouvre la copie. */
async function onDuplicate() {
  if (!props.row) return
  const copy = await duplicate(props.entity, props.row.uuid)
  if (!copy) return
  emit('duplicated', copy)
  emit('close')
}

async function save() {
  if (saving.value) return
  if (!valid.value) {
    tried.value = true
    showAdvanced.value = true
    return
  }
  saving.value = true
  try {
    await doSave()
    const toast = await toastController.create({ message: 'Enregistré', duration: 1200, position: 'top', color: 'success' })
    await toast.present()
  } finally {
    saving.value = false
  }
}

async function doSave() {
  const data: Record<string, any> = {}
  for (const f of def.value.fields) {
    const v = form[f.key]
    if (f.showIf && !f.showIf(form)) data[f.key] = f.type === 'toggle' ? false : null
    else if (f.type === 'number') data[f.key] = !f.required && !filled(v) ? null : toNumber(v)
    else if (f.type === 'toggle') data[f.key] = !!v
    else if (f.type === 'images' || f.type === 'multi') data[f.key] = Array.isArray(v) ? v : []
    else if (f.type === 'parts') data[f.key] = cleanParts(v)
    else data[f.key] = v === '' ? null : v
  }

  let uuid: string
  if (props.row) {
    await update(props.entity, props.row.uuid, data)
    uuid = props.row.uuid
  } else {
    uuid = (await add(props.entity, data)).uuid
  }

  emit('saved', uuid)
  emit('close')
}

const quick = reactive<{ open: boolean; entity: EntityKey; field: string; part: number }>({
  open: false,
  entity: 'articles',
  field: '',
  part: -1,
})

function openQuick(f: Field, part = -1) {
  quick.entity = f.ref!
  quick.field = f.key
  quick.part = part
  quick.open = true
}

/** L'élément créé est sélectionné dans le champ (ou la part) qui l'a demandé. */
function onQuickSaved(uuid: string) {
  if (quick.part >= 0) form[quick.field][quick.part].personne_uuid = uuid
  else form[quick.field] = uuid
}
</script>

<style scoped>
.form-content {
  --padding-top: 4px;
  --padding-bottom: 24px;
}
.section-title {
  margin: 16px 20px 8px;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
  color: var(--ion-text-color);
}
.section-title:first-child {
  margin-top: 12px;
}
ion-list[inset] {
  margin-bottom: 0;
}

/* Lignes : un champ, ou deux côte à côte séparés par un filet */
.row + .row {
  border-top: 1px solid var(--ion-border-color);
}
.row.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
.row.pair .cell + .cell {
  border-inline-start: 1px solid var(--ion-border-color);
}
.cell {
  min-width: 0;
  position: relative;
}
.cell :deep(ion-item) {
  --inner-border-width: 0;
  --border-width: 0;
}
.cell.missing {
  box-shadow: inset 3px 0 0 var(--ion-color-danger);
}
.error {
  display: block;
  padding: 0 16px 8px;
  font-size: 12px;
  color: var(--ion-color-danger);
}

/* Montant mis en avant : bandeau « Total » sur fond ambre pâle, montant à droite. */
.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  padding: 14px 16px;
  background: var(--bubo-total-bg);
}
.hero label {
  font-size: 20px;
  font-weight: 800;
  color: var(--ion-text-color);
}
.hero .hint { flex-basis: 100%; text-align: end; }
.hero-input {
  flex: 1;
  display: flex;
  justify-content: flex-end;
  align-items: baseline;
  gap: 6px;
  color: var(--ion-color-danger);
}
.hero-input input {
  width: 100%;
  max-width: 260px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ion-text-color);
  font: inherit;
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;
  text-align: end;
  color: inherit;
  font-variant-numeric: tabular-nums;
}
.hero-input input::placeholder {
  color: rgba(var(--ion-text-color-rgb), 0.25);
}
.currency {
  font-size: 18px;
  font-weight: 800;
  color: inherit;
}
.hint {
  color: var(--ion-color-medium);
  font-size: 12px;
}

/* Pastilles (mode de paiement, raccourcis de date) */
.chips-field {
  padding: 10px 16px 12px;
}
.chips-label {
  display: block;
  font-size: 12px;
  color: var(--ion-color-medium);
  margin-bottom: 8px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  border: 1px solid var(--ion-border-color);
  background: rgba(var(--ion-color-primary-rgb), 0.06);
  color: var(--ion-text-color);
  border-radius: 999px;
  padding: 8px 14px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.chip.on {
  background: var(--ion-color-primary);
  border-color: var(--ion-color-primary);
  color: var(--ion-color-primary-contrast);
}
.chip.small {
  padding: 5px 10px;
  font-size: 12px;
}
.quick-dates {
  display: flex;
  gap: 6px;
  margin-inline-start: 8px;
}

/* Quantité : − et + sur pastilles lavande, comme les maquettes */
.stepper {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px;
  border: 1px solid var(--ion-border-color);
  border-radius: 12px;
}
.stepper ion-button {
  --background: var(--bubo-lavender);
  --color: var(--bubo-lavender-text);
  --border-radius: 10px;
  --padding-start: 6px;
  --padding-end: 6px;
  margin: 0;
  height: 36px;
}
.stepper input {
  width: 48px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ion-text-color);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.parts {
  padding: 4px 0 8px;
}
.part {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px;
  align-items: center;
  border-bottom: 1px solid var(--ion-border-color);
}
.part-amount {
  display: flex;
  align-items: center;
  padding-right: 4px;
}
.part-amount input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: rgba(var(--ion-color-primary-rgb), 0.06);
  border-radius: 10px;
  padding: 8px 10px;
  color: var(--ion-text-color);
  font: inherit;
  font-weight: 700;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.add-part {
  margin: 6px 8px 0;
}
.parts-hint {
  display: block;
  padding: 0 16px;
}
.images {
  padding: 4px 16px 8px;
}

/* Pied : Dupliquer (icône) + Enregistrer */
.footer-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 16px calc(8px + var(--ion-safe-area-bottom, 0px));
}
.buttons {
  display: flex;
  gap: 8px;
}
.buttons .save {
  flex: 1;
  margin: 0;
  height: 56px;
  font-size: 18px;
  font-weight: 700;
}
.buttons ion-button:not(.save) {
  margin: 0;
  height: 56px;
}
.missing-note {
  text-align: center;
  font-size: 12px;
}
</style>
