import { findArticle, knownBrand, packaging, sameName, tidyName } from './lib.js'

const DEFAULT_API = 'https://buboserver.yonkou.info/api'
/** Articles envoyés à la fois : avec les photos, une requête reste ainsi légère. */
const LOT = 8
const $ = (id) => document.getElementById(id)
const fmt = (n) => `${new Intl.NumberFormat('fr-FR').format(n)} F`
const nb = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

let session = { api: DEFAULT_API, token: '', user: null }
let catalog = { categories: [], marques: [], fournisseurs: [], articles: [] }
let page = null // ce que extract.js a lu dans l'onglet affiché
let busy = false
/** Articles choisis, gardés en changeant de page : clé (adresse du produit) → produit. */
const chosen = new Map()
/** Corrections faites dans le panneau : clé → { nom, prix }. */
const edits = new Map()

// --- Serveur
async function call(method, path, body) {
  let res
  try {
    res = await fetch(session.api + path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error('Serveur injoignable. Vérifiez votre connexion internet.')
  }
  const data = await res.json().catch(() => null)
  if (res.status === 401 && session.token) {
    await saveSession({ token: '', user: null })
    showLogin()
    throw new Error('Votre session a expiré : reconnectez-vous.')
  }
  if (!res.ok) throw new Error(Object.values(data?.errors ?? {})[0]?.[0] ?? data?.message ?? `Le serveur a répondu par une erreur (${res.status}).`)
  return data
}

async function saveSession(part) {
  session = { ...session, ...part }
  await browser.storage.local.set({ session })
}

async function loadCatalog() {
  const keys = Object.keys(catalog)
  const rows = await Promise.all(keys.map((k) => call('GET', `/${k}`)))
  catalog = Object.fromEntries(keys.map((k, i) => [k, rows[i]]))
}

// --- Messages
function showError(e) {
  $('error').textContent = e ? String(e.message ?? e) : ''
  $('error').hidden = !e
}
const notice = (text) => {
  $('notice').textContent = text
  $('notice').hidden = !text
}

// --- Lecture de la page
const fixedTab = Number(new URLSearchParams(location.search).get('tab')) || null
async function currentTab() {
  if (fixedTab) return browser.tabs.get(fixedTab)
  const { id } = await browser.windows.getCurrent()
  return (await browser.tabs.query({ active: true, windowId: id }))[0]
}

let reading = 0
async function readPage() {
  if (!session.token) return
  const turn = ++reading
  const tab = await currentTab().catch(() => null)
  let result = null
  let failed = !tab
  try {
    if (tab) result = (await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] }))[0]?.result
  } catch {
    failed = true
  }
  if (turn !== reading || busy) return // une lecture plus récente est partie, ou un import est en cours
  const before = page?.host + page?.rayon
  page = result ?? null
  render()
  if (page && before !== page.host + page.rayon) fillOptions()

  // Accès refusé : l'adresse n'est visible que si le site est autorisé ; « activeTab » la donne au clic sur l'icône.
  const origin = tab?.url && /^https?:/.test(tab.url) ? new URL(tab.url).origin : ''
  $('allow').hidden = !(failed && origin)
  $('allow').textContent = origin ? `Autoriser ${new URL(origin).hostname}` : ''
  $('allow').dataset.origin = origin
  if (failed) notice("Ouvrez une page de boutique, puis cliquez sur l'icône Bubo Spents de la barre d'outils pour lire ses articles.")
  else if (!page?.produits.length) notice('Aucun article avec un prix sur cette page. Ouvrez un rayon ou la fiche d’un produit.')
  else if (page.produits.some((p) => !p.cfa)) notice('Attention : certains prix de cette page ne sont pas en francs CFA. Corrigez-les avant d’importer.')
  else notice('')
}

// --- Liste
const boutiqueOf = (p) => p.boutique ?? page?.boutique ?? ''
/** Le fournisseur choisi dans la liste ne vaut que pour la page affichée ; ailleurs, c'est celui noté au moment du choix. */
function fournisseurFor(p) {
  const v = p.fournisseur ?? $('fournisseur').value
  return v === 'new' ? sameName(catalog.fournisseurs, boutiqueOf(p)) : catalog.fournisseurs.find((f) => f.uuid === v)
}
const view = (p) => ({ nom: tidyName(p.nom), prix: p.prix, ...edits.get(p.key) })
const canEdit = (a) => session.user?.role === 'admin' || (a.auteur?.id ?? a.user_id) === session.user?.id

