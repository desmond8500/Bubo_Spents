import { ref } from 'vue'
import {
  calendarNumberOutline, calendarOutline, cardOutline, cartOutline, checkboxOutline, giftOutline, peopleOutline, personOutline,
  pricetagOutline, receiptOutline, swapHorizontalOutline, trendingUpOutline,
} from 'ionicons/icons'
import { rowLook, type Look } from './categories'
import { normalizeText } from './csv'
import { entityByKey, periodeLabel, type EntityKey, type Row } from './entities'
import { chefHat } from './icons'
import { compareRecent, sortByLabel } from './sorting'
import { lookup, visible } from './store'

/** Recherche dans toutes les données de l'appareil (fonctionne sans connexion). */
export const searchQuery = ref('')

/** Rubriques cherchées, dans l'ordre d'affichage ; `to` : la liste qui contient l'élément. */
const SECTIONS: Array<{ key: EntityKey; title: string; icon: string; to: string }> = [
  { key: 'evenements', title: 'Événements', icon: calendarNumberOutline, to: '/tabs/depenses/evenements' },
  { key: 'emprunts', title: 'Emprunts et prêts', icon: swapHorizontalOutline, to: '/tabs/emprunts' },
  { key: 'personnes', title: 'Personnes', icon: personOutline, to: '/tabs/emprunts/personnes' },
  { key: 'depenses', title: 'Dépenses générales', icon: peopleOutline, to: '/tabs/depenses' },
  { key: 'depenses_personnelles', title: 'Dépenses personnelles', icon: cardOutline, to: '/tabs/depenses/perso' },
  { key: 'charges', title: 'Charges mensuelles', icon: calendarOutline, to: '/tabs/depenses/charges' },
  { key: 'revenus', title: 'Revenus', icon: trendingUpOutline, to: '/tabs/revenus' },
  { key: 'depenses_evenements', title: "Dépenses d'événement", icon: receiptOutline, to: '/tabs/depenses/evenements' },
  { key: 'participations_evenements', title: 'Participations', icon: giftOutline, to: '/tabs/depenses/evenements' },
  { key: 'taches_evenements', title: "Listes d'événement", icon: checkboxOutline, to: '/tabs/depenses/evenements' },
  { key: 'achats', title: 'Achats à faire', icon: cartOutline, to: '/tabs/achats' },
  { key: 'articles', title: 'Articles', icon: pricetagOutline, to: '/tabs/catalogue/articles' },
  { key: 'recettes', title: 'Recettes', icon: chefHat, to: '/tabs/cuisine/recettes' },
]

const personnesDe = (r: Row) =>
  (Array.isArray(r.parts) ? r.parts : []).map((p: any) => lookup('personnes', p?.personne_uuid)?.nom).filter(Boolean) as string[]

/** « 12 décembre 2026 » : on cherche souvent le mois en toutes lettres. */
const dateLongue = (v: unknown) => {
  const [y, m, j] = String(v).slice(0, 10).split('-').map(Number)
  return y && m && j ? new Date(y, m - 1, j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}

/** Tout ce qu'une ligne contient de lisible : textes, notes, choix, dates et noms des éléments liés. */
function textOf(key: EntityKey, r: Row): string {
  const def = entityByKey(key)
  const parts: unknown[] = [def.label(r, lookup), r.personne_nom, r.proprietaire?.name, ...personnesDe(r)]
  for (const f of def.fields) {
    const v = r[f.key]
    if (v == null || v === '') continue
    if (f.type === 'text' || f.type === 'textarea') parts.push(v)
    else if (f.type === 'date') parts.push(periodeLabel(v), dateLongue(v), String(v).slice(0, 10))
    else if (f.type === 'ref') {
      const cible = lookup(f.ref!, v)
      if (cible) parts.push(entityByKey(f.ref!).label(cible, lookup))
    } else if (f.type === 'select' || f.type === 'multi') {
      for (const x of Array.isArray(v) ? v : [v]) parts.push(f.options?.find((o) => o.value === x)?.label)
    }
  }
  return normalizeText(parts.filter(Boolean).join(' '))
}

const amountsOf = (r: Row) =>
  [r.montant, r.montant_prevu, r.montant_estime, r.prix, r.budget].filter((v) => v != null && v !== '' && Number(v) > 0).map((v) => String(Number(v)))

/** « 6500 », « 6 500 » ou « 6 500 F » : recherche par montant. */
function amountQuery(q: string) {
  const m = /^(\d[\d\s]*(?:[.,]\d+)?)\s*(?:f|fcfa|f cfa)?$/.exec(q)
  return m ? m[1].replace(/\s/g, '').replace(',', '.') : ''
}

export interface SearchHit {
  row: Row
  title: string
  subtitle: string
  amount: number | null
  /** Photo de l'article, sinon icône de la catégorie (dépenses et charges). */
  thumb: string | null
  look: Look | null
}
export interface SearchGroup {
  key: EntityKey
  title: string
  icon: string
  to: string
  hits: SearchHit[]
}

const hitOf = (key: EntityKey, row: Row): SearchHit => {
  const def = entityByKey(key)
  let subtitle = def.subtitle?.(row, lookup) ?? ''
  if (key === 'emprunts') subtitle = [row.sens === 'pret' ? 'Prêté' : 'Emprunté', personnesDe(row).join(', '), subtitle].filter(Boolean).join(' · ')
  if (key === 'charges') subtitle = [`Le ${Number(String(row.date_debut).slice(8, 10))} du mois`, subtitle].filter(Boolean).join(' · ')
  const title = key === 'participations_evenements' && row.personne_nom ? row.personne_nom : def.label(row, lookup)
  return {
    row, title, subtitle,
    amount: def.amount ? def.amount(row) || null : null,
    thumb: key === 'depenses' ? lookup('articles', row.article_uuid)?.images?.[0] ?? null : null,
    look: rowLook(key, row),
  }
}

/** Résultats par rubrique, les plus récents d'abord (ordre alphabétique sans date). Tous les mots doivent être trouvés. */
export function search(text: string): SearchGroup[] {
  const q = normalizeText(text.replace(/[\u00a0\u202f]/g, ' '))
  if (q.length < 2) return []
  const montant = amountQuery(q)
  const mots = q.split(/\s+/)
  const match = (key: EntityKey, r: Row) => {
    if (montant && amountsOf(r).some((a) => a === montant || (montant.length >= 3 && a.startsWith(montant)))) return true
    const t = textOf(key, r)
    return montant && /\s/.test(q) ? t.includes(q) : mots.every((m) => t.includes(m))
  }
  return SECTIONS.map(({ key, ...s }) => {
    const rows = visible(key).filter((r) => match(key, r))
    const dated = entityByKey(key).fields.some((f) => f.key === 'date')
    const sorted = dated ? rows.sort(compareRecent) : sortByLabel(rows, (r) => entityByKey(key).label(r, lookup))
    return { key, ...s, hits: sorted.map((r) => hitOf(key, r)) }
  }).filter((g) => g.hits.length)
}
