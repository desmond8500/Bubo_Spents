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
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <p class="section-title">Personnes qui ont accès · {{ shares.length }}</p>
      <ion-list v-if="shares.length" inset>
        <ion-item v-for="p in shares" :key="p.id" lines="full">
          <ion-label>
            <h3>{{ p.name }}</h3>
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

      <p class="section-title">Partager avec</p>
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
      <ion-searchbar
        v-if="others.length > 8"
        :value="query"
        placeholder="Rechercher une personne…"
        @ion-input="query = $event.detail.value ?? ''"
      />
      <div v-if="loading" class="loading"><ion-spinner name="crescent" aria-label="Chargement des personnes" /></div>
      <div v-else-if="loadError" class="note">
        <p>{{ loadError }}</p>
        <ion-button size="small" fill="outline" @click="load">Réessayer</ion-button>
      </div>
      <ion-list v-else-if="shown.length" inset>
        <ion-item v-for="u in shown" :key="u.id" lines="full">
          <div slot="start" class="avatar-initials">{{ initials(u.name) }}</div>
          <ion-label>
            <h3>{{ u.name }}</h3>
            <p v-if="u.indice">{{ u.indice }}</p>
          </ion-label>
          <ion-button slot="end" size="small" :disabled="busy" :aria-label="`Partager avec ${u.name}`" @click="invite(u)">
            <ion-icon slot="start" :icon="personAddOutline" />
            Partager
          </ion-button>
        </ion-item>
      </ion-list>
      <p v-else class="note">
        {{ query.trim() ? `Aucun résultat pour « ${query.trim()} ».` : comptes.length ? 'Tout le monde a déjà accès.' : "Personne d'autre n'a encore de compte dans l'application." }}
      </p>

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
  IonModal, IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList, IonSearchbar, IonSelect, IonSelectOption, IonSpinner,
  toastController,
} from '@ionic/vue'
import { chevronBack, personAddOutline, personRemoveOutline } from 'ionicons/icons'
import AppHeader from './AppHeader.vue'
import { normalizeText } from '../services/csv'
import type { Row } from '../services/entities'
import { DROITS, fetchComptes, shareError, shareEvent, sharesOf, unshareEvent, type Compte, type Droit, type Partage } from '../services/sharing'

const props = defineProps<{ evenement: Row | null; isOpen: boolean }>()
const emit = defineEmits<{ close: [] }>()

const shares = computed(() => (props.evenement ? sharesOf(props.evenement) : []))
const droit = ref<Droit>('lecture')
const busy = ref(false)
const error = ref('')

// --- Comptes de l'application, sauf ceux qui ont déjà accès
const comptes = ref<Compte[]>([])
const loading = ref(false)
const loadError = ref('')
const query = ref('')
const others = computed(() => comptes.value.filter((u) => !shares.value.some((p) => p.id === u.id)))
const shown = computed(() => {
  const q = normalizeText(query.value)
  return q ? others.value.filter((u) => normalizeText(u.name).includes(q)) : others.value
})
const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[words.length - 1][0] : words[0]?.[1] ?? '')).toUpperCase()
}

async function load() {
  loading.value = !comptes.value.length
  loadError.value = ''
  try {
    comptes.value = await fetchComptes()
  } catch (e) {
    loadError.value = shareError(e)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.isOpen,
  (open) => {
    if (!open) return
    query.value = ''
    droit.value = 'lecture'
    error.value = ''
    void load()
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

const invite = (u: Compte) =>
  run(() => shareEvent(props.evenement!.uuid, u.id, droit.value), `Événement partagé avec ${u.name}`)

function changeDroit(p: Partage, value: Droit) {
  if (value !== p.droit) void run(() => shareEvent(props.evenement!.uuid, p.id, value), `Droit de ${p.name} modifié`)
}

const withdraw = (p: Partage) => run(() => unshareEvent(props.evenement!.uuid, p.id), `${p.name} n'a plus accès`)
</script>

<style scoped>
.droits { display: grid; margin: 0 16px 12px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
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
.loading { display: grid; place-items: center; padding: 24px; }
.avatar-initials { margin-inline-end: 14px; }
.error { margin: 12px 32px 0; color: var(--ion-color-danger); font-size: 14px; }
.section-title {
  margin: 20px 32px 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ion-color-medium);
}
.note { margin: 4px 32px 16px; font-size: 13px; color: var(--ion-color-medium); }
ion-select { max-width: 130px; font-size: 14px; }
</style>