/** Ce que l'import fera du produit : nouveau, prix à mettre à jour, rien à faire. */
function stateOf(p) {
  const v = view(p)
  const old = findArticle({ reference: p.reference, nom: v.nom, nomOriginal: p.nom }, catalog.articles, fournisseurFor(p)?.uuid)
  if (!old) return { type: 'new', label: 'Nouveau' }
  if (Number(old.prix) === Number(v.prix)) return { type: 'same', label: 'Déjà au catalogue', old }
  return canEdit(old)
    ? { type: 'price', label: `Prix à mettre à jour : ${fmt(old.prix)} → ${fmt(v.prix)}`, old }
    : { type: 'locked', label: `Au catalogue à ${fmt(old.prix)}, ajouté par ${old.auteur?.name ?? 'une autre personne'}`, old }
}
const importable = (s) => s.type === 'new' || s.type === 'price'

const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...children.filter((c) => c != null))
  return e
}

function choose(p, on) {
  if (on) chosen.set(p.key, { ...p, boutique: page.boutique, categorie: $('categorie').value, rayon: page.rayon, fournisseur: $('fournisseur').value })
  else chosen.delete(p.key)
}

function row(p) {
  const v = view(p)
  const s = stateOf(p)
  const on = chosen.has(p.key) && importable(s)
  const box = el('input', { type: 'checkbox', checked: on, disabled: !importable(s) || busy })
  box.setAttribute('aria-label', `Choisir ${v.nom}`)
  const nom = el('input', { value: v.nom, title: v.nom, className: 'nom', maxLength: 255, disabled: busy })
  nom.setAttribute('aria-label', 'Nom')
  const prix = el('input', { value: v.prix, type: 'number', min: 0, step: 'any', className: 'prix', disabled: busy })
  prix.setAttribute('aria-label', 'Prix')
  const { unite, poids } = packaging(p.nom, p.unite)
  const details = [poids && `${poids} ${unite}`, p.reference && `réf. ${p.reference}`].filter(Boolean).join(' · ')
  const li = el(
    'li', { className: on ? 'on' : '' }, box,
    p.image ? el('img', { src: p.image, alt: '', loading: 'lazy' }) : el('span', { className: 'noimg' }),
    el('div', { className: 'fields' }, nom, prix,
      el('small', {}, el('span', { className: `badge ${s.type}`, textContent: s.label }), details ? ` · ${details}` : null)),
  )
  box.addEventListener('change', () => {
    choose(p, box.checked)
    render()
  })
  const edit = () => {
    edits.set(p.key, { nom: nom.value.trim() || tidyName(p.nom), prix: Number(prix.value) > 0 ? Number(prix.value) : p.prix })
    render()
  }
  nom.addEventListener('change', edit)
  prix.addEventListener('change', edit)
  return li
}

function render() {
  const products = page?.produits ?? []
  for (const p of products) if (chosen.has(p.key) && !importable(stateOf(p))) chosen.delete(p.key)
  $('products').replaceChildren(...products.map(row))
  $('options').hidden = !products.length
  const free = products.filter((p) => importable(stateOf(p)))
  const here = free.filter((p) => chosen.has(p.key)).length
  $('listbar').hidden = !products.length
  $('count').textContent = `${nb(products.length, 'article')} sur la page, ${here} choisi${here > 1 ? 's' : ''}`
  $('all').checked = !!free.length && here === free.length
  $('all').indeterminate = here > 0 && here < free.length
  $('all').disabled = !free.length || busy

  const keys = new Set(products.map((p) => p.key))
  const others = [...chosen.values()].filter((p) => !keys.has(p.key))
  $('elsewhere').hidden = !others.length
  $('others').replaceChildren(
    ...others.map((p) => {
      const box = el('input', { type: 'checkbox', checked: true, disabled: busy })
      box.setAttribute('aria-label', `Choisir ${view(p).nom}`)
      box.addEventListener('change', () => {
        chosen.delete(p.key)
        render()
      })
      return el('li', { className: 'on' }, box, p.image ? el('img', { src: p.image, alt: '' }) : el('span', { className: 'noimg' }),
        el('div', {}, view(p).nom, el('br'), el('strong', { textContent: fmt(view(p).prix) })))
    }),
  )
  $('import').disabled = !chosen.size || busy
  $('import').textContent = chosen.size ? `Importer ${nb(chosen.size, 'article')}` : 'Importer'
}

