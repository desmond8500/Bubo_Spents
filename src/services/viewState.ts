import { ref } from 'vue'
import { periodOf } from './stats'

/** Mois affiché dans les listes de dépenses (« AAAA-MM »), partagé entre générales et personnelles. */
export const depensesMonth = ref(periodOf(new Date().toISOString().slice(0, 10), 'month'))
