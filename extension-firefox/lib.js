// Fonctions sans navigateur : prix, conditionnement, noms, comparaison avec le catalogue.

/** Minuscules sans accents, espaces réduits (comme dans l'application). */
const cache = new Map()
export function normalize(s) {
  const key = String(s ?? '')
  let out = cache.get(key)
  if (out === undefined) {
    out = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
    if (cache.size > 20000) cache.clear()
    cache.set(key, out) // chaque affichage compare tous les produits à tout le catalogue
  }
  return out
}

/** « 6 WRAPS BLE 370G » → « 6 Wraps ble 370g » ; un nom déjà en minuscules n'est pas touché. */
export function tidyName(name) {
  const s = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 255)
  if (!/\p{Lu}{2}/u.test(s) || /\p{Ll}{2}/u.test(s)) return s
  return s.toLowerCase().replace(/\p{L}/u, (c) => c.toUpperCase())
}

const MESURES = { kg: ['kg', 1], g: ['g', 1], gr: ['g', 1], l: ['l', 1], lt: ['l', 1], cl: ['ml', 10], ml: ['ml', 1] }

/** Unité et quantité lues dans le nom (« 370G », « 6X33CL »), sinon dans l'unité affichée par la boutique. */
export function packaging(name, unitLabel) {
  const s = normalize(name).replace(/,(\d)/g, '.$1')
  const m = /(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|gr|g|cl|ml|lt|l)(?![a-z])/.exec(s)
  if (m) {
    const [unite, facteur] = MESURES[m[3]]
    const poids = Math.round((Number(m[1]) || 1) * Number(m[2]) * facteur * 1000) / 1000
    if (poids > 0 && poids <= 9999999) return { unite, poids }
  }
  const u = normalize(unitLabel).replace(/[^a-z]/g, '')
  if (/(?:\/|au |le )\s*kg\b|(?:^|\s)kg$/.test(s)) return { unite: 'kg', poids: 1 }
  // « Kg » ou « Lt » à côté d'un produit emballé n'est pas fiable : seule la pièce est reprise telle quelle.
  return /^(piece|pcs?|unite)$/.test(u) ? { unite: 'piece', poids: null } : { unite: null, poids: null }
}

const words = (s) => ` ${normalize(s).replace(/[^a-z0-9]+/g, ' ').trim()} `

/** Marque déjà connue du catalogue présente dans le nom (la plus longue l'emporte : « Auchan Bio » avant « Auchan »). */
export function knownBrand(name, marques) {
  const n = words(name)
  return marques
    .filter((m) => normalize(m.nom).length >= 3 && n.includes(words(m.nom)))
    .sort((a, b) => b.nom.length - a.nom.length)[0]
}

export const sameName = (rows, name) => rows.find((r) => normalize(r.nom) === normalize(name))

/** Article déjà au catalogue : même référence chez ce fournisseur, sinon même nom. */
export function findArticle(product, articles, fournisseurUuid) {
  if (product.reference) {
    const found = articles.find((a) => a.reference === product.reference && a.fournisseur_uuid && a.fournisseur_uuid === fournisseurUuid)
    if (found) return found
  }
  return sameName(articles, product.nom) ?? sameName(articles, product.nomOriginal)
}
