<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/settings" text="" />
        </ion-buttons>
        <ion-title>Sauvegardes</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list inset>
        <ion-list-header><ion-label>Fichier de sauvegarde</ion-label></ion-list-header>
        <ion-item button :detail="false" :disabled="backups.busy" @click="exportCurrent">
          <ion-icon slot="start" :icon="shareOutline" />
          <ion-label class="ion-text-wrap">
            Exporter mes données
            <p>{{ isNative ? 'Enregistrer dans Drive, Fichiers, ou envoyer par e-mail' : 'Télécharger un fichier .json' }}</p>
          </ion-label>
        </ion-item>
        <ion-item button :detail="false" :disabled="backups.busy" @click="fileInput?.click()">
          <ion-icon slot="start" :icon="folderOpenOutline" />
          <ion-label class="ion-text-wrap">
            Restaurer depuis un fichier
            <p>Une sauvegarde exportée auparavant</p>
          </ion-label>
        </ion-item>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onFile" />
      </ion-list>

      <ion-list inset>
        <ion-list-header>
          <ion-label>Copies automatiques sur cet appareil</ion-label>
        </ion-list-header>
        <ion-item v-if="!backups.list.length">
          <ion-label color="medium" class="ion-text-wrap">Aucune copie pour l'instant.</ion-label>
        </ion-item>
        <ion-item v-for="b in backups.list" :key="b.id" button :detail="false" @click="openBackup(b)">
          <ion-icon slot="start" :icon="timeOutline" />
          <ion-label>
            <h3>{{ formatDate(b.createdAt) }}</h3>
            <p>{{ reasonLabel[b.reason] }} · {{ b.total }} élément(s){{ b.pending ? ` · ${b.pending} non synchronisé(s)` : '' }}</p>
          </ion-label>
        </ion-item>
        <ion-item button :detail="false" :disabled="backups.busy" @click="backupManual">
          <ion-icon slot="start" :icon="saveOutline" />
          <ion-label>Faire une copie maintenant</ion-label>
        </ion-item>
      </ion-list>

      <ion-note class="ion-padding-horizontal" style="display: block; margin-bottom: 24px">
        Une copie est faite une fois par jour, avant chaque synchronisation et avant d'effacer ou de restaurer les
        données. Les {{ KEEP }} plus récentes sont gardées. Elles disparaissent si l'application est désinstallée :
        exportez un fichier pour garder une sauvegarde ailleurs.
      </ion-note>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonList, IonListHeader,
  IonItem, IonLabel, IonIcon, IonNote, actionSheetController, alertController, toastController,
} from '@ionic/vue'
import { folderOpenOutline, saveOutline, shareOutline, timeOutline } from 'ionicons/icons'
import {
  KEEP, backupNow, backups, deleteBackup, exportFile, otherUser, parseFile, readBackup, reasonLabel, refreshList,
  snapshot, summaryOf, type BackupFile, type BackupInfo,
} from '../services/backup'
import { restoreBackup, state } from '../services/store'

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
      `${warning}Sauvegarde du ${formatDate(file.createdAt)} : ${s.total} élément(s), dont ${s.pending} non synchronisé(s). ` +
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
