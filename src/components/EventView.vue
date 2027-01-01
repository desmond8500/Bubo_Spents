<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <app-header :title="evenement?.nom ?? 'Événement'" kicker="Événement">
      <template #start>
        <ion-button aria-label="Fermer" @click="emit('close')">
          <ion-icon slot="icon-only" :icon="chevronBack" />
        </ion-button>
      </template>
      <template v-if="evenement" #end>
        <ion-button v-if="!isSharedWithMe(evenement)" aria-label="Partager l'événement" @click="shareOpen = true">
          <ion-icon slot="icon-only" :icon="personAddOutline" />
        </ion-button>
        <ion-button v-if="editable" aria-label="Modifier" @click="emit('edit', evenement)">
          <ion-icon slot="icon-only" :icon="createOutline" />
        </ion-button>
      </template>
    </app-header>

    <ion-content v-if="evenement && status" class="with-fab">
      <div class="head">
        <div class="icon-tile"><ion-icon :icon="calendarNumberOutline" /></div>
        <div>
          <span v-if="evenement.type" class="tag">{{ typeEvenementLabel(evenement.type) }}</span>
          <p class="meta">{{ [periodeLabel(evenement.date, evenement.date_fin), evenement.lieu].filter(Boolean).join(' · ') }}</p>
        </div>
      </div>
      <button v-if="partage && !isSharedWithMe(evenement)" type="button" class="shared" @click="shareOpen = true">
        <ion-icon :icon="peopleOutline" /> {{ partage }}
      </button>
      <p v-else-if="partage" class="shared">
        <ion-icon :icon="peopleOutline" /> {{ partage }}{{ editable ? '' : ' · consultation seule' }}
      </p>
      <p v-if="evenement.description" class="desc">{{ evenement.description }}</p>

      <!-- Budget : part engagée (payé + reste à payer). -->
      <div v-if="status.budget" class="bubo-card budget-card">
        <div class="budget-line">
          <span>Budget : <strong>{{ fmtShort(status.budget) }}</strong></span>
          <span class="pct">{{ pct(status.estime, status.budget) }} %</span>
        </div>
        <div class="amber-bar" :class="{ over: status.estime > status.budget }">
          <span :style="{ width: `${pct(status.estime, status.budget)}%` }" />
        </div>
      </div>

      <div class="figures">
        <div class="bubo-card">
          <ion-icon :icon="walletOutline" />
          <small>Payé</small>
          <strong class="paid">{{ fmtShort(status.paye) }}</strong>
        </div>
        <div class="bubo-card">
          <ion-icon :icon="hourglassOutline" />
          <small>À payer</small>
          <strong :class="status.reste > 0 ? 'due' : 'paid'">{{ fmtShort(status.reste) }}</strong>
        </div>
        <div class="bubo-card">
          <ion-icon :icon="peopleOutline" />
          <small>Participations</small>
          <strong class="dons">{{ fmtShort(status.dons) }}</strong>
        </div>
      </div>
      <p v-if="status.prevu" class="note">Prévu au total : {{ fmt(status.prevu) }}</p>

      <div class="net">
        <ion-icon :icon="layersOutline" />
        <span>{{ status.aMaCharge < 0 ? 'Excédent' : 'Coût net prévu' }}</span>
        <strong>{{ fmtShort(Math.abs(status.aMaCharge)) }}</strong>
      </div>

      <!-- Les participations ne sont pas des dépenses : elles se retirent du coût de l'événement. -->
      <dl v-if="status.participations.length" class="calc" aria-label="Coût net de l'événement">
        <div class="calc-row">
          <dt>Dépenses <small>payé + reste à payer</small></dt>
          <dd>{{ fmt(status.estime) }}</dd>
        </div>
        <div class="calc-row minus">
          <dt>
            − Participations <small>en argent</small>
          </dt>
          <dd>− {{ fmt(status.dons) }}</dd>
        </div>
        <div class="calc-row total">
          <dt>= {{ status.aMaCharge < 0 ? 'Excédent' : 'Coût net' }} <small v-if="status.aMaCharge >= 0">à ma charge</small></dt>
          <dd :class="{ paid: status.aMaCharge < 0 }">{{ fmt(Math.abs(status.aMaCharge)) }}</dd>
        </div>
        <p v-if="status.donsNature" class="calc-note">
          + {{ fmt(status.donsNature) }} reçus en nature (valeur estimée, non déduite)
        </p>
      </dl>

      <div v-if="status.marge !== null" class="budget" :class="status.marge < 0 ? 'over' : 'ok'">
        <ion-icon :icon="status.marge < 0 ? warningOutline : walletOutline" />
        <span v-if="status.marge < 0">
          Dépassement prévu de <strong>{{ fmt(-status.marge) }}</strong> sur le budget de {{ fmt(status.budget) }}
          (coût estimé {{ fmt(status.estime) }}).
        </span>
        <span v-else>
          Budget de {{ fmt(status.budget) }} : il reste <strong>{{ fmt(status.marge) }}</strong> après les dépenses prévues
          et payées ({{ pct(status.estime, status.budget) }} % engagé).
        </span>
      </div>
      <p v-if="status.ecart" class="note ecart" :class="status.ecart > 0 ? 'overrun' : 'paid'">
        Sur les dépenses payées : {{ status.ecart > 0 ? 'dépassement' : 'économie' }} de {{ fmt(Math.abs(status.ecart)) }}
        par rapport au prévu.
      </p>

      <event-donut :status="status" :shared="!!partage" />

      <ion-segment class="tabs" scrollable :value="tab" @ion-change="setTab($event.detail.value)">
        <ion-segment-button value="depenses"><ion-label>Dépenses · {{ status.count }}</ion-label></ion-segment-button>
        <ion-segment-button value="dons"><ion-label>Participations · {{ status.participations.length }}</ion-label></ion-segment-button>
        <ion-segment-button value="a_faire">
          <ion-label>À faire · {{ aFaire.length ? `${faites(aFaire)}/${aFaire.length}` : 0 }}</ion-label>
        </ion-segment-button>
        <ion-segment-button value="a_ameliorer"><ion-label>À améliorer · {{ aAmeliorer.length }}</ion-label></ion-segment-button>
      </ion-segment>

      <!-- Listes de l'événement : tâches à faire, points à améliorer (notés pendant ou après). -->
      <template v-if="tab === 'a_faire' || tab === 'a_ameliorer'">
        <p class="note list-intro">
          <template v-if="tab === 'a_faire'">Ce qu'il reste à organiser : cochez au fur et à mesure.</template>
          <template v-else>Ce qui pourrait mieux se passer la prochaine fois. Ces points sont repris si vous dupliquez l'événement.</template>
        </p>
        <form v-if="editable" class="quick-add" @submit.prevent="addTask">
          <input
            v-model="newTask"
            type="text"
            enterkeyhint="done"
            maxlength="255"
            :placeholder="tab === 'a_faire' ? 'Ajouter une tâche…' : 'Noter un point à améliorer…'"
            :aria-label="tab === 'a_faire' ? 'Nouvelle tâche' : 'Nouveau point à améliorer'"
          />
          <ion-button type="submit" shape="round" size="small" :disabled="!newTask.trim()" aria-label="Ajouter">
            <ion-icon slot="icon-only" :icon="addOutline" />
          </ion-button>
        </form>

        <div v-if="tab === 'a_faire' && aFaire.length" class="progress">
          <span>{{ faites(aFaire) }} sur {{ aFaire.length }} faite{{ faites(aFaire) > 1 ? 's' : '' }}</span>
          <div class="amber-bar"><span :style="{ width: `${pct(faites(aFaire), aFaire.length)}%` }" /></div>
        </div>

        <ion-list v-if="currentTasks.length" inset>
          <ion-item-sliding :disabled="!editable" v-for="t in currentTasks" :key="t.uuid">
            <ion-item button :detail="false" @click="editTask(t)">
              <ion-checkbox
                slot="start"
                :checked="!!t.faite"
                :disabled="!editable"
                :aria-label="t.faite ? `Décocher ${t.titre}` : `Cocher ${t.titre}`"
                @click.stop
                @ion-change="toggleTask(t, $event.detail.checked)"
              />
              <ion-label :class="{ done: t.faite }">
                <h3>{{ t.titre }}</h3>
                <p v-if="t.echeance || t.note">
                  <span v-if="t.echeance && tab === 'a_faire'" :class="{ late: !t.faite && t.echeance < today() }">
                    {{ !t.faite && t.echeance < today() ? 'En retard · ' : 'Pour le ' }}{{ dateCourte(t.echeance) }}
                  </span>
                  <template v-if="t.echeance && t.note && tab === 'a_faire'"> · </template>
                  <span v-if="t.note">{{ t.note }}</span>
                </p>
              </ion-label>
            </ion-item>
            <ion-item-options side="end">
              <ion-item-option color="danger" @click="removeTask(t, $event)">
                <ion-icon slot="icon-only" :icon="trashOutline" />
              </ion-item-option>
            </ion-item-options>
          </ion-item-sliding>
        </ion-list>
        <p v-else class="note">
          {{ tab === 'a_faire' ? 'Aucune tâche pour le moment.' : 'Aucun point noté pour le moment.' }}
        </p>
      </template>

      <template v-else-if="tab === 'depenses'">
      <p class="section-title">À payer · {{ prevues.length }}</p>
      <ion-list v-if="prevues.length" inset>
        <ion-item-sliding :disabled="!editable" v-for="l in prevues" :key="l.uuid">
          <ion-item button :detail="false" @click="editLine(l)">
            <ion-label>
              <h3>{{ l.designation }}</h3>
              <p>{{ [categorie(l), l.note].filter(Boolean).join(' · ') || 'Prévue' }}</p>
            </ion-label>
            <div slot="end" class="line-end">
              <strong>{{ l.montant_prevu != null ? fmt(Number(l.montant_prevu)) : '—' }}</strong>
              <ion-button v-if="editable" size="small" fill="outline" @click.stop="markPaid(l)">Payé</ion-button>
            </div>
          </ion-item>
          <ion-item-options side="end">
            <ion-item-option color="secondary" @click="moveLine(l, $event)">
              <ion-icon slot="top" :icon="swapHorizontalOutline" />
              Déplacer
            </ion-item-option>
            <ion-item-option color="danger" @click="removeLine(l, $event)">
              <ion-icon slot="icon-only" :icon="trashOutline" />
            </ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>
      <p v-else class="note">Aucune dépense en attente. Ajoutez ce que vous prévoyez de payer.</p>

      <p class="section-title">Payées · {{ payees.length }}</p>
      <ion-list v-if="payees.length" inset>
        <ion-item-sliding :disabled="!editable" v-for="l in payees" :key="l.uuid">
          <ion-item button :detail="false" @click="editLine(l)">
            <ion-icon slot="start" :icon="checkmarkCircle" color="success" />
            <ion-label>
              <h3>{{ l.designation }}</h3>
              <p>{{ [periodeLabel(l.date), modeLabel(l.mode_paiement), categorie(l), ecartLabel(l)].filter(Boolean).join(' · ') }}</p>
            </ion-label>
            <strong slot="end" class="due">{{ fmt(Number(l.montant)) }}</strong>
          </ion-item>
          <ion-item-options side="end">
            <ion-item-option color="secondary" @click="moveLine(l, $event)">
              <ion-icon slot="top" :icon="swapHorizontalOutline" />
              Déplacer
            </ion-item-option>
            <ion-item-option color="medium" @click="unpay(l, $event)">
              <ion-icon slot="top" :icon="arrowUndoOutline" />
              Pas payée
            </ion-item-option>
            <ion-item-option color="danger" @click="removeLine(l, $event)">
              <ion-icon slot="icon-only" :icon="trashOutline" />
            </ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>
      <p v-else class="note">Rien n'a encore été payé.</p>
      </template>

      <template v-else>
        <ion-list v-if="status.participations.length" inset>
          <ion-item-sliding :disabled="!editable" v-for="p in status.participations" :key="p.uuid">
            <ion-item button :detail="false" @click="editGift(p)">
              <div slot="start" class="avatar" :class="{ nature: p.nature === 'nature' }">
                <ion-icon v-if="p.nature === 'nature'" :icon="giftOutline" />
                <span v-else>{{ initial(giftName(p)) }}</span>
              </div>
              <ion-label>
                <h3>{{ giftName(p) }}</h3>
                <p>
                  {{ [p.nature === 'nature' ? p.description || 'En nature' : modeLabel(p.mode_paiement), periodeLabel(p.date), p.note]
                    .filter(Boolean).join(' · ') }}
                </p>
              </ion-label>
              <strong slot="end" class="paid">{{ fmt(Number(p.montant)) }}</strong>
            </ion-item>
            <ion-item-options side="end">
              <ion-item-option color="danger" @click="removeGift(p, $event)">
                <ion-icon slot="icon-only" :icon="trashOutline" />
              </ion-item-option>
            </ion-item-options>
          </ion-item-sliding>
        </ion-list>
        <p v-else class="note">
          Notez ici les participations reçues pour l'événement, en argent ou en nature, et de qui elles viennent.
        </p>
      </template>

      <ion-fab v-if="editable" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button
          color="secondary"
          :aria-label="fabLabel"
          @click="onFab"
        >
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>

      <entity-form
        entity="depenses_evenements"
        :is-open="formOpen"
        :row="editing"
        :defaults="defaults"
        @close="formOpen = false"
      />
      <entity-form
        entity="taches_evenements"
        :is-open="taskOpen"
        :row="taskEditing"
        :defaults="taskDefaults"
        @close="taskOpen = false"
      />
      <entity-form
        entity="participations_evenements"
        :is-open="giftOpen"
        :row="giftEditing"
        :defaults="giftDefaults"
        @close="giftOpen = false"
      />
      <event-share :evenement="evenement" :is-open="shareOpen" @close="shareOpen = false" />
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  IonModal, IonButton, IonContent, IonList, IonItem, IonLabel, IonIcon,
  IonFab, IonFabButton, IonItemSliding, IonItemOptions, IonItemOption, IonSegment, IonSegmentButton, IonCheckbox,
  toastController,
} from '@ionic/vue'
import {
  addOutline, arrowUndoOutline, calendarNumberOutline, checkmarkCircle, chevronBack, createOutline, giftOutline,
  hourglassOutline, layersOutline, peopleOutline, personAddOutline, swapHorizontalOutline, trashOutline, walletOutline, warningOutline,
} from 'ionicons/icons'
import EntityForm from './EntityForm.vue'
import AppHeader from './AppHeader.vue'
import EventDonut from './EventDonut.vue'
import EventShare from './EventShare.vue'
import { fmt, fmtShort, modeLabel, periodeLabel, typeEvenementLabel, type Row } from '../services/entities'
import { add, lookup, remove, restore, update } from '../services/store'
import { eventStatus, tasksOf } from '../services/events'
import { chooseTransfer } from '../services/transfer'
import { canEdit } from '../services/permissions'
import { isSharedWithMe, shareLabel } from '../services/sharing'

