<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <app-header :title="isPret ? 'Détail du prêt' : 'Détail de l\'emprunt'">
      <template #start>
        <ion-button aria-label="Fermer" @click="emit('close')">
          <ion-icon slot="icon-only" :icon="chevronBack" />
        </ion-button>
      </template>
      <template v-if="emprunt && editable" #end>
        <ion-button aria-label="Modifier" @click="emit('edit', emprunt)">
          <ion-icon slot="icon-only" :icon="createOutline" />
        </ion-button>
      </template>
    </app-header>

    <ion-content v-if="emprunt && status">
      <!-- Qui, dans quel sens, et ce qui reste. -->
      <div class="bubo-card who">
        <div class="avatar-initials big">{{ initials(title) }}</div>
        <div class="who-text">
          <strong>{{ title }}</strong>
          <span>{{ isPret ? 'On me doit' : 'Je dois' }}<template v-if="names.length"> · {{ emprunt.description }}</template></span>
        </div>
        <strong class="who-amount" :class="status.settled ? 'paid' : isPret ? 'paid' : 'due'">
          {{ status.settled ? 'Soldé' : fmtShort(status.reste) }}
        </strong>
      </div>

      <div class="bubo-card figures">
        <div>
          <ion-icon :icon="layersOutline" />
          <small>Montant initial</small>
          <strong>{{ fmtShort(status.total) }}</strong>
        </div>
        <div>
          <ion-icon class="paid" :icon="arrowDownRight" />
          <small>{{ isPret ? 'Rendu' : 'Remboursé' }}</small>
          <strong class="paid">{{ fmtShort(status.rembourse) }}</strong>
        </div>
        <div>
          <ion-icon :icon="walletOutline" />
          <small>{{ isPret ? 'À recevoir' : 'À rembourser' }}</small>
          <strong :class="isPret ? 'paid' : 'due'">{{ fmtShort(status.reste) }}</strong>
        </div>
      </div>

      <div class="bubo-card progress">
        <div class="progress-head">
          <span>Progression du remboursement</span>
          <strong>{{ pct(status.rembourse, status.total) }} %</strong>
        </div>
        <div class="amber-bar" role="progressbar" :aria-valuenow="pct(status.rembourse, status.total)" aria-valuemin="0" aria-valuemax="100">
          <span :style="{ width: `${pct(status.rembourse, status.total)}%` }" />
        </div>
        <p class="meta">{{ [emprunt.date ? longDate(String(emprunt.date)) : '', modeLabel(emprunt.mode_paiement)].filter(Boolean).join(' · ') }}</p>
        <p v-if="due.text" class="meta" :class="{ late: due.late }">{{ due.text }}</p>
      </div>

      <p class="section-title">{{ isPret ? 'Personnes qui me doivent' : 'Personnes à rembourser' }}</p>
      <ion-list inset>
        <ion-item v-for="(p, i) in status.parts" :key="i">
          <div slot="start" class="avatar">{{ initial(personName(p.personne_uuid)) }}</div>
          <ion-label>
            <h3>{{ personName(p.personne_uuid) }}</h3>
            <p>
              Part {{ fmt(p.montant) }} · {{ isPret ? 'rendu' : 'remboursé' }} {{ fmt(p.rembourse) }}
            </p>
            <div class="bar small"><span :style="{ width: `${pct(p.rembourse, p.montant)}%` }" /></div>
          </ion-label>
          <div slot="end" class="part-end">
            <strong :class="p.reste > 0 ? 'due' : 'paid'">{{ p.reste > 0 ? fmt(p.reste) : 'Soldé' }}</strong>
            <ion-button
              v-if="p.reste > 0 && editable"
              size="small"
              fill="outline"
              @click="newRepayment(p.personne_uuid, p.reste)"
            >{{ isPret ? 'Reçu' : 'Rembourser' }}</ion-button>
          </div>
        </ion-item>
      </ion-list>

      <div v-if="!status.settled && editable" class="ion-padding-horizontal">
        <ion-button expand="block" fill="clear" @click="onSettleAll">
          <ion-icon slot="start" :icon="checkmarkDoneOutline" />
          {{ isPret ? 'Tout a été rendu' : 'Tout rembourser' }} ({{ fmt(status.reste) }})
        </ion-button>
      </div>

      <h2 class="section-title big">Historique des versements</h2>
      <ion-list v-if="repayments.length" inset>
        <ion-item
          v-for="r in repayments"
          :key="r.uuid"
          :button="canEdit('remboursements', r)"
          :detail="false"
          @click="canEdit('remboursements', r) && editRepayment(r)"
        >
          <div slot="start" class="icon-tile green"><ion-icon :icon="downloadOutline" /></div>
          <ion-label>
            <h3>Versement<template v-if="status.parts.length > 1"> · {{ personName(r.personne_uuid || '') }}</template></h3>
            <p>{{ [r.date ? longDate(String(r.date)) : '', modeLabel(r.mode_paiement), r.note].filter(Boolean).join(' · ') }}</p>
          </ion-label>
          <strong slot="end" class="paid">{{ fmt(Number(r.montant)) }}</strong>
          <ion-button
            v-if="canEdit('remboursements', r)"
            slot="end"
            fill="clear"
            color="medium"
            aria-label="Supprimer ce versement"
            @click.stop="removeRepayment(r)"
          >
            <ion-icon slot="icon-only" :icon="trashOutline" />
          </ion-button>
        </ion-item>
      </ion-list>
      <p v-else class="note">
        {{ emprunt.rembourse ? 'Marqué remboursé, sans détail des versements.' : 'Aucun versement pour le moment.' }}
      </p>

      <div v-if="!status.settled && editable" class="actions-bar">
        <ion-button expand="block" @click="addRepayment">
          <ion-icon slot="start" :icon="addOutline" />
          {{ isPret ? 'Ajouter un versement reçu' : 'Ajouter un remboursement' }}
        </ion-button>
      </div>

      <entity-form
        entity="remboursements"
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
  IonModal, IonButton, IonContent, IonList, IonItem, IonLabel, IonIcon, alertController, toastController,
} from '@ionic/vue'
import {
  addOutline, checkmarkDoneOutline, chevronBack, createOutline, downloadOutline, layersOutline, trashOutline, walletOutline,
} from 'ionicons/icons'
import EntityForm from './EntityForm.vue'
import AppHeader from './AppHeader.vue'
import { arrowDownRight } from '../services/icons'
import { fmt, fmtShort, modeLabel, type Row } from '../services/entities'
import { lookup, remove, restore } from '../services/store'
import { canCreate, canEdit } from '../services/permissions'
import { dueLabel, loanStatus, repaymentsOf, sensOf, settleAll } from '../services/loans'

