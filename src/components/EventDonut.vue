<template>
  <section v-if="total > 0" class="donut-card" aria-labelledby="bilan-title">
    <div class="donut-head">
      <h2 id="bilan-title">Bilan</h2>
      <div class="views" role="tablist" aria-label="Vue du bilan">
        <button
          v-for="v in VIEWS"
          :key="v.key"
          role="tab"
          type="button"
          :aria-selected="view === v.key"
          :class="{ on: view === v.key }"
          @click="setView(v.key)"
        >
          {{ v.label }}
        </button>
      </div>
    </div>

    <div class="donut-body">
      <svg
        class="donut"
        viewBox="0 0 120 120"
        role="img"
        :aria-label="ariaLabel"
        @pointerleave="active = null"
      >
        <circle class="track" cx="60" cy="60" :r="R" />
        <path
          v-for="(s, i) in arcs"
          :key="s.key"
          :d="s.d"
          :class="['slice', `s${s.slot}`, { dim: active !== null && active !== i }]"
          @pointerenter="active = i"
          @click="active = i"
        />
        <text x="60" y="55" class="center-label">{{ centre.label }}</text>
        <text x="60" y="70" class="center-value">{{ centre.value }}</text>
        <text v-if="centre.pct" x="60" y="82" class="center-pct">{{ centre.pct }}</text>
      </svg>

      <ul class="legend">
        <li
          v-for="(s, i) in parts"
          :key="s.key"
          :class="{ on: active === i }"
          @pointerenter="active = i"
          @pointerleave="active = null"
          @click="active = i"
        >
          <span :class="['swatch', `s${s.slot}`]" aria-hidden="true" />
          <span class="name">{{ s.label }}</span>
          <span class="amount">{{ fmt(s.value) }}</span>
          <span class="pct">{{ pct(s.value) }} %</span>
        </li>
      </ul>
    </div>

    <p v-if="note" class="donut-note">{{ note }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { fmt, type Row } from '../services/entities'
import { lookup } from '../services/store'
import type { eventStatus } from '../services/events'

/**
 * Bilan d'un événement en anneau :
 * - Qui paie ? : les dépenses (coût estimé) (payé + reste à payer) réparti entre ce que couvrent les dons en argent,
 *   ce que vous avez déjà payé vous-même et ce qui reste à payer (les participations couvrent d'abord ce qui est payé) ;
 * - Par catégorie : le coût de chaque dépense (montant payé, sinon prévu) par catégorie, 5 plus grosses + « Autres ».
 * Couleurs : palette catégorielle dans un ordre fixe (« Autres » en gris), validée clair et sombre.
 */
const props = defineProps<{
  status: ReturnType<typeof eventStatus>
  /** Événement partagé : les paiements ne sont pas forcément les miens. */
  shared?: boolean
}>()

const VIEWS = [
  { key: 'financement', label: 'Qui paie ?' },
  { key: 'categories', label: 'Par catégorie' },
] as const
type View = (typeof VIEWS)[number]['key']

const view = ref<View>('financement')
const active = ref<number | null>(null)
const setView = (v: View) => {
  view.value = v
  active.value = null
}
watch(() => props.status, () => (active.value = null))

interface Part {
  key: string
  label: string
  value: number
  /** 1 à 6 : couleur de la palette ; 0 : gris (« Autres »). */
  slot: number
}

const round = (n: number) => Math.round(n * 100) / 100

const financement = computed<Part[]>(() => {
  const s = props.status
  const cout = s.estime
  const couvert = Math.min(s.dons, cout)
  // Les dons couvrent d'abord ce qui est déjà payé, puis ce qui reste.
  const payeParMoi = Math.max(0, s.paye - Math.min(couvert, s.paye))
  const resteParMoi = Math.max(0, cout - couvert - payeParMoi)
  return [
    { key: 'dons', label: 'Participations', value: round(couvert), slot: 1 },
    { key: 'moi', label: props.shared ? 'Payé par nous' : 'Payé par moi', value: round(payeParMoi), slot: 2 },
    { key: 'reste', label: 'Reste à payer', value: round(resteParMoi), slot: 3 },
  ].filter((p) => p.value > 0)
})

const categories = computed<Part[]>(() => {
  const map = new Map<string, number>()
  for (const l of props.status.lines) {
    const v = Number(l.effectuee ? l.montant : l.montant_prevu) || 0
    if (v <= 0) continue
    const nom = lookup('categories', l.categorie_uuid)?.nom ?? 'Sans catégorie'
    map.set(nom, (map.get(nom) ?? 0) + v)
  }
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1])
  const top = sorted.slice(0, sorted.length > 6 ? 5 : 6)
  const rest = sorted.slice(top.length).reduce((s, [, v]) => s + v, 0)
  const parts: Part[] = top.map(([label, value], i) => ({ key: label, label, value: round(value), slot: i + 1 }))
  if (rest > 0) parts.push({ key: 'autres', label: `Autres (${sorted.length - top.length})`, value: round(rest), slot: 0 })
  return parts
})

const parts = computed(() => (view.value === 'financement' ? financement.value : categories.value))
const total = computed(() => parts.value.reduce((s, p) => s + p.value, 0))
const pct = (v: number) => (total.value > 0 ? Math.round((v / total.value) * 100) : 0)

// --- Géométrie : arcs d'anneau avec 2 px d'écart entre les parts
const R = 46
const W = 16
const GAP = 2 // px dans le viewBox
const arcs = computed(() => {
  const list: { key: string; slot: number; d: string }[] = []
  const n = parts.value.length
  let a0 = -Math.PI / 2
  for (const p of parts.value) {
    const sweep = (p.value / total.value) * Math.PI * 2
    const gapAngle = n > 1 ? GAP / R : 0
    const start = a0 + gapAngle / 2
    const end = a0 + sweep - gapAngle / 2
    a0 += sweep
    if (end <= start) continue
    list.push({ key: p.key, slot: p.slot, d: arc(start, end) })
  }
  return list
})