const props = defineProps<{ evenement: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: []; edit: [row: Row] }>()

/** Événement reçu en consultation : aucune action de modification n'est proposée. */
const editable = computed(() => !!props.evenement && canEdit('evenements', props.evenement))
const partage = computed(() => (props.evenement ? shareLabel(props.evenement) : ''))
const shareOpen = ref(false)

const status = computed(() => (props.evenement ? eventStatus(props.evenement) : null))
const prevues = computed(() => status.value?.lines.filter((l) => !l.effectuee) ?? [])
const payees = computed(() => status.value?.lines.filter((l) => l.effectuee) ?? [])

/** Onglet de la fiche : dépenses, participations, à faire, à améliorer (on revient aux dépenses à chaque ouverture). */
type Tab = 'depenses' | 'dons' | 'a_faire' | 'a_ameliorer'
const TABS: Tab[] = ['depenses', 'dons', 'a_faire', 'a_ameliorer']
const tab = ref<Tab>('depenses')
watch(() => props.isOpen, (open) => open && (tab.value = 'depenses'))
function setTab(value: unknown) {
  tab.value = TABS.includes(value as Tab) ? (value as Tab) : 'depenses'
}

const fabLabel = computed(() =>
  ({ depenses: 'Ajouter une dépense', dons: 'Ajouter une participation', a_faire: 'Ajouter une tâche', a_ameliorer: 'Ajouter un point à améliorer' })[tab.value],
)
function onFab() {
  if (tab.value === 'dons') newGift()
  else if (tab.value === 'depenses') newLine()
  else newTaskForm()
}