/** Catégorie et fournisseur proposés d'après la page : ceux du même nom, sinon à créer. */
function fillOptions() {
  const fill = (select, rows, name, empty, create) => {
    const same = name && sameName(rows, name)
    select.replaceChildren(
      el('option', { value: '', textContent: empty }),
      ...(name && !same ? [el('option', { value: 'new', textContent: `Créer « ${name} »` })] : []),
      ...[...rows].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((r) => el('option', { value: r.uuid, textContent: r.nom })),
    )
    select.value = same ? same.uuid : create && name ? 'new' : ''
  }
  fill($('categorie'), catalog.categories, page?.rayon, 'Sans catégorie', false)
  fill($('fournisseur'), catalog.fournisseurs, page?.boutique, 'Sans fournisseur', true)
  render()
}

// --- Photos : réduites comme dans l'application (640 px, JPEG), sur fond blanc car le JPEG n'a pas de transparence
async function photo(url) {
  const res = await fetch(url, { credentials: 'omit' })
  if (!res.ok) throw new Error('image')
  const bitmap = await createImageBitmap(await res.blob())
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height))
  const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) })
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.7)
}

// --- Import
async function runImport() {
  const list = [...chosen.values()]
  // D'abord, et sans attendre : Firefox n'accepte la demande d'accès aux images que pendant le clic.
  const withPhotos = $('photos').checked
  const origins = withPhotos ? [...new Set(list.filter((p) => p.image).map((p) => `${new URL(p.image).origin}/*`))] : []
  const asked = origins.length ? browser.permissions.request({ origins }).catch(() => false) : Promise.resolve(true)

  busy = true
  showError(null)
  render()
  const done = { new: 0, price: 0, refused: 0, sansPhoto: 0 }
  try {
    await asked
    $('status').textContent = 'Lecture du catalogue…'
    await loadCatalog() // quelqu'un du foyer a pu ajouter les mêmes articles entre-temps

    /** Élément lié (catégorie, marque, fournisseur) : existant, ou créé une seule fois avec l'article qui en a besoin. */
    const created = { categories: [], marques: [], fournisseurs: [] }
    const ensure = (key, nom) => {
      const clean = tidyName(nom)
      if (!clean) return null
      const old = sameName(catalog[key], clean)
      if (old) return old.uuid
      const r = { uuid: crypto.randomUUID(), nom: clean }
      catalog[key].push(r)
      created[key].push(r)
      return r.uuid
    }
    const pick = (key, value, nom) => (value === 'new' ? ensure(key, nom) : value || null)

    for (let i = 0; i < list.length; i += LOT) {
      $('status').textContent = `Import en cours : ${i} sur ${list.length}…`
      for (const key of Object.keys(created)) created[key] = []
      const lot = []
      for (const p of list.slice(i, i + LOT)) {
        const s = stateOf(p)
        const v = view(p)
        if (s.type === 'price') lot.push({ p, type: 'price', row: { uuid: s.old.uuid, nom: s.old.nom, prix: v.prix } })
        else if (s.type === 'new') {
          const { unite, poids } = packaging(p.nom, p.unite)
          let images = []
          if (withPhotos && p.image) {
            try {
              images = [await photo(p.image)]
            } catch {
              done.sansPhoto++
            }
          }
          const r = {
            uuid: crypto.randomUUID(), nom: v.nom, prix: v.prix, unite, poids, images,
            reference: p.reference || null, description: p.description || null,
            categorie_uuid: pick('categories', p.categorie, p.rayon),
            fournisseur_uuid: pick('fournisseurs', p.fournisseur, p.boutique),
            marque_uuid: p.marque ? ensure('marques', p.marque) : knownBrand(p.nom, catalog.marques)?.uuid ?? null,
          }
          lot.push({ p, type: 'new', row: r })
          catalog.articles.push({ ...r, user_id: session.user.id }) // deux fois le même produit dans la sélection
        } else chosen.delete(p.key)
      }
      if (!lot.length) continue
      const related = Object.fromEntries(Object.entries(created).filter(([, rows]) => rows.length))
      const res = await call('POST', '/sync', { ...related, articles: lot.map((x) => x.row) })
      const saved = new Map((res.articles ?? []).map((a) => [a.uuid, a]))
      for (const { p, type, row: r } of lot) {
        const ok = Number(saved.get(r.uuid)?.prix) === r.prix
        done[ok ? type : 'refused']++
        if (ok) chosen.delete(p.key)
      }
      for (const key of Object.keys(catalog)) if (res[key]) catalog[key] = res[key]
    }
    $('status').textContent = [
      done.new && `${nb(done.new, 'article')} ajouté${done.new > 1 ? 's' : ''}`,
      done.price && `${done.price} prix mis à jour`,
      done.refused && `${nb(done.refused, 'article')} refusé${done.refused > 1 ? 's' : ''} par le serveur`,
      done.sansPhoto && `${done.sansPhoto} sans photo (image inaccessible)`,
    ].filter(Boolean).join(', ') || 'Rien à importer : tout est déjà au catalogue.'
  } catch (e) {
    const faits = done.new + done.price
    $('status').textContent = faits ? `Import interrompu après ${nb(faits, 'article')}. Les autres restent choisis.` : ''
    showError(e)
    await loadCatalog().catch(() => {})
  } finally {
    busy = false
    fillOptions()
  }
}

