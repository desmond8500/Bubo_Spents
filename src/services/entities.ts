import { peopleOutline, personOutline } from 'ionicons/icons'
import { settings } from './settings'

export type EntityKey =
  | 'budgets'
  | 'categories'
  | 'depenses'
  | 'depenses_personnelles'
  | 'revenus'
  | 'emprunts'
  | 'articles'
  | 'marques'
  | 'fournisseurs'
  | 'recettes'
  | 'personnes'
  | 'remboursements'
  | 'evenements'
  | 'depenses_evenements'
  | 'participations_evenements'
  | 'taches_evenements'
  | 'achats'
  | 'charges'

export interface SelectOption {
  value: string
  label: string
}

export interface Field {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'ref' | 'select' | 'multi' | 'toggle' | 'image' | 'images' | 'parts'
  ref?: EntityKey
  /** Liste fixe de choix (types "select" et "multi" : plusieurs choix possibles). */
  options?: SelectOption[]
  /** Libellé qui dépend des autres champs (ex. « Poids (kg) » ou « Volume (l) » selon l'unité). */
  labelFor?: (form: Record<string, any>) => string
  required?: boolean
  default?: any
  /** Type "ref" : propose un bouton pour créer l'élément lié sans quitter le formulaire. */
  quickAdd?: boolean
  /** Champ affiché seulement quand la condition est vraie (ex. date de remboursement). */
  showIf?: (form: Record<string, any>) => boolean

  // --- Présentation dans le formulaire
  /** Titre du bloc qui regroupe le champ (les champs d'un même titre forment une carte). */
  section?: string
  /** Champ court : deux champs « half » consécutifs partagent une ligne. */
  half?: boolean
  /** Date à venir (échéance) : pas de raccourcis « Aujourd'hui » et « Hier ». */
  future?: boolean
  /** Montant mis en avant : grand chiffre, devise affichée. */
  emphasis?: boolean
  /** Liste courte affichée en pastilles plutôt qu'en menu déroulant. */
  chips?: boolean
  /** Nombre avec boutons − et +. */
  stepper?: boolean
  /** Champ secondaire : replié sous « Plus de détails » tant qu'il est vide. */
  advanced?: boolean
  placeholder?: string
  /** Champ calculé : affiché mais non modifiable quand la condition est vraie (ex. montant = somme des parts). */
  readonlyIf?: (form: Record<string, any>) => boolean
}

export interface Row {
  uuid: string
  synced: boolean
  updated_at: string
  [field: string]: any
}

export type Lookup = (key: EntityKey, uuid: string | null | undefined) => Row | undefined

/** Couleur d'un montant ; sans teinte, une dépense garde la couleur du texte (le rouge signale un problème). */
export type Tone = 'success' | 'danger' | 'secondary' | 'medium'

export interface EntityDef {
  key: EntityKey
  title: string
  /** Nom d'un élément, pour le titre du formulaire (« Nouvelle dépense », « Modifier l'article »). */
  noun?: { label: string; feminine?: boolean }
  /** Donnée commune : visible par tous les utilisateurs (sinon privée). */
  shared?: boolean
  /** Donnée commune que tout membre peut modifier, même les lignes des autres (liste d'achats du foyer). */
  collaborative?: boolean
  /** Distingue visuellement le type de dépense (icône colorée + libellé). */
  kind?: { label: string; icon: string; tone: 'primary' | 'secondary' }
  fields: Field[]
  label: (row: Row, lookup: Lookup) => string
  subtitle?: (row: Row, lookup: Lookup) => string
  image?: (row: Row) => string | null
  /** Montant affiché à droite de la ligne, coloré selon `tone`. */
  amount?: (row: Row) => number
  tone?: Tone
  /** Ligne « soldée » (ex. emprunt remboursé) : montant barré et atténué. */
  done?: (row: Row) => boolean
  /** Page vers laquelle revient la flèche de retour (pages hors onglets). */
  back?: string
  /** Affiche un champ de recherche au-dessus de la liste. */
  searchable?: boolean
  /** Permet de dupliquer une ligne (glisser la ligne). */
  duplicable?: boolean
}