// --- Listes : à faire, à améliorer
const aFaire = computed(() => (props.evenement ? tasksOf(props.evenement.uuid, 'a_faire') : []))
const aAmeliorer = computed(() => (props.evenement ? tasksOf(props.evenement.uuid, 'a_ameliorer') : []))
const currentTasks = computed(() => (tab.value === 'a_ameliorer' ? aAmeliorer.value : aFaire.value))
const faites = (list: Row[]) => list.filter((t) => t.faite).length
const dateCourte = (iso: string) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return y ? new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : iso
}

const newTask = ref('')
async function addTask() {
  const titre = newTask.value.trim()
  if (!titre || !props.evenement) return
  await add('taches_evenements', { evenement_uuid: props.evenement.uuid, liste: tab.value, titre, faite: false, echeance: null, note: null })
  newTask.value = ''
}

async function toggleTask(t: Row, checked: boolean) {
  if (!!t.faite === checked) return
  await update('taches_evenements', t.uuid, { faite: checked })
}

const taskOpen = ref(false)
const taskEditing = ref<Row | null>(null)
const taskDefaults = ref<Record<string, any> | undefined>(undefined)
function newTaskForm() {
  taskEditing.value = null
  taskDefaults.value = { evenement_uuid: props.evenement!.uuid, liste: tab.value, faite: false }
  taskOpen.value = true
}
function editTask(t: Row) {
  if (!editable.value) return
  taskEditing.value = t
  taskDefaults.value = undefined
  taskOpen.value = true
}
async function removeTask(t: Row, ev: Event) {
  closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(t))
  await remove('taches_evenements', t.uuid)
  await undoToast(`« ${snapshot.titre} » supprimé${snapshot.liste === 'a_ameliorer' ? '' : 'e'}`, () => void restore('taches_evenements', snapshot))
}

