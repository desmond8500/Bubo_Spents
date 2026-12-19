import { gridOutline, pricetagOutline, ribbonOutline, storefrontOutline } from 'ionicons/icons'
import type { EntityKey } from './entities'

/** Les quatre listes du catalogue commun (tuiles de l'onglet Catalogue). */
export const CATALOG_LINKS: Array<{ to: string; label: string; icon: string; key: EntityKey }> = [
  { to: '/tabs/catalogue/articles', label: 'Articles', icon: pricetagOutline, key: 'articles' },
  { to: '/tabs/catalogue/categories', label: 'Catégories', icon: gridOutline, key: 'categories' },
  { to: '/tabs/catalogue/marques', label: 'Marques', icon: ribbonOutline, key: 'marques' },
  { to: '/tabs/catalogue/fournisseurs', label: 'Fournisseurs', icon: storefrontOutline, key: 'fournisseurs' },
]
