import { normalizeText, type CsvRecord } from './csv'
import { parsePrice } from './importPlan'

/** Ce qui existe déjà dans l'application, pour ne rien créer en double. */
export interface ExistingExpenseData {
  articles: Array<{ uuid: string; nom: string }>
  fournisseurs: Array<{ nom: string }>
  categories: Array<{ nom: string }>
  depenses: Array<{ article_uuid: string; date: string; montant: number | string; quantite: number | string }>
}

export interface ExpenseRow {
  /** Clé normalisée de l'article (voir `articleKey`). */
  articleKey: string
  date: string
  quantite: number
  montant: number
  categorie: string
}

export interface NewArticle {
  key: string
  nom: string
  prix: number
  categorie: string
  fournisseur: string
}

export interface ExpensePlan {
  rows: ExpenseRow[]
  newArticles: NewArticle[]
  newFournisseurs: string[]
  newCategories: string[]
  skipped: number
  errors: string[]
  warnings: string[]
}

const COLUMNS = {
  date: ['date'],
  article: ['designation', 'article', 'nom', 'name'],
  fournisseur: ['boutique', 'fournisseur', 'supplier', 'shop'],
  prix: ['prix', 'prix unitaire', 'price'],
  quantite: ['quantite', 'quantity', 'qte'],
  montant: ['montant', 'total', 'amount'],
  categorie: ['categorie', 'category'],
}

const pick = (values: Record<string, string>, names: string[]) => {
  for (const n of names) if (values[n]) return values[n]
  return ''
}

/** Nom d'article comparé sans accents, casse, espaces en trop ni pluriel simple (« oignons » = « oignon »). */
export const articleKey = (nom: string) => {
  const k = normalizeText(nom).replace(/\s+/g, ' ')
  return k.length > 3 && k.endsWith('s') ? k.slice(0, -1) : k
}

