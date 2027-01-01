<template>
  <ion-modal :is-open="isOpen" @didDismiss="emit('close')" @willPresent="onOpen">
    <ion-header>
      <ion-toolbar>
        <ion-title>Fusionner</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="emit('close')">Fermer</ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          :value="query"
          placeholder="Ajouter un élément à fusionner"
          :debounce="120"
          @ion-input="query = String($event.detail.value ?? '')"
        />
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <!-- Recherche : on coche les éléments à fusionner -->
      <ion-list v-if="query.trim()" inset>
        <ion-item v-for="r in results" :key="r.uuid" button :detail="false" @click="toggle(r)">
          <ion-label>
            <h3>{{ label(r) }}</h3>
            <p>{{ sub(r) }}</p>
          </ion-label>
          <ion-icon slot="end" :icon="isSelected(r) ? checkmarkCircle : ellipseOutline" :color="isSelected(r) ? 'primary' : 'medium'" />
        </ion-item>
        <ion-item v-if="!results.length" lines="none">
          <ion-label color="medium">Aucun résultat.</ion-label>
        </ion-item>
      </ion-list>

      <template v-else>
        <!-- Sélection en cours -->
        <template v-if="selected.length">
          <ion-list-header>
            <ion-label>Élément à conserver</ion-label>
            <ion-button size="small" @click="selected = []">Vider</ion-button>
          </ion-list-header>
          <ion-list inset>
            <ion-radio-group :value="keepUuid" @ion-change="setKeep(String($event.detail.value))">
              <ion-item v-for="r in selected" :key="r.uuid">
                <ion-radio :value="r.uuid" label-placement="end" justify="start">
                  <div class="label">
                    <strong>{{ label(r) }}</strong>
                    <small>{{ sub(r) }}</small>
                  </div>
                </ion-radio>
                <ion-button slot="end" fill="clear" color="medium" aria-label="Retirer" @click="toggle(r)">
                  <ion-icon slot="icon-only" :icon="closeOutline" />
                </ion-button>
              </ion-item>
            </ion-radio-group>
          </ion-list>

          <ion-list inset>
            <ion-item>
              <ion-input
                v-model="nom"
                label="Nom conservé"
                label-placement="stacked"
                placeholder="Nom correct"
                :clear-input="true"
              />
            </ion-item>
          </ion-list>

          <p class="note">
            <template v-if="selected.length < 2">Choisissez au moins un autre élément (recherche ci-dessus).</template>
            <template v-else-if="plan.blocked">
              Fusion impossible : {{ nb(plan.blocked, 'ligne concernée appartient', 'lignes concernées appartiennent') }} à d'autres utilisateurs.
              Un administrateur peut la faire.
            </template>
            <template v-else>
              {{ nb(selected.length - 1, 'doublon supprimé', 'doublons supprimés') }}{{ plan.impacts.length ? `, et l'élément conservé reprend ${plan.impacts.join(' et ')}` : '' }}.
              Ses champs vides sont complétés avec ceux des doublons.
            </template>
          </p>

          <div class="ion-padding-horizontal">
            <ion-button expand="block" :disabled="!canMerge" @click="confirmMerge">
              <ion-icon slot="start" :icon="gitMergeOutline" />
              Fusionner {{ selected.length }} éléments
            </ion-button>
          </div>
        </template>

        <!-- Suggestions -->
        <ion-list-header>
          <ion-label>Doublons probables</ion-label>
        </ion-list-header>
        <ion-list v-if="groups.length" inset>
          <ion-item v-for="(g, i) in groups" :key="i" button :detail="false" @click="pickGroup(g)">
            <ion-label class="ion-text-wrap">
              <h3>{{ g.map(label).join(' · ') }}</h3>
              <p>{{ g.length }} éléments au nom proche</p>
            </ion-label>
          </ion-item>
        </ion-list>
        <p v-else class="note">Aucun nom proche détecté. Utilisez la recherche pour choisir les éléments à fusionner.</p>
      </template>
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonSearchbar, IonContent, IonList, IonListHeader,
  IonItem, IonLabel, IonIcon, IonRadioGroup, IonRadio, IonInput, alertController, toastController,
} from '@ionic/vue'
import { checkmarkCircle, closeOutline, ellipseOutline, gitMergeOutline } from 'ionicons/icons'
import { entityByKey, type Row } from '../services/entities'
import { lookup, visible } from '../services/store'
import { duplicateGroups, mergeInto, nameKey, planMerge, usageCount, type MergeableKey } from '../services/merge'
import { sortByLabel } from '../services/sorting'
import { nb } from '../services/text'

