import { decodeCsv, normalizeText, parseCsv, toRecords } from './csv'
import { MAX_IMPORT_ROWS, planImport, type ImportType as CatalogType } from './importPlan'
import { articleKey, planExpenses } from './importExpenses'
import { canCreate } from './permissions'
import { addMany, visible } from './store'

export type ImportType = CatalogType | 'depenses'

export interface ImportSummary {
  type: ImportType
  created: number
  skipped: number
  createdMarques: number
  createdFournisseurs: number
  createdCategories: number
  createdArticles: number
  errors: string[]
  warnings: string[]
}

export const IMPORT_COLUMNS: Record<ImportType, string> = {
  depenses: 'date (AAAA-MM-JJ ou JJ/MM/AAAA) ; designation ; boutique ; prix ; quantite ; montant ; categorie',
  marques: 'nom ; description ; logo (adresse http)',
  fournisseurs: 'nom ; description ; logo (adresse http)',
  articles:
    'nom ; prix ; reference ; unite ; poids ; description ; caracteristiques ; categorie ; marque ; fournisseur ; images (adresses http séparées par |)',
}

export const MAX_FILE_BYTES = 2 * 1024 * 1024

/** Lignes décodées d'un fichier CSV, sans rien importer (pour afficher un aperçu). */
export function countRecords(buffer: ArrayBuffer) {
  return toRecords(parseCsv(decodeCsv(buffer))).length
}

/**
 * Importe un fichier CSV dans le stockage local (il part ensuite au serveur à la synchronisation).
 * Les lignes déjà présentes sont ignorées ; les marques et fournisseurs inconnus cités par des articles sont créés.
 */
export async function importCsv(type: ImportType, buffer: ArrayBuffer): Promise<ImportSummary> {
  if (!canCreate(type)) throw new Error('Votre rôle (lecteur) ne permet pas d\'ajouter des données communes.')
  if (buffer.byteLength > MAX_FILE_BYTES) throw new Error('Fichier trop volumineux (2 Mo maximum).')

  const records = toRecords(parseCsv(decodeCsv(buffer)))
  if (!records.length) {
    throw new Error('Le fichier est vide ou ne contient que la ligne d\'en-tête.')
  }
  if (records.length > MAX_IMPORT_ROWS) {
    throw new Error(`Trop de lignes (${records.length}). Limite : ${MAX_IMPORT_ROWS} par import.`)
  }

  if (type === 'depenses') return importExpenses(records)

  const parNom = (key: 'marques' | 'fournisseurs' | 'categories') =>
    visible(key).map((r) => ({ uuid: r.uuid, nom: String(r.nom ?? '') }))

  const plan = planImport(type as CatalogType, records, {
    marques: parNom('marques'),
    fournisseurs: parNom('fournisseurs'),
    categories: parNom('categories'),
    articles: visible('articles').map((r) => ({
      nom: String(r.nom ?? ''),
      marque_uuid: (r.marque_uuid as string | null | undefined) ?? null,
      fournisseur_uuid: (r.fournisseur_uuid as string | null | undefined) ?? null,
    })),
  })

  const summary: ImportSummary = {
    type,
    created: 0,
    skipped: plan.skipped,
    createdMarques: 0,
    createdFournisseurs: 0,
    createdCategories: 0,
    createdArticles: 0,
    errors: plan.errors,
    warnings: plan.warnings,
  }

  if (type === 'articles') {
    if (plan.newMarques.length) {
      await addMany('marques', plan.newMarques.map((nom) => ({ nom, description: null, logo: null })))
      summary.createdMarques = plan.newMarques.length
    }
    if (plan.newFournisseurs.length) {
      await addMany('fournisseurs', plan.newFournisseurs.map((nom) => ({ nom, description: null, logo: null })))
      summary.createdFournisseurs = plan.newFournisseurs.length
    }

    if (plan.newCategories.length) {
      await addMany('categories', plan.newCategories.map((nom) => ({ nom, description: null })))
      summary.createdCategories = plan.newCategories.length
    }

    const uuidParNom = (key: 'marques' | 'fournisseurs' | 'categories') =>
      new Map(visible(key).map((r) => [normalizeText(String(r.nom)), r.uuid]))
    const marques = uuidParNom('marques')
    const fournisseurs = uuidParNom('fournisseurs')
    const categories = uuidParNom('categories')

    await addMany(
      'articles',
      plan.rows.map(({ marque, fournisseur, categorie, ...article }) => ({
        ...article,
        categorie_uuid: categorie ? (categories.get(normalizeText(categorie)) ?? null) : null,
        marque_uuid: marque ? (marques.get(normalizeText(marque)) ?? null) : null,
        fournisseur_uuid: fournisseur ? (fournisseurs.get(normalizeText(fournisseur)) ?? null) : null,
      })),
    )
  } else {
    await addMany(type as CatalogType, plan.rows)
  }

  summary.created = plan.rows.length
  return summary
}