/** « 2026-11-18 » ou « 18/11/2026 » → « 2026-11-18 » ; null si illisible. */
export function parseDate(raw: string): string | null {
  const s = raw.trim()
  let y: number, m: number, d: number
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s)
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else return null

  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  if (y < 2000 || y > 2100) return null
  return `${String(y)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const mostFrequent = (counts: Map<string, number>) => {
  let best = ''
  let max = 0
  for (const [value, n] of counts) {
    if (n > max) {
      best = value
      max = n
    }
  }
  return best
}

/**
 * Dépenses à créer à partir d'un fichier (une ligne = un achat). Les articles inconnus sont ajoutés au catalogue :
 * prix du dernier achat, boutique et catégorie les plus fréquentes. Relancer le même fichier ne crée rien :
 * un achat déjà présent (même article, date, quantité et montant) est ignoré, autant de fois qu'il existe.
 */
export function planExpenses(records: CsvRecord[], existing: ExistingExpenseData): ExpensePlan {
  const plan: ExpensePlan = { rows: [], newArticles: [], newFournisseurs: [], newCategories: [], skipped: 0, errors: [], warnings: [] }

  const keyOfUuid = new Map(existing.articles.map((a) => [a.uuid, articleKey(a.nom)]))
  const knownArticles = new Set(existing.articles.map((a) => articleKey(a.nom)))
  const knownFournisseurs = new Set(existing.fournisseurs.map((f) => normalizeText(f.nom)))
  const knownCategories = new Set(existing.categories.map((c) => normalizeText(c.nom)))

  const purchaseKey = (article: string, date: string, quantite: number, montant: number) =>
    `${article}|${date}|${quantite}|${montant}`
  const already = new Map<string, number>()
  for (const d of existing.depenses) {
    const article = keyOfUuid.get(d.article_uuid)
    if (!article) continue
    const k = purchaseKey(article, String(d.date), Number(d.quantite), Number(d.montant))
    already.set(k, (already.get(k) ?? 0) + 1)
  }

  const fresh = new Map<string, { nom: string; prix: number; date: string; fournisseurs: Map<string, number>; categories: Map<string, number> }>()
  const newFournisseurs = new Map<string, string>()
  const newCategories = new Map<string, string>()

  for (const { line, values } of records) {
    const nom = pick(values, COLUMNS.article).replace(/\s+/g, ' ').trim()
    if (!nom) {
      plan.errors.push(`Ligne ${line} : désignation manquante`)
      continue
    }
    if (nom.length > 255) {
      plan.errors.push(`Ligne ${line} : désignation trop longue (255 caractères maximum)`)
      continue
    }

    const dateBrute = pick(values, COLUMNS.date)
    const date = parseDate(dateBrute)
    if (!date) {
      plan.errors.push(`Ligne ${line} : date ${dateBrute ? `« ${dateBrute} » illisible (AAAA-MM-JJ ou JJ/MM/AAAA)` : 'manquante'}`)
      continue
    }

    const quantiteBrute = pick(values, COLUMNS.quantite)
    const quantite = quantiteBrute ? parsePrice(quantiteBrute) : 1
    if (quantite === null || quantite <= 0) {
      plan.errors.push(`Ligne ${line} : quantité « ${quantiteBrute} » invalide`)
      continue
    }

    const prixBrut = pick(values, COLUMNS.prix)
    const prixSaisi = prixBrut ? parsePrice(prixBrut) : null
    if (prixBrut && prixSaisi === null) {
      plan.errors.push(`Ligne ${line} : prix « ${prixBrut} » invalide`)
      continue
    }

    const montantBrut = pick(values, COLUMNS.montant)
    const montantSaisi = montantBrut ? parsePrice(montantBrut) : null
    if (montantBrut && montantSaisi === null) {
      plan.errors.push(`Ligne ${line} : montant « ${montantBrut} » invalide`)
      continue
    }
    const montant = montantSaisi ?? (prixSaisi !== null ? Math.round(prixSaisi * quantite * 100) / 100 : null)
    if (montant === null || montant <= 0) {
      plan.errors.push(`Ligne ${line} : montant manquant ou nul`)
      continue
    }
    const prix = prixSaisi && prixSaisi > 0 ? prixSaisi : Math.round((montant / quantite) * 100) / 100

    const fournisseur = pick(values, COLUMNS.fournisseur).trim()
    const categorie = pick(values, COLUMNS.categorie).trim()
    const article = articleKey(nom)

    // Achat déjà présent : on l'ignore (sans toucher au catalogue).
    const k = purchaseKey(article, date, quantite, montant)
    const left = already.get(k) ?? 0
    if (left > 0) {
      already.set(k, left - 1)
      plan.skipped++
      continue
    }

    if (fournisseur && !knownFournisseurs.has(normalizeText(fournisseur)) && !newFournisseurs.has(normalizeText(fournisseur))) {
      newFournisseurs.set(normalizeText(fournisseur), fournisseur)
    }
    if (categorie && !knownCategories.has(normalizeText(categorie)) && !newCategories.has(normalizeText(categorie))) {
      newCategories.set(normalizeText(categorie), categorie)
    }

    if (!knownArticles.has(article)) {
      const entry = fresh.get(article) ?? { nom, prix, date, fournisseurs: new Map(), categories: new Map() }
      if (date >= entry.date) {
        entry.prix = prix
        entry.date = date
      }
      if (fournisseur) entry.fournisseurs.set(fournisseur, (entry.fournisseurs.get(fournisseur) ?? 0) + 1)
      if (categorie) entry.categories.set(categorie, (entry.categories.get(categorie) ?? 0) + 1)
      fresh.set(article, entry)
    }

    plan.rows.push({ articleKey: article, date, quantite, montant, categorie })
  }

  plan.newArticles = [...fresh].map(([key, e]) => ({
    key,
    nom: e.nom,
    prix: e.prix,
    categorie: mostFrequent(e.categories),
    fournisseur: mostFrequent(e.fournisseurs),
  }))
  plan.newFournisseurs = [...newFournisseurs.values()]
  plan.newCategories = [...newCategories.values()]
  return plan
}
