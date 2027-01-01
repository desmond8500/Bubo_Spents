<template>
  <ion-page>
    <app-header title="Sauvegardes" back="/settings" />

    <ion-content>
      <div class="bubo-card summary">
        <div class="icon-tile big"><ion-icon :icon="serverOutline" /></div>
        <div>
          <strong>{{ backups.list.length }} copie{{ backups.list.length > 1 ? 's' : '' }} locale{{ backups.list.length > 1 ? 's' : '' }}</strong>
          <p v-if="backups.list.length">Dernière sauvegarde :<br /><b>{{ formatDate(backups.list[0].createdAt) }}</b></p>
          <p v-else>Aucune copie pour l'instant.</p>
        </div>
      </div>

      <div class="actions-bar inline">
        <ion-button expand="block" :disabled="backups.busy" @click="backupManual">
          <ion-icon slot="start" :icon="saveOutline" />
          Sauvegarder maintenant
        </ion-button>
      </div>

      <h2 v-if="backups.list.length" class="section-title">Copies locales ({{ backups.list.length }})</h2>
      <ion-list v-if="backups.list.length" inset>
        <ion-item v-for="b in backups.list" :key="b.id" button :detail="false" @click="openBackup(b)">
          <ion-icon slot="start" :icon="serverOutline" />
          <ion-label>
            <h3>{{ formatDate(b.createdAt) }}</h3>
            <p>{{ reasonLabel[b.reason] }} · {{ nb(b.total, 'élément') }}{{ b.pending ? ` · ${nb(b.pending, 'non synchronisé', 'non synchronisés')}` : '' }}</p>
          </ion-label>
          <span slot="end" class="role-badge">Restaurer</span>
        </ion-item>
      </ion-list>

      <div class="stat-grid files">
        <button type="button" class="shortcut inline" :disabled="backups.busy" @click="exportCurrent">
          <ion-icon :icon="downloadOutline" />
          <span>Exporter<br />en JSON</span>
        </button>
        <button type="button" class="shortcut inline" :disabled="backups.busy" @click="fileInput?.click()">
          <ion-icon :icon="cloudUploadOutline" />
          <span>Importer<br />une sauvegarde</span>
        </button>
      </div>
      <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onFile" />

      <ion-note class="note">
        Une copie est faite une fois par jour, avant chaque synchronisation et avant d'effacer ou de restaurer les
        données. Les {{ KEEP }} plus récentes sont gardées. Elles disparaissent si l'application est désinstallée :
        exportez un fichier ({{ isNative ? 'Drive, Fichiers ou e-mail' : 'téléchargement .json' }}) pour garder une sauvegarde ailleurs.
      </ion-note>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import {
  IonPage, IonButton, IonContent, IonList, IonItem, IonLabel, IonIcon, IonNote, actionSheetController, alertController,
  toastController,
} from '@ionic/vue'
import { cloudUploadOutline, downloadOutline, saveOutline, serverOutline } from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import {
  KEEP, backupNow, backups, deleteBackup, exportFile, otherUser, parseFile, readBackup, reasonLabel, refreshList,
  snapshot, summaryOf, type BackupFile, type BackupInfo,
} from '../services/backup'
import { restoreBackup, state } from '../services/store'
import { nb } from '../services/text'

const isNative = Capacitor.isNativePlatform()
const fileInput = ref<HTMLInputElement>()

onMounted(refreshList)

const formatDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

async function toast(message: string, color: 'success' | 'danger' | 'medium' = 'success') {
  const t = await toastController.create({ message, color, duration: 2500, position: 'bottom' })
  await t.present()
}

async function busy<T>(fn: () => Promise<T>) {
  backups.busy = true
  try {
    return await fn()
  } catch (e: any) {
    // Partage annulé par l'utilisateur : pas une erreur.
    if (!/cancel/i.test(String(e?.message ?? e))) await toast(e?.message ?? 'Opération impossible', 'danger')
  } finally {
    backups.busy = false
  }
}

const exportCurrent = () => busy(() => exportFile(snapshot(state, 'manuel')))

async function backupManual() {
  const info = await busy(() => backupNow(state, 'manuel'))
  await toast(info ? 'Copie enregistrée' : 'Aucune donnée à sauvegarder', info ? 'success' : 'medium')
}

async function onFile(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const parsed = await busy(() => parseFile(file))
  if (parsed) await confirmRestore(parsed)
}

async function openBackup(b: BackupInfo) {
  const sheet = await actionSheetController.create({
    header: `${reasonLabel[b.reason]} · ${formatDate(b.createdAt)}`,
    buttons: [
      { text: 'Restaurer', data: 'restore' },
      { text: 'Exporter en fichier', data: 'export' },
      { text: 'Supprimer', role: 'destructive', data: 'delete' },
      { text: 'Annuler', role: 'cancel' },
    ],
  })
  await sheet.present()
  const { data } = await sheet.onDidDismiss()
  if (!data) return
  if (data === 'delete') return busy(() => deleteBackup(b.id))
  const file = await busy(async () => {
    const f = await readBackup(b.id)
    if (!f) throw new Error('Copie illisible')
    return f
  })
  if (!file) return
  if (data === 'export') await busy(() => exportFile(file))
  else await confirmRestore(file)
}

async function confirmRestore(file: BackupFile) {
  const s = summaryOf(file)
  const warning = otherUser(file)
    ? `Attention : cette sauvegarde appartient à un autre compte (${file.user?.name ?? file.user?.email ?? ''}). `
    : ''
  const alert = await alertController.create({
    header: 'Restaurer cette sauvegarde ?',
    message:
      `${warning}Sauvegarde du ${formatDate(file.createdAt)} : ${nb(s.total, 'élément')}, dont ${nb(s.pending, 'non synchronisé', 'non synchronisés')}. ` +
      'Les données actuelles de cet appareil seront remplacées (une copie en est faite avant).',
    inputs: [
      {
        type: 'checkbox',
        label: 'Renvoyer tout au serveur',
        value: 'resend',
        checked: false,
      },
    ],
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Restaurer', role: 'destructive' },
    ],
  })
  await alert.present()
  const { role, data } = await alert.onDidDismiss()
  if (role !== 'destructive') return
  const resend = Array.isArray(data?.values) && data.values.includes('resend')
  await busy(() => restoreBackup(file, resend))
  await refreshList()
  await toast(
    resend
      ? 'Données restaurées. Synchronisez pour les renvoyer au serveur.'
      : 'Données restaurées. Les éléments déjà synchronisés reprendront la version du serveur à la prochaine synchro.',
  )
}
</script>

<style scoped>
.summary { display: flex; align-items: center; gap: 16px; }
.icon-tile.big { width: 72px; height: 72px; font-size: 38px; border-radius: 18px; }
.summary strong { font-size: 21px; font-weight: 800; }
.summary p { margin: 4px 0 0; color: var(--ion-color-medium); font-size: 15px; }
.summary b { color: var(--ion-text-color); }
.actions-bar.inline { padding-top: 0; }
ion-item ion-icon[slot='start'] { font-size: 22px; margin-inline-end: 14px; }
ion-item .role-badge { padding: 6px 14px; font-size: 14px; }
.files .shortcut { justify-content: center; font-size: 15px; }
.files .shortcut span { white-space: normal; line-height: 1.2; flex: none; }
.note { display: block; margin: 0 32px 24px; font-size: 12px; }
</style>
