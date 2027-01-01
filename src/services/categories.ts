import {
  airplaneOutline, basketOutline, busOutline, constructOutline, flashOutline, gameControllerOutline, giftOutline, heartOutline,
  homeOutline, medkitOutline, pawOutline, peopleOutline, pricetagOutline, restaurantOutline, schoolOutline, shirtOutline,
  sparklesOutline, walletOutline, waterOutline, wifiOutline,
} from 'ionicons/icons'
import { normalizeText } from './csv'
import type { EntityKey, Row } from './entities'
import { lookup } from './store'

/** Teintes des tuiles d'icône (couleurs dans theme/variables.css). */
export type Tone = 't-indigo' | 't-blue' | 't-green' | 't-pink' | 't-amber' | 't-violet'
export interface Look {
  icon: string
  tone: Tone
}

/**
 * Icône et couleur déduites du nom (sans accents, en minuscules) ; la première règle qui convient l'emporte.
 * Les mots courts sont délimités : « eau » ne doit pas reconnaître « cadeau » ni « bureau ».
 */
const RULES: Array<[RegExp, string, Tone]> = [
  [/cadeau|don\b|dons\b|ceremonie|fete|bapteme|mariage/, giftOutline, 't-pink'],
  [/restau|repas|cantine|fast.?food|\bcafe/, restaurantOutline, 't-amber'],
  [/alim|nourrit|\bcourses?\b|marche|epicerie|boisson|legume|viande|poisson|\briz\b|huile|\bpain\b|\blait\b/, basketOutline, 't-green'],
  [/transport|carbur|essence|taxi|voiture|\bbus\b|yango|uber|\bmoto/, busOutline, 't-blue'],
  [/internet|telephon|forfait|wifi|abonnement|numerique/, wifiOutline, 't-violet'],
  [/energie|electri|woyofal|senelec|\bgaz\b/, flashOutline, 't-amber'],
  [/\beaux?\b|sen.?eau/, waterOutline, 't-blue'],
  [/hygien|beaute|coiff|cosmet|savon/, sparklesOutline, 't-violet'],
  [/pharma|medic|hopital|clinique/, medkitOutline, 't-pink'],
  [/sante|soins?\b/, heartOutline, 't-pink'],
  [/ecole|scolar|etude|formation|\blivre/, schoolOutline, 't-blue'],
  [/vetement|habit|chaussure|couture|tissu/, shirtOutline, 't-violet'],
  [/loisir|\bjeux?\b|sortie|sport|cinema/, gameControllerOutline, 't-violet'],
  [/voyage|vacance|billet/, airplaneOutline, 't-blue'],
  [/repar|travaux|bricol|entretien|outil/, constructOutline, 't-amber'],
  [/famille|enfant|bebe/, peopleOutline, 't-pink'],
  [/animal|animaux|\bchat|\bchien/, pawOutline, 't-green'],
  [/epargne|banque|impot|assurance|frais/, walletOutline, 't-green'],
  [/maison|logement|loyer|menage|meuble/, homeOutline, 't-indigo'],
]
const TONES: Tone[] = ['t-indigo', 't-blue', 't-green', 't-pink', 't-amber', 't-violet']

/** Teinte toujours identique pour un même nom. */
export const toneOf = (nom: unknown): Tone =>
  TONES[[...String(nom ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length]

function guess(nom: unknown): Look | null {
  const rule = RULES.find(([re]) => re.test(normalizeText(String(nom ?? ''))))
  return rule ? { icon: rule[1], tone: rule[2] } : null
}

/** Apparence d'une catégorie ; une catégorie inconnue a une étiquette et sa propre couleur. */
export const categoryLook = (nom: unknown): Look => guess(nom) ?? { icon: pricetagOutline, tone: toneOf(nom) }

/** Catégorie d'une dépense ou d'une charge, sinon celle de son article. */
export const categoryOf = (r: Row) =>
  lookup('categories', r.categorie_uuid) ?? lookup('categories', lookup('articles', r.article_uuid)?.categorie_uuid)

/** Rubriques dont les lignes montrent l'icône de leur catégorie. */
const WITH_CATEGORY: EntityKey[] = ['depenses', 'depenses_personnelles', 'charges', 'depenses_evenements']

/** Apparence d'une ligne : sa catégorie, sinon ce que dit son nom (« Taxi ») ; null si rien ne permet de choisir. */
export function rowLook(key: EntityKey, r: Row): Look | null {
  if (!WITH_CATEGORY.includes(key)) return null
  const cat = categoryOf(r)
  return cat ? categoryLook(cat.nom) : guess(r.designation ?? lookup('articles', r.article_uuid)?.nom)
}
