<template>
  <div class="split">
    <svg class="donut" viewBox="0 0 120 120" role="img" :aria-label="ariaLabel" @pointerleave="active = null">
      <circle class="track" cx="60" cy="60" :r="R" />
      <path
        v-for="(a, i) in arcs"
        :key="a.key"
        :d="a.d"
        :class="['slice', `c${a.slot}`, { dim: active !== null && active !== i }]"
        @pointerenter="active = i"
        @click="active = i"
      />
      <text x="60" y="61" class="center-value">{{ centre.value }}</text>
      <text x="60" y="74" class="center-label">{{ centre.label }}</text>
    </svg>

    <ul class="legend">
      <li
        v-for="(p, i) in parts"
        :key="p.key"
        :class="{ on: active === i }"
        @pointerenter="active = i"
        @pointerleave="active = null"
      >
        <span :class="['dot', `c${p.slot}`]" aria-hidden="true" />
        <span class="name">{{ p.label }}</span>
        <span class="amount">{{ fmtShort(p.value) }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { fmtShort } from '../services/entities'

/** Anneau « Répartition des dépenses » du tableau de bord ordinateur : 5 plus gros postes + « Autres » (gris). */
export interface DonutPart {
  key: string
  label: string
  value: number
}
const props = defineProps<{ items: DonutPart[] }>()

const active = ref<number | null>(null)

const parts = computed(() => {
  const sorted = props.items.filter((p) => p.value > 0).sort((a, b) => b.value - a.value)
  const top = sorted.slice(0, sorted.length > 6 ? 5 : 6).map((p, i) => ({ ...p, slot: i + 1 }))
  const rest = sorted.slice(top.length).reduce((s, p) => s + p.value, 0)
  if (rest > 0) top.push({ key: 'autres', label: `Autres (${sorted.length - top.length})`, value: rest, slot: 0 })
  return top
})
const total = computed(() => parts.value.reduce((s, p) => s + p.value, 0))

const R = 44
const W = 20
const GAP = 1.5
const arcs = computed(() => {
  const list: { key: string; slot: number; d: string }[] = []
  const n = parts.value.length
  let a0 = -Math.PI / 2
  for (const p of parts.value) {
    const sweep = (p.value / total.value) * Math.PI * 2
    const g = n > 1 ? GAP / R : 0
    const start = a0 + g / 2
    const end = a0 + sweep - g / 2
    a0 += sweep
    if (end > start) list.push({ key: p.key, slot: p.slot, d: arc(start, end) })
  }
  return list
})

function arc(a: number, b: number): string {
  if (b - a >= Math.PI * 2 - 1e-6) return `${arc(a, a + Math.PI)} ${arc(a + Math.PI, b)}`
  const ro = R + W / 2
  const ri = R - W / 2
  const p = (r: number, t: number) => `${(60 + r * Math.cos(t)).toFixed(3)} ${(60 + r * Math.sin(t)).toFixed(3)}`
  const large = b - a > Math.PI ? 1 : 0
  return `M ${p(ro, a)} A ${ro} ${ro} 0 ${large} 1 ${p(ro, b)} L ${p(ri, b)} A ${ri} ${ri} 0 ${large} 0 ${p(ri, a)} Z`
}

const centre = computed(() => {
  const p = active.value !== null ? parts.value[active.value] : null
  if (p) {
    const pct = total.value > 0 ? Math.round((p.value / total.value) * 100) : 0
    return { value: fmtShort(p.value), label: `${pct} %` }
  }
  return { value: fmtShort(total.value), label: 'Dépenses' }
})

const ariaLabel = computed(
  () => `Répartition des dépenses : ${parts.value.map((p) => `${p.label} ${fmtShort(p.value)}`).join(', ')}`,
)
</script>

<style scoped>
.split {
  --c0: #9b9aa8;
  --c1: #8b7cf0;
  --c2: #fb7f5f;
  --c3: #5fcf9a;
  --c4: #f5a524;
  --c5: #5aa9f0;
  --c6: #e77fb3;
  display: flex;
  align-items: center;
  gap: 18px;
}
.donut { flex: none; width: 170px; height: 170px; }
.track { fill: none; stroke: var(--bubo-track); stroke-width: 20; }
.slice { cursor: pointer; transition: opacity 0.15s; }
.slice.dim { opacity: 0.35; }
.c0 { fill: var(--c0); background: var(--c0); }
.c1 { fill: var(--c1); background: var(--c1); }
.c2 { fill: var(--c2); background: var(--c2); }
.c3 { fill: var(--c3); background: var(--c3); }
.c4 { fill: var(--c4); background: var(--c4); }
.c5 { fill: var(--c5); background: var(--c5); }
.c6 { fill: var(--c6); background: var(--c6); }
.center-value { text-anchor: middle; font-size: 11px; font-weight: 800; fill: var(--ion-text-color); font-variant-numeric: tabular-nums; }
.center-label { text-anchor: middle; font-size: 7.5px; fill: var(--ion-color-medium); }
.legend { flex: 1; min-width: 0; margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.legend li {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 6px 8px;
  border-radius: 10px;
}
.legend li.on { background: rgba(var(--ion-color-medium-rgb), 0.12); }
.dot { width: 12px; height: 12px; border-radius: 50%; }
.name { font-size: 15px; overflow-wrap: anywhere; }
.amount { font-size: 15px; font-variant-numeric: tabular-nums; white-space: nowrap; }
@media (max-width: 1280px) {
  .split { flex-direction: column; align-items: stretch; }
  .donut { align-self: center; }
}
</style>