export const fmt = (n: unknown) => {
  const s = new Intl.NumberFormat('fr-FR').format(Number(n) || 0)
  return settings.currency.trim() ? `${s} ${settings.currency.trim()}` : s
}

/** Montant court pour les gros chiffres des maquettes : « 275 000 F » quand la devise est le franc CFA. */
export const fmtShort = (n: unknown) => {
  const s = new Intl.NumberFormat('fr-FR').format(Number(n) || 0)
  const cur = settings.currency.trim()
  if (!cur) return s
  return /^(f\s?cfa|xof|cfa)$/i.test(cur) ? `${s} F` : `${s} ${cur}`
}

const join = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(' · ')

/** Modes de paiement (mêmes valeurs que sur le serveur). */
export const MODES_PAIEMENT: SelectOption[] = [
  { value: 'orange_money', label: 'Orange Money' },
  { value: 'wave', label: 'Wave' },
  { value: 'espece', label: 'Espèces' },
  { value: 'virement', label: 'Transfert bancaire' },
  { value: 'cheque', label: 'Chèque' },
]

export const modeLabel = (value: unknown) => MODES_PAIEMENT.find((m) => m.value === value)?.label ?? ''

export const UNITES: SelectOption[] = [
  { value: 'piece', label: 'Pièce' },
  { value: 'kg', label: 'Kilogramme (kg)' },
  { value: 'g', label: 'Gramme (g)' },
  { value: 'l', label: 'Litre (l)' },
  { value: 'ml', label: 'Millilitre (ml)' },
  { value: 'm', label: 'Mètre (m)' },
  { value: 'paquet', label: 'Paquet' },
  { value: 'carton', label: 'Carton' },
  { value: 'sac', label: 'Sac' },
  { value: 'boite', label: 'Boîte' },
]
/** Le champ « poids » prend le nom de la grandeur mesurée par l'unité choisie. */
const poidsLabel = (form: Record<string, any>) => {
  switch (form.unite) {
    case 'kg': return 'Poids (kg)'
    case 'g': return 'Poids (g)'
    case 'l': return 'Volume (l)'
    case 'ml': return 'Volume (ml)'
    case 'm': return 'Longueur (m)'
    case 'piece': case 'paquet': case 'carton': case 'sac': case 'boite': return 'Poids (kg)'
    default: return 'Poids'
  }
}

/** Recettes : moments du repas (mêmes valeurs que sur le serveur). */
export const MOMENTS: SelectOption[] = [
  { value: 'petit_dejeuner', label: 'Petit-déjeuner' },
  { value: 'dejeuner', label: 'Déjeuner' },
  { value: 'diner', label: 'Dîner' },
  { value: 'fete', label: 'Fête' },
]
export const TYPES_PLAT: SelectOption[] = [
  { value: 'entree', label: 'Entrée' },
  { value: 'plat', label: 'Plat' },
  { value: 'dessert', label: 'Dessert' },
  { value: 'boisson', label: 'Boisson' },
  { value: 'gouter', label: 'Goûter' },
]
export const DIFFICULTES: SelectOption[] = [
  { value: 'facile', label: 'Facile' },
  { value: 'moyen', label: 'Moyen' },
  { value: 'difficile', label: 'Difficile' },
]
const optionLabel = (list: SelectOption[], value: unknown) => list.find((o) => o.value === value)?.label ?? ''
export const momentLabel = (value: unknown) => optionLabel(MOMENTS, value)
export const typePlatLabel = (value: unknown) => optionLabel(TYPES_PLAT, value)
export const difficulteLabel = (value: unknown) => optionLabel(DIFFICULTES, value)
/** « 1 h 30 », « 45 min ». */
export const dureeLabel = (minutes: unknown) => {
  const m = Number(minutes)
  if (!m) return ''
  const h = Math.floor(m / 60)
  return h ? `${h} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`
}

