<template>
  <ion-page>
    <app-header title="Import CSV" back="/settings">
      <ion-toolbar>
        <ion-segment :value="type" scrollable @ion-change="onType">
        <ion-segment-button value="depenses"><ion-label>Dépenses</ion-label></ion-segment-button>
        <ion-segment-button value="articles"><ion-label>Articles</ion-label></ion-segment-button>
        <ion-segment-button value="marques"><ion-label>Marques</ion-label></ion-segment-button>
        <ion-segment-button value="fournisseurs"><ion-label>Fournisseurs</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </app-header>

    <ion-content>
      <!-- Fichier choisi (toucher pour en choisir un autre). -->
      <button type="button" class="bubo-card file" :disabled="busy" @click="input?.click()">
        <div class="icon-tile"><ion-icon :icon="documentTextOutline" /><small>CSV</small></div>
        <span class="file-text">
          <strong>{{ fileName || 'Choisir un fichier CSV' }}</strong>
          <small>{{ fileName && rowCount !== null ? nb(rowCount, 'ligne détectée', 'lignes détectées') : 'Séparateur « ; » ou « , », avec en-tête' }}</small>
        </span>
        <ion-icon class="chev" :icon="chevronForward" />
      </button>
      <input ref="input" type="file" accept=".csv,text/csv,text/plain" hidden @change="onFile" />

      <div class="bubo-card">
        <strong class="card-title">Colonnes attendues</strong>
        <code class="cols">{{ IMPORT_COLUMNS[type] }}</code>
        <p v-if="rowCount" class="ok"><ion-icon :icon="checkmarkCircle" /> {{ nb(rowCount, 'ligne prête', 'lignes prêtes') }} à importer</p>
      </div>

      <ion-note class="columns">
        <template v-if="type === 'articles'">Les marques, fournisseurs et catégories inconnus sont créés automatiquement.</template>
        <template v-if="type === 'depenses'">
          <br />Une ligne = un achat, ajouté aux dépenses générales à votre nom. Les articles, boutiques (fournisseurs) et
          catégories inconnus sont créés. Le prix de l'article est celui du dernier achat.
        </template>
        <br />Les lignes déjà présentes sont ignorées : vous pouvez réimporter un fichier sans créer de doublons.
      </ion-note>

      <div class="actions-bar">
        <ion-button expand="block" :disabled="!buffer || busy || !rowCount" @click="run">
          <ion-icon slot="start" :icon="cloudUploadOutline" />
          Importer
        </ion-button>
      </div>

      <ion-note v-if="error" color="danger" class="error">{{ error }}</ion-note>

      <ion-card v-if="result">
        <ion-card-header>
          <ion-card-title>{{ nb(result.created, 'ajout') }}</ion-card-title>
          <ion-card-subtitle>
            {{ nb(result.skipped, 'doublon ignoré', 'doublons ignorés') }} · {{ nb(result.errors.length, 'ligne refusée', 'lignes refusées') }}
          </ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          <p v-if="result.createdMarques || result.createdFournisseurs || result.createdCategories || result.createdArticles">
            Créés au passage : {{ nb(result.createdArticles, 'article') }}, {{ nb(result.createdMarques, 'marque') }}, {{ nb(result.createdFournisseurs, 'fournisseur') }}, {{ nb(result.createdCategories, 'catégorie') }}.
          </p>
          <ul v-if="result.errors.length" class="problems">
            <li v-for="e in result.errors.slice(0, 10)" :key="e">{{ e }}</li>
            <li v-if="result.errors.length > 10">… et {{ nb(result.errors.length - 10, 'autre') }}</li>
          </ul>
          <ul v-if="result.warnings.length" class="problems warn">
            <li v-for="w in result.warnings.slice(0, 5)" :key="w">{{ w }}</li>
            <li v-if="result.warnings.length > 5">… et {{ nb(result.warnings.length - 5, 'autre') }}</li>
          </ul>
          <ion-button v-if="result.created" size="small" :disabled="state.syncing" @click="sync">
            <ion-icon slot="start" :icon="syncOutline" />
            Synchroniser maintenant
          </ion-button>
        </ion-card-content>
      </ion-card>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  IonPage, IonToolbar, IonContent, IonSegment,
  IonSegmentButton, IonLabel, IonNote, IonButton, IonIcon, IonCard, IonCardHeader, IonCardTitle,
  IonCardSubtitle, IonCardContent,
} from '@ionic/vue'
import { checkmarkCircle, chevronForward, cloudUploadOutline, documentTextOutline, syncOutline } from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import {
  countRecords, IMPORT_COLUMNS, importCsv, MAX_FILE_BYTES, type ImportSummary, type ImportType,
} from '../services/importer'
import { state, sync } from '../services/store'
import { nb } from '../services/text'

const type = ref<ImportType>('depenses')
const input = ref<HTMLInputElement | null>(null)
const fileName = ref('')
const buffer = ref<ArrayBuffer | null>(null)
const rowCount = ref<number | null>(null)
const busy = ref(false)
const error = ref('')
const result = ref<ImportSummary | null>(null)

function onType(ev: CustomEvent) {
  type.value = ev.detail.value as ImportType
  result.value = null
  error.value = ''
}

async function onFile(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''

  result.value = null
  error.value = ''
  buffer.value = null
  rowCount.value = null
  fileName.value = ''
  if (!file) return

  if (file.size > MAX_FILE_BYTES) {
    error.value = 'Fichier trop volumineux (2 Mo maximum).'
    return
  }

  fileName.value = file.name
  buffer.value = await file.arrayBuffer()
  rowCount.value = countRecords(buffer.value)
  if (!rowCount.value) error.value = "Le fichier est vide ou ne contient que la ligne d'en-tête."
}

async function run() {
  if (!buffer.value) return
  busy.value = true
  error.value = ''
  try {
    result.value = await importCsv(type.value, buffer.value)
    buffer.value = null
    rowCount.value = null
    fileName.value = ''
  } catch (e: any) {
    error.value = e?.message ?? 'Import impossible.'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.file { display: flex; align-items: center; gap: 14px; }
.file .icon-tile { flex-direction: column; gap: 0; width: 56px; height: 56px; font-size: 26px; }
.file .icon-tile small { font-size: 10px; font-weight: 800; line-height: 1; }
.file-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.file-text strong { font-size: 18px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file-text small { color: var(--ion-color-medium); font-size: 14px; }
.card-title { display: block; font-size: 18px; font-weight: 800; margin-bottom: 8px; }
.cols { display: block; font-size: 13px; line-height: 1.5; color: var(--ion-color-medium); word-break: break-word; }
.ok { display: flex; align-items: center; gap: 8px; margin: 12px 0 0; font-weight: 600; }
.ok ion-icon { font-size: 22px; color: var(--ion-color-success); }
.columns { display: block; margin: 0 32px 4px; line-height: 1.5; font-size: 13px; }
.error { display: block; margin: 0 32px 12px; }
ion-card { margin-top: 4px; }
.problems {
  margin: 8px 0;
  padding-left: 18px;
  font-size: 13px;
  color: var(--ion-color-danger);
}
.problems.warn {
  color: var(--ion-color-medium);
}
</style>
