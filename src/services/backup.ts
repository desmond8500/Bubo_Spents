import { reactive } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { shareFile } from './pwa'
import { entities, type EntityKey, type Row } from './entities'
import { session } from './session'

/**
 * Sauvegardes des données locales.
 *
 * - Automatiques : une copie de toutes les tables est gardée sur l'appareil avant chaque synchronisation (qui remplace
 *   les données locales par celles du serveur), avant d'effacer les données locales, avant une restauration, et une
 *   fois par jour à l'ouverture. Les 7 plus récentes sont conservées ; une copie identique à la précédente n'est pas
 *   refaite.
 * - Manuelles : export d'un fichier JSON (partagé vers Drive, e-mail, Fichiers… sur téléphone, téléchargé sur le web)
 *   et import d'un tel fichier.
 *
 * Stockage : dossier privé de l'application sur Android/iPhone, IndexedDB dans le navigateur (le stockage local du
 * navigateur est trop petit pour plusieurs copies).
 */

export const BACKUP_FORMAT = 1
export const KEEP = 7
const DAILY = 24 * 60 * 60 * 1000
const DIR = 'backups'

export type BackupReason = 'auto' | 'sync' | 'clear' | 'restore' | 'manuel'

export interface BackupFile {
  app: 'bubo-spents'
  format: number
  createdAt: string
  reason: BackupReason
  user: { id: number | string; name?: string; email?: string } | null
  counts: Partial<Record<EntityKey, number>>
  data: Partial<Record<EntityKey, Row[]>>
}

export interface BackupInfo {
  id: string
  createdAt: string
  reason: BackupReason
  total: number
  pending: number
}

export const backups = reactive({ list: [] as BackupInfo[], busy: false })

export const reasonLabel: Record<BackupReason, string> = {
  auto: 'Quotidienne',
  sync: 'Avant synchronisation',
  clear: 'Avant effacement',
  restore: 'Avant restauration',
  manuel: 'Manuelle',
}

const native = () => Capacitor.isNativePlatform()

// ---------------------------------------------------------------- stockage (fichiers ou IndexedDB)

interface Stored {
  id: string
  info: BackupInfo
  json: string
}