const categorie = (l: Row) => lookup('categories', l.categorie_uuid)?.nom ?? ''
const pct = (part: number, total: number) => (total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0)
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** « prévu 50 000 (+5 000) » sur une ligne payée qui avait une estimation différente. */
function ecartLabel(l: Row) {
  if (l.montant_prevu == null || l.montant_prevu === '') return ''
  const diff = Number(l.montant) - Number(l.montant_prevu)
  if (!diff) return 'comme prévu'
  return `prévu ${fmt(Number(l.montant_prevu))} (${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))})`
}

// --- Formulaire d'une dépense
const formOpen = ref(false)
const editing = ref<Row | null>(null)
const defaults = ref<Record<string, any> | undefined>(undefined)

function newLine() {
  editing.value = null
  defaults.value = { evenement_uuid: props.evenement!.uuid, effectuee: false }
  formOpen.value = true
}

function editLine(l: Row) {
  if (!editable.value) return
  editing.value = l
  defaults.value = undefined
  formOpen.value = true
}

const closeSliding = (ev: Event) =>
  ((ev.target as HTMLElement | null)?.closest('ion-item-sliding') as (HTMLElement & { close?: () => void }) | null)?.close?.()

async function undoToast(message: string, undo: () => void) {
  const toast = await toastController.create({
    message,
    duration: 4000,
    position: 'bottom',
    buttons: [{ text: 'Annuler', role: 'cancel', handler: undo }],
  })
  await toast.present()
}

