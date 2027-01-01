import { reactive, type ObjectDirective } from 'vue'
import { actionSheetController } from '@ionic/vue'
import { cardOutline, cartOutline, peopleOutline, swapHorizontalOutline, trendingUpOutline } from 'ionicons/icons'
import type { EntityKey } from './entities'
import { canCreate } from './permissions'

/**
 * Ajout rapide : un menu commun à toute l'application, et un seul formulaire (dans TabsPage).
 * Le bouton + du Résumé ouvre le menu ; ailleurs, un appui long (ou un clic droit) sur le + l'ouvre aussi.
 */
export const quickAdd = reactive<{ open: boolean; entity: EntityKey }>({ open: false, entity: 'depenses_personnelles' })

const CHOIX: Array<{ entity: EntityKey; text: string; icon: string }> = [
  { entity: 'depenses_personnelles', text: 'Dépense personnelle', icon: cardOutline },
  { entity: 'depenses', text: 'Dépense générale', icon: peopleOutline },
  { entity: 'revenus', text: 'Revenu', icon: trendingUpOutline },
  { entity: 'emprunts', text: 'Emprunt ou prêt', icon: swapHorizontalOutline },
  { entity: 'achats', text: 'Achat à faire', icon: cartOutline },
]

let opening = false

export async function openAddMenu() {
  if (opening) return
  opening = true
  try {
    const sheet = await actionSheetController.create({
      header: 'Ajouter',
      cssClass: 'add-menu',
      buttons: [
        ...CHOIX.filter((c) => canCreate(c.entity)).map((c) => ({ text: c.text, icon: c.icon, data: c.entity })),
        { text: 'Annuler', role: 'cancel' },
      ],
    })
    await sheet.present()
    const { data, role } = await sheet.onDidDismiss()
    if (role === 'cancel' || role === 'backdrop' || !data) return
    quickAdd.entity = data as EntityKey
    quickAdd.open = true
  } finally {
    opening = false
  }
}

const DELAI = 500

/** `v-add-menu` : appui long ou clic droit sur un bouton + → menu d'ajout ; le clic qui suit l'appui long est ignoré. */
export const vAddMenu: ObjectDirective<HTMLElement> = {
  // « created » : avant les écouteurs du bouton, pour pouvoir arrêter son clic.
  created(el) {
    let timer = 0
    let held = false
    let x = 0
    let y = 0
    const stop = () => window.clearTimeout(timer)
    const show = () => {
      held = true
      navigator.vibrate?.(15)
      void openAddMenu()
    }
    el.addEventListener('pointerdown', (e) => {
      held = false
      stop()
      if (e.button !== 0) return
      x = e.clientX
      y = e.clientY
      timer = window.setTimeout(show, DELAI)
    })
    el.addEventListener('pointermove', (e) => Math.hypot(e.clientX - x, e.clientY - y) > 12 && stop())
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(type, stop)
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      stop()
      if (!held) show()
    })
    el.addEventListener(
      'click',
      (e) => {
        if (!held) return
        held = false
        e.stopImmediatePropagation()
        e.preventDefault()
      },
      true,
    )
  },
}
