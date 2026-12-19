/**
 * Icônes des maquettes absentes d'Ionicons, au même format que ionicons/icons
 * (SVG en data URI non encodé, grille de 512). S'utilisent comme les autres : <ion-icon :icon="arrowUpRight" />.
 */
const svg = (body: string) =>
  `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' class='ionicon' viewBox='0 0 512 512'><g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='36'>${body}</g></svg>`

/** Flèche montante (revenus, à rembourser). */
export const arrowUpRight = svg("<path d='M136 376L376 136M184 136h192v192'/>")

/** Flèche descendante (dépenses, à recevoir). */
export const arrowDownRight = svg("<path d='M136 136l240 240M376 184v192H184'/>")

/** Toque de cuisinier (onglet Cuisine, recettes). */
export const chefHat = svg(
  "<path d='M160 400V300c-44-10-80-48-80-96 0-54 44-98 98-98 12 0 23 2 34 6 15-31 47-52 84-52s69 21 84 52c11-4 22-6 34-6 54 0 98 44 98 98 0 48-36 86-80 96v100z'/><path d='M160 440h192'/>",
)
