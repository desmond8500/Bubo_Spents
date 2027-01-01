<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')">
    <app-header title="Partager" :kicker="evenement?.nom">
      <template #start>
        <ion-button aria-label="Fermer" @click="emit('close')">
          <ion-icon slot="icon-only" :icon="chevronBack" />
        </ion-button>
      </template>
    </app-header>

    <ion-content v-if="evenement">
      <form class="bubo-card invite" @submit.prevent="invite">
        <label for="share-email">E-mail du compte Bubo Spents</label>
        <input
          id="share-email"
          v-model="email"
          type="email"
          inputmode="email"
          autocomplete="off"
          autocapitalize="none"
          placeholder="prenom@exemple.com"
          enterkeyhint="send"
        />
        <div class="droits" role="radiogroup" aria-label="Droit accordé">
          <button
            v-for="d in DROITS"
            :key="d.value"
            type="button"
            role="radio"
            :aria-checked="droit === d.value"
            :class="{ on: droit === d.value }"
            @click="droit = d.value"
          >
            <strong>{{ d.label }}</strong>
            <small>{{ d.hint }}</small>
          </button>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <ion-button type="submit" expand="block" shape="round" :disabled="busy || !email.trim()">
          <ion-spinner v-if="busy" slot="start" name="crescent" />
          <ion-icon v-else slot="start" :icon="personAddOutline" />
          Partager
        </ion-button>
      </form>

      <p class="section-title">Personnes qui ont accès · {{ shares.length }}</p>
      <ion-list v-if="shares.length" inset>
        <ion-item v-for="p in shares" :key="p.id" lines="full">
          <ion-label>
            <h3>{{ p.name }}</h3>
            <p>{{ p.email }}</p>
          </ion-label>
          <ion-select
            slot="end"
            interface="popover"
            :aria-label="`Droit de ${p.name}`"
            :value="p.droit"
            :disabled="busy"
            @ion-change="changeDroit(p, $event.detail.value)"
          >
            <ion-select-option v-for="d in DROITS" :key="d.value" :value="d.value">{{ d.label }}</ion-select-option>
          </ion-select>
          <ion-button
            slot="end"
            fill="clear"
            color="danger"
            :disabled="busy"
            :aria-label="`Retirer l'accès de ${p.name}`"
            @click="withdraw(p)"
          >
            <ion-icon slot="icon-only" :icon="personRemoveOutline" />
          </ion-button>
        </ion-item>
      </ion-list>
      <p v-else class="note">Vous êtes la seule personne à voir cet événement.</p>

      <p class="note">
        Le partage comprend les dépenses, les participations (avec le nom des donateurs) et les listes. Les changements de
        chacun apparaissent chez l'autre après une synchronisation.
      </p>
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  IonModal, IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList, IonSelect, IonSelectOption, IonSpinner,
  toastController,
} from '@ionic/vue'
import { chevronBack, personAddOutline, personRemoveOutline } from 'ionicons/icons'
import AppHeader from './AppHeader.vue'
import type { Row } from '../services/entities'
import { DROITS, shareError, shareEvent, sharesOf, unshareEvent, type Droit, type Partage } from '../services/sharing'

const props = defineProps<{ evenement: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: [] }>()

const shares = computed(() => (props.evenement ? sharesOf(props.evenement) : []))
const email = ref('')
const droit = ref<Droit>('lecture')
const busy = ref(false)
const error = ref('')

watch(
  () => props.isOpen,
  (open) => {
    if (!open) return
    email.value = ''
    droit.value = 'lecture'
    error.value = ''
  },
)

async function run(action: () => Promise<void>, message: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
    const toast = await toastController.create({ message, duration: 2500, position: 'bottom' })
    await toast.present()
  } catch (e) {
    error.value = shareError(e)
  } finally {
    busy.value = false
  }
}

const invite = () =>
  run(async () => {
    await shareEvent(props.evenement!.uuid, email.value, droit.value)
    email.value = ''
  }, 'Événement partagé')

function changeDroit(p: Partage, value: Droit) {
  if (value !== p.droit) void run(() => shareEvent(props.evenement!.uuid, p.email, value), `Droit de ${p.name} modifié`)
}

const withdraw = (p: Partage) => run(() => unshareEvent(props.evenement!.uuid, p.id), `${p.name} n'a plus accès`)
</script>

<style scoped>
.invite { display: grid; gap: 12px; }
.invite label { font-weight: 700; }
.invite input {
  width: 100%;
  height: 48px;
  padding: 0 14px;
  border: 1px solid var(--ion-border-color);
  border-radius: 12px;
  background: transparent;
  color: var(--ion-text-color);
  font: inherit;
  font-size: 16px;
}
.invite input:focus-visible { outline: 2px solid var(--ion-color-primary); outline-offset: 1px; }
.droits { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.droits button {
  display: grid;
  align-content: start;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--ion-border-color);
  border-radius: 12px;
  background: transparent;
  color: var(--ion-text-color);
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.droits button.on { border-color: var(--ion-color-primary); background: rgba(var(--ion-color-primary-rgb), 0.1); }
.droits small { color: var(--ion-color-medium); font-size: 13px; }
.error { margin: 0; color: var(--ion-color-danger); font-size: 14px; }
.section-title {
  margin: 20px 32px 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ion-color-medium);
}
.note { margin: 4px 32px 16px; font-size: 13px; color: var(--ion-color-medium); }
ion-label p { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
ion-select { max-width: 130px; font-size: 14px; }
</style>