function arc(a: number, b: number): string {
  // Un anneau complet (une seule part) se dessine en deux moitiés.
  if (b - a >= Math.PI * 2 - 1e-6) return `${arc(a, a + Math.PI)} ${arc(a + Math.PI, b)}`
  const ro = R + W / 2
  const ri = R - W / 2
  const p = (r: number, t: number) => `${(60 + r * Math.cos(t)).toFixed(3)} ${(60 + r * Math.sin(t)).toFixed(3)}`
  const large = b - a > Math.PI ? 1 : 0
  return `M ${p(ro, a)} A ${ro} ${ro} 0 ${large} 1 ${p(ro, b)} L ${p(ri, b)} A ${ri} ${ri} 0 ${large} 0 ${p(ri, a)} Z`
}

// --- Centre : le total, ou la part survolée / touchée
const short = (n: number) => {
  const a = Math.abs(n)
  if (a >= 1_000_000) return `${(n / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`
  if (a >= 10_000) return `${Math.round(n / 1000).toLocaleString('fr-FR')} k`
  return n.toLocaleString('fr-FR')
}
const centre = computed(() => {
  const p = active.value !== null ? parts.value[active.value] : null
  if (p) return { label: p.label.length > 18 ? `${p.label.slice(0, 17)}…` : p.label, value: short(p.value), pct: `${pct(p.value)} %` }
  return { label: 'Dépenses', value: short(total.value), pct: '' }
})

const ariaLabel = computed(
  () =>
    `Dépenses ${view.value === 'financement' ? 'selon qui les paie' : 'par catégorie'} : ` +
    parts.value.map((p) => `${p.label} ${fmt(p.value)} (${pct(p.value)} %)`).join(', '),
)

const note = computed(() => {
  const s = props.status
  if (view.value !== 'financement') return ''
  if (s.dons > s.estime) return `Les participations dépassent le coût de ${fmt(round(s.dons - s.estime))} : un excédent.`
  if (s.donsNature) return `Participations en nature (${fmt(s.donsNature)}) non comptées : elles ne paient pas les dépenses.`
  return ''
})
</script>

<style scoped>
.donut-card {
  --series-0: #8e8e93;
  --series-1: #257de0;
  --series-2: #f47230;
  --series-3: #00b894;
  --series-4: #f2a600;
  --series-5: #ee7fac;
  --series-6: #008a17;
  margin: 14px 16px 0;
  padding: 14px 16px 12px;
  border-radius: 16px;
  background: rgba(var(--ion-color-primary-rgb), 0.07);
}
@media (prefers-color-scheme: dark) {
  .donut-card {
    --series-0: #7c7c80;
    --series-1: #338ced;
    --series-2: #e76624;
    --series-3: #00a888;
    --series-4: #d28e05;
    --series-5: #e24d8b;
    --series-6: #0aac23;
  }
}
.donut-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
}
.views {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(var(--ion-color-medium-rgb), 0.15);
}
.views button {
  border: 0;
  padding: 5px 10px;
  border-radius: 999px;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  color: var(--ion-color-medium-shade);
  background: transparent;
  cursor: pointer;
}
.views button.on {
  background: var(--ion-background-color, #fff);
  color: var(--ion-text-color);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.donut-body {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 10px;
}
.donut {
  flex: 0 0 auto;
  width: 136px;
  height: 136px;
  touch-action: manipulation;
}
.track {
  fill: none;
  stroke: rgba(var(--ion-color-medium-rgb), 0.12);
  stroke-width: 16;
}
.slice {
  cursor: pointer;
  transition: opacity 0.15s;
}
.slice.dim {
  opacity: 0.35;
}
.s0 { fill: var(--series-0); background: var(--series-0); }
.s1 { fill: var(--series-1); background: var(--series-1); }
.s2 { fill: var(--series-2); background: var(--series-2); }
.s3 { fill: var(--series-3); background: var(--series-3); }
.s4 { fill: var(--series-4); background: var(--series-4); }
.s5 { fill: var(--series-5); background: var(--series-5); }
.s6 { fill: var(--series-6); background: var(--series-6); }
.center-label,
.center-value,
.center-pct {
  text-anchor: middle;
  fill: var(--ion-text-color);
}
.center-label {
  font-size: 7.5px;
  fill: var(--ion-color-medium-shade);
}
.center-value {
  font-size: 14px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.center-pct {
  font-size: 8px;
  fill: var(--ion-color-medium-shade);
}
.legend {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 2px;
}
.legend li {
  display: grid;
  grid-template-columns: 10px 1fr auto;
  grid-template-areas: 'sw name pct' 'sw amount amount';
  column-gap: 8px;
  align-items: center;
  padding: 4px 6px;
  border-radius: 8px;
  cursor: pointer;
}
.legend li.on {
  background: rgba(var(--ion-color-medium-rgb), 0.14);
}
.swatch {
  grid-area: sw;
  align-self: start;
  margin-top: 4px;
  width: 10px;
  height: 10px;
  border-radius: 3px;
}
.name {
  grid-area: name;
  font-size: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.amount {
  grid-area: amount;
  font-size: 12px;
  color: var(--ion-color-medium-shade);
  font-variant-numeric: tabular-nums;
}
.pct {
  grid-area: pct;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.donut-note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ion-color-medium-shade);
}
@media (max-width: 360px) {
  .donut-body {
    flex-direction: column;
    align-items: stretch;
  }
  .donut {
    align-self: center;
  }
}
</style>
