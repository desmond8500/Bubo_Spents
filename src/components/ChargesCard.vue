<template>
  <!-- Résumé : charges mensuelles du mois affiché, prochaine à payer et solde une fois tout réglé. -->
  <section v-if="charges.items.length" class="charges" role="button" tabindex="0" @click="open" @keydown.enter.self="open">
    <div class="head">
      <ion-icon :icon="calendarOutline" />
      <strong>{{ title }}</strong>
      <ion-icon class="chev" :icon="chevronForward" />
    </div>

    <p v-if="!next" class="done"><ion-icon :icon="checkmarkCircle" /> Tout est payé : {{ fmtShort(charges.paye) }}</p>
    <template v-else>
      <p class="reste"><strong>{{ fmtShort(charges.reste) }}</strong> à payer sur {{ fmtShort(charges.total) }}</p>
      <div class="amber-bar"><span :style="{ width: `${pct}%` }" /></div>

      <div class="next">
        <div class="next-text">
          <span class="name">{{ next.charge.designation }} · {{ fmtShort(next.charge.montant) }}</span>
          <small :class="{ late: next.enRetard }">
            {{ next.enRetard ? 'En retard, prévue le' : 'Prochaine, le' }} {{ jour(next.due) }}{{ autresRetards ? ` · ${nb(autresRetards, 'autre')} en retard` : '' }}
          </small>
        </div>
        <ion-button size="small" fill="outline" :aria-label="`Payer ${next.charge.designation}`" @click.stop="askPayment(next.charge, month)">
          Payer
        </ion-button>
      </div>

      <p class="after">
        <span>Solde prévu après les charges</span>
        <strong :class="prevu < 0 ? 'out' : 'in'">{{ prevu < 0 ? '−' : '' }}{{ fmtShort(Math.abs(prevu)) }}</strong>
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { IonButton, IonIcon } from '@ionic/vue'
import { calendarOutline, checkmarkCircle, chevronForward } from 'ionicons/icons'
import { fmtShort } from '../services/entities'
import { chargesOf } from '../services/charges'
import { askPayment } from '../services/chargePayment'
import { nb } from '../services/text'
import { depensesMonth } from '../services/viewState'

const props = defineProps<{
  /** Mois affiché (« AAAA-MM »). */
  month: string
  /** Solde actuel du mois : revenus − dépenses déjà faites. */
  solde: number
}>()

const router = useRouter()
const charges = computed(() => chargesOf(props.month))
/** Première charge à payer : la liste met les impayées d'abord, par échéance. */
const next = computed(() => charges.value.items.find((i) => !i.payee))
const autresRetards = computed(() => charges.value.items.filter((i) => i.enRetard).length - (next.value?.enRetard ? 1 : 0))
const pct = computed(() => (charges.value.total ? Math.round((charges.value.paye / charges.value.total) * 100) : 0))
const prevu = computed(() => props.solde - charges.value.reste)

const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const jour = (iso: string) => dateOf(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const title = computed(() => {
  const mois = dateOf(`${props.month}-01`).toLocaleDateString('fr-FR', { month: 'long' })
  return `Charges ${/^[aeiou]/.test(mois) ? "d'" : 'de '}${mois}`
})

/** La page des charges s'ouvre sur le même mois. */
function open() {
  depensesMonth.value = props.month
  router.push('/tabs/depenses/charges')
}
</script>

<style scoped>
.charges { display: grid; gap: 10px; cursor: pointer; }
.head { display: flex; align-items: center; gap: 12px; font-size: 18px; }
.head ion-icon:first-child { font-size: 26px; }
.head strong { flex: 1; font-weight: 700; }
.chev { font-size: 20px; }
p { margin: 0; }
.reste { font-size: 15px; color: var(--ion-color-medium); }
.reste strong { font-size: 22px; font-weight: 800; color: var(--ion-text-color); white-space: nowrap; }
.next { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.next-text { min-width: 0; display: grid; gap: 2px; }
.name { font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
.next small { font-size: 14px; color: var(--ion-color-medium); }
.next small.late { color: var(--ion-color-danger); font-weight: 600; }
.next ion-button { flex: none; margin: 0; }
.after {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 12px;
  padding-top: 10px;
  border-top: 1px solid var(--ion-border-color);
  font-size: 15px;
}
.after strong { font-size: 18px; font-weight: 800; white-space: nowrap; }
.done { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; }
.done ion-icon { font-size: 22px; color: var(--ion-color-success); }
</style>