// --- Démarrage
function showLogin() {
  $('login').hidden = false
  $('main').hidden = $('footer').hidden = true
  $('login').elements.api.value = session.api
}

async function start() {
  showError(null)
  $('login').hidden = true
  $('main').hidden = $('footer').hidden = false
  $('who').textContent = `Connecté : ${session.user?.name ?? ''}.`
  if (session.user?.role === 'lecteur') {
    $('footer').querySelector('.primary').hidden = true
    notice('Votre compte est en lecture seule : il ne peut pas ajouter d’articles au catalogue commun.')
    return
  }
  $('footer').querySelector('.primary').hidden = false
  notice('Lecture du catalogue…')
  await loadCatalog()
  page = null
  await readPage()
}

$('login').addEventListener('submit', async (ev) => {
  ev.preventDefault()
  const f = ev.target.elements
  showError(null)
  try {
    await saveSession({ api: f.api.value.trim().replace(/\/+$/, ''), token: '', user: null })
    const { token, user } = await call('POST', '/login', { email: f.email.value.trim(), password: f.password.value })
    f.password.value = ''
    await saveSession({ token, user })
    await start()
  } catch (e) {
    showError(e)
  }
})
$('logout').addEventListener('click', async () => {
  await call('POST', '/logout').catch(() => {})
  await saveSession({ token: '', user: null })
  chosen.clear()
  edits.clear()
  page = null
  catalog = { categories: [], marques: [], fournisseurs: [], articles: [] }
  render() // rien du compte précédent ne doit rester affiché
  $('status').textContent = ''
  showError(null)
  showLogin()
})
$('reload').addEventListener('click', () => {
  showError(null)
  if (session.token && !busy) void start().catch(showError)
})
$('allow').addEventListener('click', async (ev) => {
  if (await browser.permissions.request({ origins: [`${ev.currentTarget.dataset.origin}/*`] })) await readPage()
})
$('all').addEventListener('change', (ev) => {
  for (const p of page?.produits ?? []) if (importable(stateOf(p))) choose(p, ev.target.checked)
  render()
})
/** Changer la catégorie ou le fournisseur s'applique aux articles déjà choisis sur cette page. */
for (const id of ['categorie', 'fournisseur']) {
  $(id).addEventListener('change', () => {
    for (const p of page?.produits ?? []) if (chosen.has(p.key)) choose(p, true)
    render()
  })
}
$('import').addEventListener('click', runImport)

const canRead = () => session.token && !busy && session.user?.role !== 'lecteur'
/** Ne pas redessiner la liste pendant que l'on corrige un nom ou un prix. */
const typing = () => document.activeElement?.matches?.('li input:not([type="checkbox"])')
browser.runtime.onMessage.addListener((m) => {
  if (canRead() && (m?.type === 'bubo:refresh' || (m?.type === 'bubo:changed' && !typing()))) void readPage()
})
browser.tabs.onActivated.addListener(() => canRead() && !fixedTab && void readPage())
browser.tabs.onUpdated.addListener((id, info, tab) => {
  if (canRead() && info.status === 'complete' && (fixedTab ? id === fixedTab : tab.active)) void readPage()
})

const stored = await browser.storage.local.get('session')
session = { ...session, ...stored.session }
if (session.token) await start().catch(showError)
else showLogin()