/** Emprunts : sens de l'argent. */
export const SENS: SelectOption[] = [
  { value: 'emprunt', label: 'On me prête' },
  { value: 'pret', label: 'Je prête' },
]

/** Événements : nature de l'événement (mêmes valeurs que sur le serveur). */
export const TYPES_EVENEMENT: SelectOption[] = [
  { value: 'mariage', label: 'Mariage' },
  { value: 'bapteme', label: 'Baptême' },
  { value: 'anniversaire', label: 'Anniversaire' },
  { value: 'fete', label: 'Fête' },
  { value: 'voyage', label: 'Voyage' },
  { value: 'ceremonie', label: 'Cérémonie' },
  { value: 'autre', label: 'Autre' },
]
export const typeEvenementLabel = (value: unknown) => TYPES_EVENEMENT.find((o) => o.value === value)?.label ?? ''

/** Charges mensuelles : type de dépense créé au paiement (mêmes valeurs que sur le serveur). */
export const DESTINATIONS_CHARGE: SelectOption[] = [
  { value: 'personnelle', label: 'Personnelle' },
  { value: 'generale', label: 'Générale' },
]

/** Listes d'un événement : tâches à faire, points à améliorer (mêmes valeurs que sur le serveur). */
export const LISTES_TACHE: SelectOption[] = [
  { value: 'a_faire', label: 'À faire' },
  { value: 'a_ameliorer', label: 'À améliorer' },
]

/** Participations à un événement : don en argent ou en nature (mêmes valeurs que sur le serveur). */
export const NATURES_DON: SelectOption[] = [
  { value: 'argent', label: 'Argent' },
  { value: 'nature', label: 'En nature' },
]

/** « 12 déc. 2026 » ou « 12 → 14 déc. 2026 » (dates AAAA-MM-JJ). */
export function periodeLabel(debut: unknown, fin?: unknown) {
  const d = (v: unknown) => {
    const [y, m, j] = String(v ?? '').slice(0, 10).split('-').map(Number)
    return y && m && j ? new Date(y, m - 1, j) : null
  }
  const a = d(debut)
  const b = d(fin)
  if (!a) return ''
  const long: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
  if (!b || b.getTime() === a.getTime()) return a.toLocaleDateString('fr-FR', long)
  return `${a.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} → ${b.toLocaleDateString('fr-FR', long)}`
}

/** Parts d'un emprunt renseignées (au moins une ligne avec une personne ou un montant). */
export const partsSaisies = (form: Record<string, any>) =>
  Array.isArray(form.parts) && form.parts.some((p: any) => p?.personne_uuid || Number(p?.montant))

const uniteLabel = (value: unknown) => UNITES.find((u) => u.value === value)?.label.replace(/ \(.*\)$/, '') ?? ''

const modeField: Field = {
  key: 'mode_paiement',
  label: 'Mode de paiement',
  type: 'select',
  options: MODES_PAIEMENT,
  chips: true,
  section: 'Paiement',
}
const dateField: Field = { key: 'date', label: 'Date', type: 'date', required: true, section: 'Paiement' }
const quantiteField: Field = {
  key: 'quantite', label: 'Quantité', type: 'number', required: true, default: 1, stepper: true, section: 'Montant',
}
const montantField: Field = { key: 'montant', label: 'Montant', type: 'number', required: true, emphasis: true, section: 'Montant' }

