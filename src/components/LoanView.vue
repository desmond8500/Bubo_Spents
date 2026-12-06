<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button @click="emit('close')">Fermer</ion-button>
        </ion-buttons>
        <ion-title>{{ isPret ? 'Prêt' : 'Emprunt' }}</ion-title>
        <ion-buttons v-if="emprunt && editable" slot="end">
          <ion-button @click="emit('edit', emprunt)">Modifier</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content v-if="emprunt && status">
      <div class="head">
        <span class="tag" :class="{ pret: isPret }">{{ isPret ? 'Je prête' : 'On me prête' }}</span>
        <h1>{{ emprunt.description }}</h1>
        <p class="meta">{{ [emprunt.date, modeLabel(emprunt.mode_paiement)].filter(Boolean).join(' · ') }}</p>
      </div>

      <div class="figures">
        <div>
          <small>Montant</small>
          <strong>{{ fmt(status.total) }}</strong>
        </div>
        <div>
          <small>{{ isPret ? 'Rendu' : 'Remboursé' }}</small>
          <strong class="paid">{{ fmt(status.rembourse) }}</strong>
        </div>
        <div>
          <small>{{ isPret ? 'On me doit' : 'Je dois' }}</small>
          <strong :class="status.settled ? 'paid' : 'due'">{{ status.settled ? 'Soldé' : fmt(status.reste) }}</strong>
        </div>
      </div>
      <div class="bar" role="progressbar" :aria-valuenow="pct(status.rembourse, status.total)" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: `${pct(status.rembourse, status.total)}%` }" />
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

      <p class="section-title">Versements</p>
      <ion-list v-if="repayments.length" inset>
        <ion-item
          v-for="r in repayments"
          :key="r.uuid"
          :button="canEdit('remboursements', r)"
          :detail="false"
          @click="canEdit('remboursements', r) && editRepayment(r)"
        >
          <ion-label>
            <h3>{{ personName(r.personne_uuid || '') }}</h3>
            <p>{{ [r.date, modeLabel(r.mode_paiement), r.note].filter(Boolean).join(' · ') }}</p>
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
  IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonItem, IonLabel, IonIcon,
  alertController, toastController,
} from '@ionic/vue'
import { checkmarkDoneOutline, trashOutline } from 'ionicons/icons'
import EntityForm from './EntityForm.vue'
import { fmt, modeLabel, type Row } from '../services/entities'
import { lookup, remove, restore } from '../services/store'
import { canCreate, canEdit } from '../services/permissions'
import { loanStatus, repaymentsOf, sensOf, settleAll } from '../services/loans'

const props = defineProps<{ emprunt: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: []; edit: [row: Row] }>()

const isPret = computed(() => !!props.emprunt && sensOf(props.emprunt) === 'pret')
const editable = computed(() => !!props.emprunt && canEdit('emprunts', props.emprunt) && canCreate('remboursements'))
const status = computed(() => (props.emprunt ? loanStatus(props.emprunt) : null))
const repayments = computed(() => (props.emprunt ? repaymentsOf(props.emprunt.uuid) : []))

const personName = (uuid: string) => (uuid ? lookup('personnes', uuid)?.nom ?? 'Personne supprimée' : 'Sans personne')
const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?'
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