/** « Payé » : une estimation connue est reprise telle quelle (annulable) ; sinon le formulaire s'ouvre pour saisir le montant. */
async function markPaid(l: Row) {
  if (l.montant_prevu == null || l.montant_prevu === '') {
    editing.value = l
    defaults.value = undefined
    formOpen.value = true
    return
  }
  const before = { effectuee: false, montant: l.montant ?? null, date: l.date ?? null, mode_paiement: l.mode_paiement ?? null }
  await update('depenses_evenements', l.uuid, { effectuee: true, montant: Number(l.montant_prevu), date: today() })
  await undoToast(`« ${l.designation} » payée (${fmt(Number(l.montant_prevu))})`, () =>
    void update('depenses_evenements', l.uuid, before),
  )
}

async function unpay(l: Row, ev: Event) {
  closeSliding(ev)
  const before = { effectuee: true, montant: l.montant, date: l.date, mode_paiement: l.mode_paiement ?? null }
  await update('depenses_evenements', l.uuid, {
    effectuee: false,
    // Sans estimation, le montant payé devient la prévision pour ne pas la perdre.
    montant_prevu: l.montant_prevu ?? l.montant,
    montant: null,
    date: null,
    mode_paiement: null,
  })
  await undoToast(`« ${l.designation} » repassée en prévision`, () => void update('depenses_evenements', l.uuid, before))
}