/** Importe des dépenses générales : crée au passage les articles, boutiques et catégories qui n'existent pas. */
async function importExpenses(records: ReturnType<typeof toRecords>): Promise<ImportSummary> {
  const plan = planExpenses(records, {
    articles: visible('articles').map((r) => ({ uuid: r.uuid, nom: String(r.nom ?? '') })),
    fournisseurs: visible('fournisseurs').map((r) => ({ nom: String(r.nom ?? '') })),
    categories: visible('categories').map((r) => ({ nom: String(r.nom ?? '') })),
    depenses: visible('depenses').map((r) => ({
      article_uuid: String(r.article_uuid ?? ''),
      date: String(r.date ?? ''),
      montant: r.montant,
      quantite: r.quantite,
    })),
  })

  const summary: ImportSummary = {
    type: 'depenses',
    created: 0,
    skipped: plan.skipped,
    createdMarques: 0,
    createdFournisseurs: plan.newFournisseurs.length,
    createdCategories: plan.newCategories.length,
    createdArticles: plan.newArticles.length,
    errors: plan.errors,
    warnings: plan.warnings,
  }
  if (!plan.rows.length) return summary

  if (plan.newFournisseurs.length) {
    await addMany('fournisseurs', plan.newFournisseurs.map((nom) => ({ nom, description: null, logo: null })))
  }
  if (plan.newCategories.length) {
    await addMany('categories', plan.newCategories.map((nom) => ({ nom, description: null })))
  }

  const parNom = (key: 'fournisseurs' | 'categories') =>
    new Map(visible(key).map((r) => [normalizeText(String(r.nom)), r.uuid as string]))
  const fournisseurs = parNom('fournisseurs')
  const categories = parNom('categories')

  const articles = new Map(visible('articles').map((r) => [articleKey(String(r.nom ?? '')), r.uuid as string]))
  const created = await addMany(
    'articles',
    plan.newArticles.map((a) => ({
      nom: a.nom,
      prix: a.prix,
      description: null,
      images: [],
      marque_uuid: null,
      fournisseur_uuid: a.fournisseur ? (fournisseurs.get(normalizeText(a.fournisseur)) ?? null) : null,
      categorie_uuid: a.categorie ? (categories.get(normalizeText(a.categorie)) ?? null) : null,
    })),
  )
  plan.newArticles.forEach((a, i) => articles.set(a.key, created[i].uuid))

  await addMany(
    'depenses',
    plan.rows.map((r) => ({
      article_uuid: articles.get(r.articleKey)!,
      categorie_uuid: r.categorie ? (categories.get(normalizeText(r.categorie)) ?? null) : null,
      quantite: r.quantite,
      montant: r.montant,
      mode_paiement: null,
      date: r.date,
    })),
  )

  summary.created = plan.rows.length
  return summary
}