const props = defineProps<{ entity: MergeableKey; isOpen: boolean; start?: Row | null }>()
const emit = defineEmits<{ close: [] }>()

const def = computed(() => entityByKey(props.entity))
const label = (r: Row) => def.value.label(r, lookup)
const sub = (r: Row) => {
  const n = usageCount(props.entity, r.uuid)
  const usage = props.entity === 'articles' ? nb(n, 'dépense') : nb(n, 'article')
  return [def.value.subtitle?.(r, lookup), usage].filter(Boolean).join(' · ')
}

const query = ref('')
const selected = ref<Row[]>([])
const keepUuid = ref('')
const nom = ref('')
const groups = ref<Row[][]>([])

const isSelected = (r: Row) => selected.value.some((s) => s.uuid === r.uuid)

const results = computed(() => {
  const q = nameKey(query.value)
  if (!q) return []
  return sortByLabel(
    visible(props.entity).filter((r) => nameKey(`${label(r)} ${def.value.subtitle?.(r, lookup) ?? ''}`).includes(q)),
    label,
  ).slice(0, 40)
})

function setKeep(uuid: string) {
  keepUuid.value = uuid
  nom.value = selected.value.find((r) => r.uuid === uuid)?.nom ?? ''
}

/** L'élément le plus utilisé est proposé comme celui à conserver. */
function select(rows: Row[], keep?: Row) {
  selected.value = rows
  const best = keep ?? [...rows].sort((a, b) => usageCount(props.entity, b.uuid) - usageCount(props.entity, a.uuid))[0]
  setKeep(best?.uuid ?? '')
}

function toggle(r: Row) {
  const rows = isSelected(r) ? selected.value.filter((s) => s.uuid !== r.uuid) : [...selected.value, r]
  const keep = rows.find((s) => s.uuid === keepUuid.value)
  select(rows, keep)
}

function pickGroup(g: Row[]) {
  select(g)
}

function onOpen() {
  query.value = ''
  groups.value = duplicateGroups(props.entity)
  if (props.start) {
    const group = groups.value.find((g) => g.some((r) => r.uuid === props.start!.uuid)) ?? [props.start]
    select(group, props.start)
  } else {
    select([])
  }
}

const others = computed(() => selected.value.map((r) => r.uuid).filter((u) => u !== keepUuid.value))
const plan = computed(() => planMerge(props.entity, keepUuid.value, others.value))
const canMerge = computed(() => selected.value.length >= 2 && !!keepUuid.value && !plan.value.blocked && !!nom.value.trim())

async function confirmMerge() {
  const alert = await alertController.create({
    header: 'Fusionner ?',
    message: `Tout sera rattaché à « ${nom.value.trim()} » et ${nb(others.value.length, 'doublon sera supprimé', 'doublons seront supprimés')}.`,
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Fusionner', role: 'confirm' },
    ],
  })
  await alert.present()
  const { role } = await alert.onDidDismiss()
  if (role !== 'confirm') return

  const count = others.value.length
  await mergeInto(props.entity, keepUuid.value, others.value, { nom: nom.value.trim() })
  const toast = await toastController.create({
    message: `${nb(count, 'doublon fusionné', 'doublons fusionnés')} dans « ${nom.value.trim()} »`,
    duration: 3000,
    position: 'bottom',
  })
  await toast.present()

  // On reste ouvert pour enchaîner sur les doublons suivants.
  groups.value = duplicateGroups(props.entity)
  select([])
}
</script>

<style scoped>
.label {
  display: flex;
  flex-direction: column;
  white-space: normal;
}
.label small {
  color: var(--ion-color-medium);
}
.note {
  margin: 4px 24px 12px;
  font-size: 14px;
  color: var(--ion-color-medium);
}
</style>
