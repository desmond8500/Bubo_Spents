<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ row ? 'Modifier' : 'Nouveau' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="emit('close')">Fermer</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list inset class="form-card">
        <!-- Dépense personnelle : repartir d'un article du catalogue (désignation, catégorie et prix). -->
        <ref-picker
          v-if="entity === 'depenses_personnelles' && !row"
          v-model="pick"
          label="Choisir un article existant"
          :options="articleOptions"
          placeholder="Facultatif : sinon, saisir à la main"
        />

        <template v-for="f in mainFields" :key="f.key">
          <ref-picker
            v-if="f.type === 'ref'"
            v-model="form[f.key]"
            :label="fieldLabel(f)"
            :options="refOptions(f)"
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

          <ion-item v-else-if="f.type === 'select'">
            <ion-select v-model="form[f.key]" :label="fieldLabel(f)" label-placement="stacked" interface="popover">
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
            <ion-textarea v-model="form[f.key]" :label="fieldLabel(f)" label-placement="stacked" :auto-grow="true" />
          </ion-item>

          <ion-item v-else>
            <ion-input
              v-model="form[f.key]"
              :label="fieldLabel(f)"
              label-placement="stacked"
              :type="inputType(f)"
              :inputmode="f.type === 'number' ? 'decimal' : undefined"
            />
          </ion-item>
        </template>
      </ion-list>

      <div v-for="f in imageFields" :key="f.key" class="images">
        <image-picker v-model="form[f.key]" :label="fieldLabel(f)" :multiple="f.type === 'images'" />
      </div>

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
          <ion-note v-if="!valid" class="missing">Il manque : {{ missing.join(', ') }}</ion-note>
          <ion-button expand="block" :disabled="!valid || saving" @click="save">Enregistrer</ion-button>
          <ion-button
            v-if="row && def.duplicable && canCreate(entity)"
            expand="block"
            fill="outline"
            :disabled="saving"
            @click="onDuplicate"
          >
            <ion-icon slot="start" :icon="copyOutline" />
            Dupliquer
          </ion-button>
        </div>
      </ion-toolbar>
    </ion-footer>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  IonModal, IonHeader, IonFooter, IonNote, IonList, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonItem, IonIcon, IonInput,
  IonTextarea, IonSelect, IonSelectOption, IonToggle, toastController,
} from '@ionic/vue'
import { addCircleOutline, copyOutline } from 'ionicons/icons'
import ImagePicker from './ImagePicker.vue'
import RefPicker, { type PickerOption } from './RefPicker.vue'
import { entityByKey, type EntityKey, type Field, type Row } from '../services/entities'
import { add, duplicate, lookup, update, visible } from '../services/store'
import { canCreate } from '../services/permissions'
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
    visible(f.ref!).map((o) => ({ uuid: o.uuid, label: target.label(o, lookup), sub: target.subtitle?.(o, lookup) || undefined })),
    (o) => o.label,
  )
}
const fieldLabel = (f: Field) => (f.labelFor?.(form) ?? f.label) + (f.required ? ' *' : '')
const sortedOptions = (f: Field) => sortByLabel(f.options ?? [], (o) => o.label)
const articleOptions = computed(() => refOptions({ key: 'article_uuid', label: '', type: 'ref', ref: 'articles' }))
const form = reactive<Record<string, any>>({})

const today = () => new Date().toISOString().slice(0, 10)
const toNumber = (v: unknown) => Number(String(v).replace(',', '.'))
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== '')

/** Valeur vide d'un champ (pour une ligne existante qui ne l'a pas encore). */
function blank(f: Field) {
  if (f.type === 'images') return []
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

function init() {
  for (const k of Object.keys(form)) delete form[k]
  for (const f of def.value.fields) {
    const v = props.row?.[f.key]
    form[f.key] = props.row ? (v ?? blank(f)) : initial(f)
  }
  pick.value = ''
  seen.article = String(form.article_uuid ?? '')
  seen.quantite = String(form.quantite ?? '')
}

/** Article qui pilote le prérempli : celui de la dépense générale, ou celui choisi pour une dépense perso. */
const articleChoisi = () => (props.entity === 'depenses_personnelles' ? pick.value : String(form.article_uuid ?? ''))

watch(() => props.isOpen, (open) => open && init(), { immediate: true })

const visibleFields = computed(() => def.value.fields.filter((f) => !f.showIf || f.showIf(form)))
/** Type HTML du champ de saisie (les images et listes ont leurs propres composants). */
const inputType = (f: Field): 'text' | 'number' | 'date' => (f.type === 'number' || f.type === 'date' ? f.type : 'text')
const isImage = (f: Field) => f.type === 'image' || f.type === 'images'
const mainFields = computed(() => visibleFields.value.filter((f) => !isImage(f)))
const imageFields = computed(() => visibleFields.value.filter(isImage))
const missing = computed(() => visibleFields.value.filter((f) => f.required && !filled(form[f.key])).map((f) => f.label))
const valid = computed(() => visibleFields.value.every((f) => !f.required || filled(form[f.key])))

/**
 * Dépense : choisir un article (ou changer la quantité) recalcule le montant (prix × quantité) ;
 * un nouvel article préremplit aussi la catégorie, et la désignation d'une dépense perso.
 * Les valeurs d'ouverture sont mémorisées pour ne pas écraser le montant d'une dépense existante.
 */
watch(
  () => [form.article_uuid, pick.value, form.quantite],
  async () => {
    if (props.entity !== 'depenses' && props.entity !== 'depenses_personnelles') return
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
      if (props.entity === 'depenses_personnelles') form.designation = produit.nom
    }
    const q = toNumber(quantite)
    if (q > 0) form.montant = Math.round(Number(produit.prix) * q * 100) / 100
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
    else if (f.type === 'images') data[f.key] = v ?? []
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

const quick = reactive<{ open: boolean; entity: EntityKey; field: string }>({
  open: false,
  entity: 'articles',
  field: '',
})

function openQuick(f: Field) {
  quick.entity = f.ref!
  quick.field = f.key
  quick.open = true
}

/** L'élément créé est sélectionné dans le champ qui l'a demandé. */
function onQuickSaved(uuid: string) {
  form[quick.field] = uuid
}
</script>

<style scoped>
.form-card {
  margin-top: 16px;
}
.images {
  margin: 0 16px;
}
.footer-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 16px;
}
.missing {
  text-align: center;
  font-size: 12px;
}
</style>