let dbPromise: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('bubo_spents_backups', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('backups', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(d.transaction('backups', mode).objectStore('backups'))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

/** Nom de fichier triable : 2026-12-19T09-21-00-000Z__sync */
const fileName = (info: BackupInfo) => `${info.id}.json`

async function storeWrite(info: BackupInfo, json: string) {
  if (native()) {
    await Filesystem.writeFile({
      path: `${DIR}/${fileName(info)}`,
      data: json,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    })
  } else {
    await idb('readwrite', (s) => s.put({ id: info.id, info, json } satisfies Stored))
  }
}

async function storeRead(id: string): Promise<string | null> {
  try {
    if (native()) {
      const { data } = await Filesystem.readFile({
        path: `${DIR}/${id}.json`,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      })
      return typeof data === 'string' ? data : await data.text()
    }
    const row = await idb<Stored | undefined>('readonly', (s) => s.get(id))
    return row?.json ?? null
  } catch {
    return null
  }
}

async function storeDelete(id: string) {
  if (native()) {
    await Filesystem.deleteFile({ path: `${DIR}/${id}.json`, directory: Directory.Data }).catch(() => {})
  } else {
    await idb('readwrite', (s) => s.delete(id))
  }
}

/** Les infos sont lues depuis l'en-tête de chaque fichier (natif) ou depuis l'index (web). */
async function storeList(): Promise<BackupInfo[]> {
  if (native()) {
    let files: string[] = []
    try {
      const res = await Filesystem.readdir({ path: DIR, directory: Directory.Data })
      files = res.files.map((f) => f.name).filter((n) => n.endsWith('.json'))
    } catch {
      return []
    }
    const infos: BackupInfo[] = []
    for (const name of files) {
      const json = await storeRead(name.replace(/\.json$/, ''))
      const parsed = json ? safeParse(json) : null
      if (parsed) infos.push(infoOf(name.replace(/\.json$/, ''), parsed))
    }
    return infos
  }
  const rows = await idb<Stored[]>('readonly', (s) => s.getAll())
  return rows.map((r) => r.info)
}

// ---------------------------------------------------------------- contenu

const safeParse = (json: string): BackupFile | null => {
  try {
    const f = JSON.parse(json)
    return f && f.app === 'bubo-spents' && f.data && typeof f.data === 'object' ? (f as BackupFile) : null
  } catch {
    return null
  }
}

function infoOf(id: string, f: BackupFile): BackupInfo {
  let total = 0
  let pending = 0
  for (const rows of Object.values(f.data)) {
    for (const r of rows ?? []) {
      if (r.deleted) continue
      total++
      if (!r.synced) pending++
    }
  }
  return { id, createdAt: f.createdAt, reason: f.reason ?? 'manuel', total, pending }
}

/** Empreinte rapide des données, pour ne pas refaire une copie identique à la précédente. */
function fingerprint(data: Partial<Record<EntityKey, Row[]>>) {
  const s = JSON.stringify(data)
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return `${s.length}:${h}`
}

export function snapshot(state: Record<EntityKey, Row[]>, reason: BackupReason): BackupFile {
  const data: Partial<Record<EntityKey, Row[]>> = {}
  const counts: Partial<Record<EntityKey, number>> = {}
  for (const e of entities) {
    data[e.key] = JSON.parse(JSON.stringify(state[e.key] ?? []))
    counts[e.key] = (data[e.key] ?? []).filter((r) => !r.deleted).length
  }
  const u = session.user
  return {
    app: 'bubo-spents',
    format: BACKUP_FORMAT,
    createdAt: new Date().toISOString(),
    reason,
    user: u ? { id: u.id, name: u.name, email: u.email } : null,
    counts,
    data,
  }
}

let lastFingerprint: string | null = null

export async function refreshList() {
  try {
    backups.list = (await storeList()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch {
    backups.list = []
  }
}

/**
 * Garde une copie des données locales sur l'appareil. Ne fait rien si tout est vide ou identique à la dernière copie
 * (sauf demande manuelle). Ne lève jamais d'erreur : une sauvegarde ratée ne doit pas bloquer la synchro.
 */
export async function backupNow(state: Record<EntityKey, Row[]>, reason: BackupReason): Promise<BackupInfo | null> {
  try {
    const file = snapshot(state, reason)
    const total = Object.values(file.counts).reduce((n, c) => n + (c ?? 0), 0)
    if (total === 0) return null

    const fp = fingerprint(file.data)
    if (!backups.list.length) await refreshList()
    if (reason !== 'manuel' && fp === lastFingerprint) return null
    if (reason !== 'manuel' && lastFingerprint === null && backups.list[0]) {
      const prev = await storeRead(backups.list[0].id)
      const parsed = prev ? safeParse(prev) : null
      if (parsed && fingerprint(parsed.data) === fp) {
        lastFingerprint = fp
        return null
      }
    }

    const id = `${file.createdAt.replace(/[:.]/g, '-')}__${reason}`
    const info = infoOf(id, file)
    await storeWrite(info, JSON.stringify(file))
    lastFingerprint = fp

    backups.list = [info, ...backups.list.filter((b) => b.id !== id)]
    for (const old of backups.list.slice(KEEP)) await storeDelete(old.id)
    backups.list = backups.list.slice(0, KEEP)
    return info
  } catch (err) {
    console.warn('Sauvegarde locale impossible', err)
    return null
  }
}

/** Sauvegarde quotidienne : faite à l'ouverture si la dernière copie a plus de 24 h. */
export async function dailyBackup(state: Record<EntityKey, Row[]>) {
  await refreshList()
  const last = backups.list[0]
  if (!last || Date.now() - Date.parse(last.createdAt) >= DAILY) await backupNow(state, 'auto')
}

export async function readBackup(id: string): Promise<BackupFile | null> {
  const json = await storeRead(id)
  return json ? safeParse(json) : null
}

export async function deleteBackup(id: string) {
  await storeDelete(id)
  backups.list = backups.list.filter((b) => b.id !== id)
  lastFingerprint = null
}

// ---------------------------------------------------------------- export / import de fichiers

const exportName = (f: BackupFile) => `bubo-spents-sauvegarde-${f.createdAt.slice(0, 16).replace(/[:T]/g, '-')}.json`

/**
 * Téléphone : fichier partagé (Drive, e-mail, Fichiers…). iPhone / iPad (web) : feuille de partage du système, d'où
 * « Enregistrer dans Fichiers » (le téléchargement fonctionne mal dans l'application installée). Ailleurs : téléchargement.
 */
export async function exportFile(file: BackupFile) {
  const json = JSON.stringify(file, null, 1)
  const name = exportName(file)
  if (native()) {
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    })
    await Share.share({ title: 'Sauvegarde Bubo Spents', files: [uri], dialogTitle: 'Enregistrer la sauvegarde' })
    return
  }
  if (await shareFile(name, json, 'application/json', 'Sauvegarde Bubo Spents')) return
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Lit un fichier choisi par l'utilisateur. Lève une erreur lisible s'il ne s'agit pas d'une sauvegarde. */
export async function parseFile(file: File): Promise<BackupFile> {
  const parsed = safeParse(await file.text())
  if (!parsed) throw new Error("Ce fichier n'est pas une sauvegarde Bubo Spents.")
  if (parsed.format > BACKUP_FORMAT) {
    throw new Error("Cette sauvegarde vient d'une version plus récente : mettez l'application à jour.")
  }
  return parsed
}

export const summaryOf = (f: BackupFile) => infoOf('', f)

/** La sauvegarde a été faite avec un autre compte que celui connecté. */
export const otherUser = (f: BackupFile) =>
  !!f.user && !!session.user && String(f.user.id) !== String(session.user.id)
