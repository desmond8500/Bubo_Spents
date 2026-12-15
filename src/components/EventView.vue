<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button @click="emit('close')">Fermer</ion-button>
        </ion-buttons>
        <ion-title>Événement</ion-title>
        <ion-buttons v-if="evenement" slot="end">
          <ion-button @click="emit('edit', evenement)">Modifier</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content v-if="evenement && status" class="with-fab">
      <div class="head">
        <span v-if="evenement.type" class="tag">{{ typeEvenementLabel(evenement.type) }}</span>
        <h1>{{ evenement.nom }}</h1>
        <p class="meta">{{ [periodeLabel(evenement.date, evenement.date_fin), evenement.lieu].filter(Boolean).join(' · ') }}</p>
        <p v-if="evenement.description" class="desc">{{ evenement.description }}</p>
      </div>

      <div class="figures">
        <div>
          <small>Prévu</small>
          <strong>{{ fmt(status.prevu) }}</strong>
        </div>
        <div>
          <small>Payé</small>
          <strong class="paid">{{ fmt(status.paye) }}</strong>
        </div>
        <div>
          <small>Reste à payer</small>
          <strong :class="status.reste > 0 ? 'due' : 'paid'">{{ fmt(status.reste) }}</strong>
        </div>
      </div>
      <div class="bar" role="progressbar" :aria-valuenow="pct(status.paye, status.estime)" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: `${pct(status.paye, status.estime)}%` }" />
      </div>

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
      <p v-if="status.ecart" class="note ecart" :class="status.ecart > 0 ? 'due' : 'paid'">
        Sur les dépenses payées : {{ status.ecart > 0 ? 'dépassement' : 'économie' }} de {{ fmt(Math.abs(status.ecart)) }}
        par rapport au prévu.
      </p>

      <p class="section-title">À payer · {{ prevues.length }}</p>
      <ion-list v-if="prevues.length" inset>
        <ion-item v-for="l in prevues" :key="l.uuid" button :detail="false" @click="editLine(l)">
          <ion-label>
            <h3>{{ l.designation }}</h3>
            <p>{{ [categorie(l), l.note].filter(Boolean).join(' · ') || 'Prévue' }}</p>
          </ion-label>
          <div slot="end" class="line-end">
            <strong>{{ l.montant_prevu != null ? fmt(Number(l.montant_prevu)) : '—' }}</strong>
            <ion-button size="small" fill="outline" @click.stop="markPaid(l)">Payé</ion-button>
          </div>
        </ion-item>
      </ion-list>
      <p v-else class="note">Aucune dépense en attente. Ajoutez ce que vous prévoyez de payer.</p>

      <p class="section-title">Payées · {{ payees.length }}</p>
      <ion-list v-if="payees.length" inset>
        <ion-item-sliding v-for="l in payees" :key="l.uuid">
          <ion-item button :detail="false" @click="editLine(l)">
            <ion-icon slot="start" :icon="checkmarkCircle" color="success" />
            <ion-label>
              <h3>{{ l.designation }}</h3>
              <p>{{ [l.date, modeLabel(l.mode_paiement), categorie(l), ecartLabel(l)].filter(Boolean).join(' · ') }}</p>
            </ion-label>
            <strong slot="end" class="due">{{ fmt(Number(l.montant)) }}</strong>
          </ion-item>
          <ion-item-options side="end">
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

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button color="secondary" aria-label="Ajouter une dépense" @click="newLine()">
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
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonItem, IonLabel, IonIcon,
  IonFab, IonFabButton, IonItemSliding, IonItemOptions, IonItemOption, toastController,
} from '@ionic/vue'
import { addOutline, arrowUndoOutline, checkmarkCircle, trashOutline, walletOutline, warningOutline } from 'ionicons/icons'
import EntityForm from './EntityForm.vue'
import { fmt, modeLabel, periodeLabel, typeEvenementLabel, type Row } from '../services/entities'
import { lookup, remove, restore, update } from '../services/store'
import { eventStatus } from '../services/events'

const props = defineProps<{ evenement: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: []; edit: [row: Row] }>()

const status = computed(() => (props.evenement ? eventStatus(props.evenement) : null))
const prevues = computed(() => status.value?.lines.filter((l) => !l.effectuee) ?? [])
const payees = computed(() => status.value?.lines.filter((l) => l.effectuee) ?? [])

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

async function removeLine(l: Row, ev: Event) {
  closeSliding(ev)
  const snapshot = JSON.parse(JSON.stringify(l))
  await remove('depenses_evenements', l.uuid)
  await undoToast(`« ${snapshot.designation} » supprimée`, () => void restore('depenses_evenements', snapshot))
}
</script>

<style scoped>
.head {
  padding: 12px 20px 0;
}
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
  padding: 16px 16px 8px;
}
.figures div {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border-radius: 16px;
  background: rgba(var(--ion-color-primary-rgb), 0.07);
  min-width: 0;
}
.figures small {
  font-size: 12px;
  color: var(--ion-color-medium);
}
.figures strong {
  font-size: 15px;
  line-height: 1.2;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.paid {
  color: var(--ion-color-success);
}
.due {
  color: var(--ion-color-danger);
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