// --- Participations (dons reçus)
const giftOpen = ref(false)
const giftEditing = ref<Row | null>(null)
const giftDefaults = ref<Record<string, any> | undefined>(undefined)
const giftName = (p: Row) => lookup('personnes', p.personne_uuid)?.nom ?? (p.personne_uuid ? p.personne_nom ?? 'Personne supprimée' : 'Anonyme')
const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?'

function newGift() {
  giftEditing.value = null
  giftDefaults.value = { evenement_uuid: props.evenement!.uuid }
  giftOpen.value = true
}

function editGift(p: Row) {
  if (!editable.value) return
  giftEditing.value = p
  giftDefaults.value = undefined
  giftOpen.value = true
}

async function removeGift(p: Row, ev: Event) {
  closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(p))
  await remove('participations_evenements', p.uuid)
  await undoToast(`Participation de ${fmt(Number(snapshot.montant))} supprimée`, () => void restore('participations_evenements', snapshot))
}

/** Vers les dépenses générales, perso ou un autre événement (seulement un autre événement si elle n'est pas payée). */
async function moveLine(l: Row, ev: Event) {
  closeSliding(ev)
  await chooseTransfer('depenses_evenements', l)
}

async function removeLine(l: Row, ev: Event) {
  closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(l))
  await remove('depenses_evenements', l.uuid)
  await undoToast(`« ${snapshot.designation} » supprimée`, () => void restore('depenses_evenements', snapshot))
}
</script>