export const entities: EntityDef[] = [
  {
    key: 'budgets',
    title: 'Budget',
    noun: { label: 'crédit' },
    shared: true,
    back: '/tabs/resume',
    fields: [
      { key: 'montant', label: 'Montant du crédit', type: 'number', required: true, emphasis: true },
      { key: 'description', label: 'Description', type: 'text', placeholder: 'Ex. Budget de décembre' },
      { key: 'date', label: 'Date', type: 'date', required: true },
    ],
    label: (r) => r.description || 'Crédit du budget',
    subtitle: (r) => periodeLabel(r.date),
    amount: (r) => Number(r.montant),
    tone: 'success',
  },
  {
    key: 'categories',
    title: 'Catégories',
    noun: { label: 'catégorie', feminine: true },
    shared: true,
    back: '/tabs/catalogue',
    searchable: true,
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Alimentation' },
      // Commun au foyer : comparé aux dépenses générales du mois (services/caps).
      { key: 'plafond', label: 'Plafond par mois (facultatif)', type: 'number', placeholder: 'Ex. 100000' },
      { key: 'description', label: 'Description', type: 'textarea' },
    ],
    label: (r) => r.nom,
    subtitle: (r) => r.description ?? '',
  },
  {
    key: 'depenses',
    title: 'Dépenses générales',
    noun: { label: 'dépense générale', feminine: true },
    shared: true,
    kind: { label: 'Générale', icon: peopleOutline, tone: 'primary' },
    searchable: true,
    fields: [
      { key: 'article_uuid', label: 'Article', type: 'ref', ref: 'articles', required: true, quickAdd: true, section: 'Achat' },
      { key: 'categorie_uuid', label: 'Catégorie', type: 'ref', ref: 'categories', quickAdd: true, section: 'Achat' },
      quantiteField,
      montantField,
      modeField,
      dateField,
    ],
    label: (r, lookup) => lookup('articles', r.article_uuid)?.nom ?? 'Article supprimé',
    subtitle: (r, lookup) =>
      join(
        periodeLabel(r.date),
        Number(r.quantite) !== 1 && `x${r.quantite}`,
        lookup('categories', r.categorie_uuid)?.nom,
        modeLabel(r.mode_paiement),
      ),
    amount: (r) => Number(r.montant),
  },
  {
    key: 'depenses_personnelles',
    title: 'Dépenses perso',
    noun: { label: 'dépense perso', feminine: true },
    kind: { label: 'Perso', icon: personOutline, tone: 'secondary' },
    searchable: true,
    fields: [
      { key: 'designation', label: 'Désignation', type: 'text', required: true, section: 'Achat', placeholder: 'Ex. Taxi, coiffeur…' },
      { key: 'categorie_uuid', label: 'Catégorie', type: 'ref', ref: 'categories', quickAdd: true, section: 'Achat' },
      quantiteField,
      montantField,
      modeField,
      dateField,
    ],
    label: (r) => r.designation,
    subtitle: (r, lookup) =>
      join(
        periodeLabel(r.date),
        Number(r.quantite) !== 1 && `x${r.quantite}`,
        lookup('categories', r.categorie_uuid)?.nom,
        modeLabel(r.mode_paiement),
      ),
    amount: (r) => Number(r.montant),
  },
  {
    key: 'revenus',
    title: 'Revenus',
    noun: { label: 'revenu' },
    fields: [
      { ...montantField, section: undefined },
      { key: 'description', label: 'Description', type: 'text', required: true, placeholder: 'Ex. Salaire' },
      modeField,
      dateField,
    ],
    label: (r) => r.description,
    subtitle: (r) => join(periodeLabel(r.date), modeLabel(r.mode_paiement)),
    amount: (r) => Number(r.montant),
    tone: 'success',
  },
  {
    key: 'emprunts',
    title: 'Emprunts',
    noun: { label: 'emprunt' },
    fields: [
      { key: 'sens', label: 'Sens', type: 'select', options: SENS, chips: true, required: true, default: 'emprunt' },
      {
        ...montantField,
        section: undefined,
        labelFor: (form) => (partsSaisies(form) ? 'Montant (somme des parts)' : 'Montant'),
        readonlyIf: partsSaisies,
      },
      {
        key: 'description',
        label: 'Description',
        type: 'text',
        required: true,
        placeholder: 'Ex. Loyer de janvier',
      },
      {
        key: 'parts',
        label: 'Personnes',
        type: 'parts',
        ref: 'personnes',
        default: [{ personne_uuid: '', montant: '' }],
        section: 'Personnes',
        labelFor: (form) => (form.sens === 'pret' ? 'À qui je prête' : 'Qui me prête'),
      },
      modeField,
      dateField,
      { key: 'echeance', label: 'À rembourser le (facultatif)', type: 'date', default: '', future: true, section: 'Paiement' },
    ],
    label: (r) => r.description,
    // Le sous-titre (personnes, reste dû, échéance) est calculé par la page des emprunts (services/loans).
    subtitle: (r) => join(periodeLabel(r.date), modeLabel(r.mode_paiement)),
    amount: (r) => Number(r.montant),
    tone: 'secondary',
    done: (r) => !!r.rembourse,
  },
  {
    key: 'articles',
    title: 'Articles',
    noun: { label: 'article' },
    shared: true,
    back: '/tabs/catalogue',
    searchable: true,
    duplicable: true,
    fields: [
      { key: 'prix', label: 'Prix', type: 'number', required: true, emphasis: true },
      { key: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Riz parfumé 5 kg' },
      { key: 'categorie_uuid', label: 'Catégorie', type: 'ref', ref: 'categories', quickAdd: true },
      { key: 'unite', label: 'Unité', type: 'select', options: UNITES, half: true, section: 'Conditionnement' },
      { key: 'poids', label: 'Poids', type: 'number', labelFor: poidsLabel, half: true, section: 'Conditionnement' },
      // Bouton + pour créer une marque ou un fournisseur sans quitter l'article (une ligne chacun pour lui laisser la place).
      { key: 'marque_uuid', label: 'Marque', type: 'ref', ref: 'marques', quickAdd: true, section: 'Provenance' },
      { key: 'fournisseur_uuid', label: 'Fournisseur', type: 'ref', ref: 'fournisseurs', quickAdd: true, section: 'Provenance' },
      { key: 'images', label: 'Photos', type: 'images', section: 'Photos' },
      { key: 'reference', label: 'Référence', type: 'text', advanced: true, section: 'Détails' },
      { key: 'description', label: 'Description', type: 'textarea', advanced: true, section: 'Détails' },
      { key: 'caracteristiques', label: 'Caractéristiques', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r) => r.nom,
    subtitle: (r, lookup) =>
      join(
        r.reference,
        lookup('categories', r.categorie_uuid)?.nom,
        lookup('marques', r.marque_uuid)?.nom,
        lookup('fournisseurs', r.fournisseur_uuid)?.nom,
        uniteLabel(r.unite),
      ),
    image: (r) => r.images?.[0] ?? null,
    amount: (r) => Number(r.prix),
    tone: 'medium',
  },
  {
    key: 'marques',
    title: 'Marques',
    noun: { label: 'marque', feminine: true },
    shared: true,
    back: '/tabs/catalogue',
    searchable: true,
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'logo', label: 'Logo', type: 'image', section: 'Logo' },
    ],
    label: (r) => r.nom,
    subtitle: (r) => r.description ?? '',
    image: (r) => r.logo ?? null,
  },
  {
    key: 'fournisseurs',
    title: 'Fournisseurs',
    noun: { label: 'fournisseur' },
    shared: true,
    back: '/tabs/catalogue',
    searchable: true,
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'logo', label: 'Logo', type: 'image', section: 'Logo' },
    ],
    label: (r) => r.nom,
    subtitle: (r) => r.description ?? '',
    image: (r) => r.logo ?? null,
  },
  {
    key: 'recettes',
    title: 'Recettes',
    noun: { label: 'recette', feminine: true },
    shared: true,
    back: '/tabs/cuisine',
    searchable: true,
    duplicable: true,
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Thiéboudienne' },
      { key: 'moments', label: 'Pour quel repas', type: 'multi', options: MOMENTS, required: true, section: 'Repas' },
      { key: 'type_plat', label: 'Type de plat', type: 'select', options: TYPES_PLAT, chips: true, section: 'Repas' },
      { key: 'personnes', label: 'Personnes', type: 'number', default: 4, stepper: true, section: 'Préparation' },
      { key: 'duree', label: 'Durée (min)', type: 'number', half: true, section: 'Préparation', placeholder: '45' },
      { key: 'difficulte', label: 'Difficulté', type: 'select', options: DIFFICULTES, half: true, section: 'Préparation' },
      {
        key: 'ingredients',
        label: 'Ingrédients',
        type: 'textarea',
        section: 'Ingrédients',
        placeholder: 'Un ingrédient par ligne\n1 kg de riz\n2 oignons',
      },
      {
        key: 'etapes',
        label: 'Étapes',
        type: 'textarea',
        section: 'Préparation pas à pas',
        placeholder: 'Une étape par ligne',
      },
      { key: 'images', label: 'Photos', type: 'images', section: 'Photos' },
      { key: 'description', label: 'Description', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r) => r.nom,
    subtitle: (r) =>
      join(
        (Array.isArray(r.moments) ? r.moments : []).map(momentLabel).join(', '),
        typePlatLabel(r.type_plat),
        dureeLabel(r.duree),
      ),
    image: (r) => r.images?.[0] ?? null,
  },
  {
    key: 'personnes',
    title: 'Personnes',
    noun: { label: 'personne', feminine: true },
    back: '/tabs/emprunts',
    searchable: true,
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Moussa' },
      { key: 'telephone', label: 'Téléphone', type: 'text', placeholder: 'Ex. 77 123 45 67' },
      { key: 'note', label: 'Note', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r) => r.nom,
    subtitle: (r) => r.telephone ?? '',
  },
  {
    key: 'remboursements',
    title: 'Remboursements',
    noun: { label: 'remboursement' },
    back: '/tabs/emprunts',
    fields: [
      { key: 'emprunt_uuid', label: 'Emprunt', type: 'ref', ref: 'emprunts', required: true, section: 'Emprunt' },
      { key: 'personne_uuid', label: 'Personne', type: 'ref', ref: 'personnes', section: 'Emprunt' },
      { ...montantField, section: 'Versement' },
      { ...modeField, section: 'Versement' },
      { ...dateField, section: 'Versement' },
      { key: 'note', label: 'Note', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r, lookup) => lookup('emprunts', r.emprunt_uuid)?.description ?? 'Emprunt supprimé',
    subtitle: (r, lookup) => join(lookup('personnes', r.personne_uuid)?.nom, periodeLabel(r.date), modeLabel(r.mode_paiement)),
    amount: (r) => Number(r.montant),
    tone: 'success',
  },
  {
    key: 'evenements',
    title: 'Événements',
    noun: { label: 'événement' },
    searchable: true,
    duplicable: true,
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Mariage de Fatou' },
      { key: 'type', label: 'Type', type: 'select', options: TYPES_EVENEMENT, chips: true },
      { key: 'date', label: 'Date', type: 'date', required: true, half: true, section: 'Quand et où' },
      { key: 'date_fin', label: 'Jusqu\'au', type: 'date', default: '', half: true, section: 'Quand et où' },
      { key: 'lieu', label: 'Lieu', type: 'text', section: 'Quand et où', placeholder: 'Ex. Thiès' },
      {
        key: 'budget',
        label: 'Budget prévu',
        type: 'number',
        emphasis: true,
        section: 'Budget',
        placeholder: 'Enveloppe totale (facultatif)',
      },
      { key: 'description', label: 'Description', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r) => r.nom,
    // Le sous-titre et le montant (payé, prévu) sont calculés par la page (services/events).
    subtitle: (r) => join(typeEvenementLabel(r.type), periodeLabel(r.date, r.date_fin), r.lieu),
  },
  {
    key: 'depenses_evenements',
    title: "Dépenses d'événement",
    noun: { label: 'dépense', feminine: true },
    back: '/tabs/depenses/evenements',
    fields: [
      { key: 'evenement_uuid', label: 'Événement', type: 'ref', ref: 'evenements', required: true, section: 'Dépense' },
      { key: 'designation', label: 'Désignation', type: 'text', required: true, section: 'Dépense', placeholder: 'Ex. Location de la salle' },
      { key: 'categorie_uuid', label: 'Catégorie', type: 'ref', ref: 'categories', quickAdd: true, section: 'Dépense' },
      { key: 'montant_prevu', label: 'Montant prévu', type: 'number', section: 'Prévision', placeholder: 'Estimation' },
      { key: 'effectuee', label: 'Déjà payée', type: 'toggle', section: 'Paiement' },
      { ...montantField, label: 'Montant payé', section: 'Paiement', showIf: (f) => !!f.effectuee },
      { ...modeField, section: 'Paiement', showIf: (f) => !!f.effectuee },
      { ...dateField, label: 'Date du paiement', section: 'Paiement', showIf: (f) => !!f.effectuee },
      { key: 'note', label: 'Note', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r) => r.designation,
    subtitle: (r, lookup) =>
      join(lookup('evenements', r.evenement_uuid)?.nom, lookup('categories', r.categorie_uuid)?.nom, r.effectuee ? periodeLabel(r.date) : 'Prévue'),
    amount: (r) => Number(r.effectuee ? r.montant : r.montant_prevu) || 0,
  },
  {
    key: 'participations_evenements',
    title: 'Participations',
    noun: { label: 'participation', feminine: true },
    back: '/tabs/depenses/evenements',
    fields: [
      { key: 'evenement_uuid', label: 'Événement', type: 'ref', ref: 'evenements', required: true, section: 'Don' },
      { key: 'personne_uuid', label: 'De la part de', type: 'ref', ref: 'personnes', quickAdd: true, section: 'Don' },
      { key: 'nature', label: 'Nature', type: 'select', options: NATURES_DON, chips: true, required: true, default: 'argent', section: 'Don' },
      {
        ...montantField,
        section: 'Montant',
        labelFor: (f) => (f.nature === 'nature' ? 'Valeur estimée' : 'Montant reçu'),
      },
      {
        key: 'description',
        label: 'Description',
        type: 'text',
        section: 'Montant',
        placeholder: 'Ex. 2 sacs de riz, pagnes…',
        showIf: (f) => f.nature === 'nature',
      },
      { ...modeField, section: 'Réception', showIf: (f) => f.nature !== 'nature' },
      { ...dateField, label: 'Date de réception', section: 'Réception' },
      { key: 'note', label: 'Note', type: 'textarea', advanced: true, section: 'Détails' },
    ],
    label: (r, lookup) => lookup('personnes', r.personne_uuid)?.nom ?? (r.description || 'Participation'),
    subtitle: (r) => join(r.nature === 'nature' ? r.description || 'En nature' : modeLabel(r.mode_paiement), periodeLabel(r.date)),
    amount: (r) => Number(r.montant) || 0,
    tone: 'success',
  },
  {
    key: 'taches_evenements',
    title: "Listes d'événement",
    noun: { label: 'tâche', feminine: true },
    back: '/tabs/depenses/evenements',
    fields: [
      { key: 'evenement_uuid', label: 'Événement', type: 'ref', ref: 'evenements', required: true, section: 'Quoi' },
      { key: 'liste', label: 'Liste', type: 'select', options: LISTES_TACHE, chips: true, required: true, default: 'a_faire', section: 'Quoi' },
      {
        key: 'titre',
        label: 'Tâche',
        labelFor: (f) => (f.liste === 'a_ameliorer' ? 'Point à améliorer' : 'Tâche'),
        type: 'text',
        required: true,
        section: 'Quoi',
        placeholder: 'Ex. Réserver la salle',
      },
      {
        key: 'faite',
        label: 'Faite',
        labelFor: (f) => (f.liste === 'a_ameliorer' ? 'Pris en compte' : 'Faite'),
        type: 'toggle',
        section: 'Suivi',
      },
      { key: 'echeance', label: 'Pour le', type: 'date', future: true, default: '', section: 'Suivi', showIf: (f) => f.liste !== 'a_ameliorer' },
      { key: 'note', label: 'Note', type: 'textarea', section: 'Détails', placeholder: 'Détails, idées, qui s’en charge…' },
    ],
    label: (r) => r.titre,
    subtitle: (r, lookup) => join(lookup('evenements', r.evenement_uuid)?.nom, r.liste === 'a_ameliorer' ? 'À améliorer' : 'À faire'),
    tone: 'medium',
  },
  {
    key: 'achats',
    title: 'Achats à faire',
    noun: { label: 'achat' },
    shared: true,
    collaborative: true,
    back: '/tabs/achats',
    fields: [
      // Un article du catalogue préremplit la désignation, le fournisseur et le prix estimé ; sinon, du texte libre.
      { key: 'article_uuid', label: 'Article du catalogue', type: 'ref', ref: 'articles', section: 'Quoi' },
      { key: 'designation', label: 'Désignation', type: 'text', section: 'Quoi', placeholder: 'Ex. Ampoules LED' },
      { key: 'quantite', label: 'Quantité', type: 'number', default: 1, half: true, section: 'Quoi' },
      { key: 'montant_estime', label: 'Prix estimé (total)', type: 'number', half: true, section: 'Quoi' },
      { key: 'fournisseur_uuid', label: 'Fournisseur', type: 'ref', ref: 'fournisseurs', quickAdd: true, section: 'Où' },
      { key: 'urgent', label: 'Urgent', type: 'toggle', section: 'Où' },
      { key: 'fait', label: 'Déjà acheté', type: 'toggle', section: 'Où' },
      { key: 'note', label: 'Note', type: 'textarea', advanced: true, section: 'Détails', placeholder: 'Taille, couleur, marque préférée…' },
    ],
    label: (r, lookup) => achatLabel(r, lookup),
    subtitle: (r, lookup) => join(lookup('fournisseurs', r.fournisseur_uuid)?.nom, Number(r.quantite) > 1 ? `x${r.quantite}` : '', r.note),
    amount: (r) => Number(r.montant_estime) || 0,
    tone: 'medium',
    done: (r) => !!r.fait,
  },
  {
    key: 'charges',
    title: 'Charges mensuelles',
    noun: { label: 'charge mensuelle', feminine: true },
    searchable: true,
    fields: [
      // Un article du catalogue préremplit la désignation, la catégorie et le montant (prix × quantité).
      { key: 'article_uuid', label: 'Article du catalogue (facultatif)', type: 'ref', ref: 'articles', quickAdd: true, section: 'Charge' },
      { key: 'designation', label: 'Désignation', type: 'text', required: true, section: 'Charge', placeholder: 'Ex. Loyer, internet, électricité…' },
      { key: 'categorie_uuid', label: 'Catégorie', type: 'ref', ref: 'categories', quickAdd: true, section: 'Charge' },
      quantiteField,
      montantField,
      { key: 'date_debut', label: 'Première échéance', type: 'date', required: true, half: true, section: 'Chaque mois' },
      { key: 'date_fin', label: "Jusqu'au", type: 'date', default: '', half: true, section: 'Chaque mois' },
      {
        key: 'destination', label: 'Type de dépense créé au paiement', type: 'select', options: DESTINATIONS_CHARGE, chips: true,
        required: true, default: 'personnelle', section: 'Paiement',
      },
      modeField,
      { key: 'note', label: 'Note', type: 'textarea', section: 'Note', placeholder: 'N° de contrat, à qui payer…' },
    ],
    label: (r) => r.designation,
    // Le sous-titre (échéance, payée ou non) est calculé par la page (services/charges).
    subtitle: (r, lookup) => join(lookup('categories', r.categorie_uuid)?.nom, r.note),
    amount: (r) => Number(r.montant),
    tone: 'medium',
  },
]

/** Nom d'un achat : sa désignation, sinon le nom de l'article choisi. */
export const achatLabel = (r: Row, lookup: Lookup) =>
  String(r.designation ?? '').trim() || lookup('articles', r.article_uuid)?.nom || 'Achat'

export const entityByKey = (key: EntityKey) => entities.find((e) => e.key === key)!