const props = defineProps<{ emprunt: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: []; edit: [row: Row] }>()

const isPret = computed(() => !!props.emprunt && sensOf(props.emprunt) === 'pret')
const editable = computed(() => !!props.emprunt && canEdit('emprunts', props.emprunt) && canCreate('remboursements'))
const due = computed(() => (props.emprunt ? dueLabel(props.emprunt) : { text: '', late: false }))
const status = computed(() => (props.emprunt ? loanStatus(props.emprunt) : null))
const repayments = computed(() => (props.emprunt ? repaymentsOf(props.emprunt.uuid) : []))

const personName = (uuid: string) => (uuid ? lookup('personnes', uuid)?.nom ?? 'Personne supprimée' : 'Sans personne')
const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?'
const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()
}
/** Les personnes de l'emprunt ; à défaut, sa description. */
const names = computed(() => (status.value?.parts ?? []).map((p) => (p.personne_uuid ? personName(p.personne_uuid) : '')).filter(Boolean))
const title = computed(() => names.value.join(', ') || String(props.emprunt?.description ?? ''))
const longDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return y && m && day ? new Date(y, m - 1, day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : d
}
/** Nouveau versement pour la première personne qui doit encore quelque chose, prérempli de son reste. */
function addRepayment() {
  const p = status.value?.parts.find((x) => x.reste > 0)
  if (p) newRepayment(p.personne_uuid, p.reste)
}
const pct = (part: number, total: number) => (total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0)
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// --- Versements
const formOpen = ref(false)
const editing = ref<Row | null>(null)
const defaults = ref<Record<string, any> | undefined>(undefined)

