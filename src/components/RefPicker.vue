<template>
  <div class="picker">
  <ion-item button :detail="false" class="field" @click="open = true">
    <ion-label position="stacked">{{ label }}</ion-label>
    <div class="value" :class="{ placeholder: !current }">{{ current?.label ?? placeholder }}</div>
    <slot name="end" />
    <ion-icon slot="end" :icon="chevronExpandOutline" class="chevron" aria-hidden="true" />
  </ion-item>

  <ion-modal :is-open="open" @didDismiss="close" @didPresent="focusSearch">
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ label }}</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="close">Fermer</ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          ref="search"
          :value="query"
          placeholder="Rechercher"
          :debounce="120"
          @ion-input="onSearch"
        />
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list v-if="shown.length || !required">
        <ion-item v-if="!required && !query" button :detail="false" @click="choose('')">
          <ion-label color="medium">Aucun</ion-label>
        </ion-item>
        <ion-item v-for="o in shown" :key="o.uuid" button :detail="false" @click="choose(o.uuid)">
          <ion-label>
            <h3>{{ o.label }}</h3>
            <p v-if="o.sub">{{ o.sub }}</p>
          </ion-label>
          <ion-icon v-if="o.uuid === modelValue" slot="end" :icon="checkmark" color="primary" />
        </ion-item>
      </ion-list>

      <p v-if="!shown.length" class="empty">Aucun résultat pour « {{ query.trim() }} ».</p>

      <!-- Affichage progressif : seuls les premiers éléments sont dessinés, la suite arrive au défilement. -->
      <ion-infinite-scroll :disabled="shown.length >= matches.length" threshold="200px" @ion-infinite="more">
        <ion-infinite-scroll-content />
      </ion-infinite-scroll>
    </ion-content>
  </ion-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  IonItem, IonLabel, IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonSearchbar, IonContent,
  IonList, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent,
} from '@ionic/vue'
import { checkmark, chevronExpandOutline } from 'ionicons/icons'
import { normalizeText } from '../services/csv'

export interface PickerOption {
  uuid: string
  label: string
  sub?: string
}

const PAGE = 40

const props = defineProps<{
  modelValue: string
  label: string
  options: PickerOption[]
  required?: boolean
  placeholder?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [uuid: string] }>()

const open = ref(false)
const query = ref('')
const limit = ref(PAGE)
const search = ref<{ $el: { setFocus?: () => void } } | null>(null)

const current = computed(() => props.options.find((o) => o.uuid === props.modelValue) ?? null)

// Texte de recherche calculé une seule fois par liste, pas à chaque frappe.
const index = computed(() => props.options.map((o) => ({ o, text: normalizeText(`${o.label} ${o.sub ?? ''}`) })))
const matches = computed(() => {
  const q = normalizeText(query.value)
  return q ? index.value.filter((i) => i.text.includes(q)).map((i) => i.o) : props.options
})
const shown = computed(() => matches.value.slice(0, limit.value))

function onSearch(ev: CustomEvent) {
  query.value = String(ev.detail.value ?? '')
  limit.value = PAGE
}

function more(ev: Event) {
  limit.value += PAGE
  setTimeout(() => (ev.target as unknown as { complete: () => void }).complete(), 0)
}

function choose(uuid: string) {
  emit('update:modelValue', uuid)
  close()
}

function close() {
  open.value = false
  query.value = ''
  limit.value = PAGE
}

/** Le clavier s'ouvre tout de suite quand la liste est longue. */
function focusSearch() {
  if (props.options.length > 8) search.value?.$el?.setFocus?.()
}
</script>

<style scoped>
.picker {
  display: block;
}
.value {
  min-height: 24px;
  padding: 4px 0 8px;
  width: 100%;
  font-size: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.chevron {
  font-size: 18px;
  color: var(--ion-color-medium);
}
.value.placeholder {
  color: var(--ion-color-medium);
}
.empty {
  text-align: center;
  padding: 32px 16px;
  color: var(--ion-color-medium);
}
</style>