<style scoped>
.shared {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0 16px 12px;
  padding: 6px 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(var(--ion-color-primary-rgb), 0.1);
  color: var(--ion-text-color);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
}
button.shared { cursor: pointer; }
.shared ion-icon { font-size: 18px; color: var(--ion-color-primary); }
.list-intro { margin-top: 4px; }
.quick-add {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 16px 12px;
  padding: 4px 4px 4px 16px;
  border: 1px solid var(--ion-border-color);
  border-radius: 999px;
  background: var(--bubo-surface);
}
.quick-add:focus-within { border-color: var(--ion-color-primary); }
.quick-add input {
  flex: 1;
  min-width: 0;
  height: 40px;
  border: 0;
  outline: 0;
  background: transparent;
  font: inherit;
  font-size: 16px;
  color: var(--ion-text-color);
}
.quick-add ion-button { margin: 0; }
.progress { display: grid; gap: 6px; margin: 0 16px 4px; font-size: 14px; color: var(--ion-color-medium); }
ion-checkbox { margin-inline-end: 14px; --size: 22px; --border-radius: 6px; }
ion-label.done h3 { text-decoration: line-through; color: var(--ion-color-medium); }
.late { color: var(--ion-color-danger); font-weight: 600; }
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 16px 12px;
}
.head .icon-tile { width: 52px; height: 52px; font-size: 28px; }
.head .meta { margin-top: 4px; }
.budget-card .budget-line { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; font-size: 19px; font-weight: 600; }
.budget-card strong { color: var(--ion-color-primary); font-weight: 800; }
.budget-card .pct { font-size: 17px; }
.net {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 16px 12px;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--bubo-total-bg);
  font-size: 18px;
  font-weight: 700;
}
.net ion-icon { font-size: 24px; }
.net span { flex: 1; }
.net strong { font-size: 24px; font-weight: 800; color: var(--ion-color-secondary-shade); white-space: nowrap; }
.dons { color: var(--ion-color-primary); }
.head h1 {
  margin: 8px 0 4px;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.meta,
.desc {
  margin: 0;
  color: var(--ion-color-medium);
  font-size: 14px;
}
.desc {
  margin-top: 6px;
  white-space: pre-line;
}
.tag {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(var(--ion-color-secondary-rgb), 0.25);
}
.figures {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin: 0 16px 8px;
}
.figures .bubo-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0;
  padding: 10px 4px;
  min-width: 0;
  text-align: center;
}
.figures ion-icon { font-size: 26px; margin-bottom: 4px; }
.figures small {
  font-size: 13px;
  color: var(--ion-text-color);
}
.figures strong {
  font-size: 16px;
  white-space: nowrap;
  line-height: 1.2;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.calc {
  margin: 14px 16px 0;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(var(--ion-color-primary-rgb), 0.07);
}
.calc-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 5px 0;
}
.calc-row dt {
  font-size: 14px;
}
.calc-row dt small {
  margin-left: 4px;
  font-size: 11px;
  color: var(--ion-color-medium);
}
.calc-row dd {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.calc-row.minus dt,
.calc-row.minus dd {
  color: var(--ion-color-success-shade);
}
.calc-row.total {
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid rgba(var(--ion-color-medium-rgb), 0.3);
}
.calc-row.total dt {
  font-weight: 800;
}
.calc-row.total dd {
  font-size: 18px;
  font-weight: 800;
}
.calc-note {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--ion-color-medium);
}
.tabs {
  width: auto;
  margin: 18px 16px 0;
}
.avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  background: rgba(var(--ion-color-success-rgb), 0.14);
  color: var(--ion-color-success);
}
.avatar.nature {
  font-size: 18px;
  background: rgba(var(--ion-color-secondary-rgb), 0.2);
  color: var(--ion-color-secondary-shade);
}
.paid {
  color: var(--ion-color-success);
}
.due {
  color: var(--ion-text-color);
}
/* Payé plus que prévu : un vrai dépassement. */
.note.overrun {
  color: var(--ion-color-danger);
}
.note.paid {
  color: var(--ion-color-success);
}
.bar {
  height: 8px;
  margin: 0 16px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(var(--ion-color-medium-rgb), 0.2);
}
.bar span {
  display: block;
  height: 100%;
  background: var(--ion-color-success);
  border-radius: inherit;
}
.budget {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 14px 16px 0;
  padding: 10px 12px;
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.4;
}
.budget ion-icon {
  flex: 0 0 auto;
  font-size: 20px;
  margin-top: 1px;
}
.budget.ok {
  background: rgba(var(--ion-color-success-rgb), 0.1);
}
.budget.ok ion-icon {
  color: var(--ion-color-success);
}
.budget.over {
  background: rgba(var(--ion-color-danger-rgb), 0.1);
}
.budget.over ion-icon {
  color: var(--ion-color-danger);
}
.section-title {
  margin: 20px 32px 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ion-color-medium);
}
.line-end {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.line-end ion-button {
  margin: 0;
}
ion-item strong {
  font-variant-numeric: tabular-nums;
}
.note {
  margin: 4px 32px 16px;
  font-size: 13px;
  color: var(--ion-color-medium);
}
.note.ecart {
  margin-top: 10px;
}
</style>