function newRepayment(personne: string, montant: number) {
  editing.value = null
  defaults.value = {
    emprunt_uuid: props.emprunt!.uuid,
    personne_uuid: personne,
    montant,
    mode_paiement: props.emprunt!.mode_paiement ?? '',
  }
  formOpen.value = true
}

function editRepayment(r: Row) {
  editing.value = r
  defaults.value = undefined
  formOpen.value = true
}

async function removeRepayment(r: Row) {
  const snapshot = JSON.parse(JSON.stringify(r))
  await remove('remboursements', r.uuid)
  const toast = await toastController.create({
    message: `Versement de ${fmt(Number(snapshot.montant))} supprimé`,
    duration: 4000,
    position: 'bottom',
    buttons: [{ text: 'Annuler', role: 'cancel', handler: () => void restore('remboursements', snapshot) }],
  })
  await toast.present()
}

async function onSettleAll() {
  const alert = await alertController.create({
    header: isPret.value ? 'Tout a été rendu ?' : 'Tout rembourser ?',
    message: `Un versement daté d'aujourd'hui est enregistré pour chaque personne (${fmt(status.value!.reste)} au total).`,
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Confirmer', role: 'confirm' },
    ],
  })
  await alert.present()
  if ((await alert.onDidDismiss()).role === 'confirm') await settleAll(props.emprunt!, today())
}
</script>

<style scoped>
.who { display: flex; align-items: center; gap: 14px; }
.avatar-initials.big { width: 60px; height: 60px; font-size: 22px; }
.who-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.who-text strong { font-size: 21px; font-weight: 800; }
.who-text span { font-size: 16px; color: var(--ion-color-medium); }
.who-amount { font-size: 24px; font-weight: 800; white-space: nowrap; font-variant-numeric: tabular-nums; }
.figures.bubo-card { display: grid; grid-template-columns: repeat(3, 1fr); padding: 14px 4px; gap: 0; }
.figures.bubo-card div { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 0 6px; background: none; border-radius: 0; text-align: center; }
.figures.bubo-card div + div { border-inline-start: 1px solid var(--ion-border-color); }
.figures ion-icon { font-size: 26px; margin-bottom: 4px; }
.figures.bubo-card small { font-size: 13px; color: var(--ion-text-color); }
.figures.bubo-card strong { font-size: 19px; }
.progress-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; font-size: 16px; }
.progress-head strong { font-size: 22px; font-weight: 800; }
.progress .meta { margin-top: 8px; font-size: 13px; }
.progress .meta.late { color: var(--ion-color-danger); font-weight: 600; }
.section-title.big { margin: 20px 16px 10px; font-size: 21px; font-weight: 800; letter-spacing: -0.01em; text-transform: none; color: var(--ion-text-color); }
.icon-tile.green { width: 40px; height: 40px; font-size: 22px; margin-inline-end: 14px; color: var(--ion-color-success); background: rgba(var(--ion-color-success-rgb), 0.14); }
.head {
  padding: 12px 20px 0;
}
.head h1 {
  margin: 8px 0 4px;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.meta {
  margin: 0;
  color: var(--ion-color-medium);
  font-size: 14px;
}
.tag {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(var(--ion-color-secondary-rgb), 0.25);
}
.tag.pret {
  background: rgba(var(--ion-color-primary-rgb), 0.15);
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
  font-size: 16px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
.bar.small {
  height: 5px;
  margin: 6px 0 0;
  max-width: 180px;
}
.section-title {
  margin: 20px 32px 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ion-color-medium);
}
.avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  background: rgba(var(--ion-color-primary-rgb), 0.12);
  color: var(--ion-color-primary);
}
.part-end {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.part-end ion-button {
  margin: 0;
}
.note {
  margin: 4px 32px 16px;
  font-size: 13px;
  color: var(--ion-color-medium);
}
</style>
