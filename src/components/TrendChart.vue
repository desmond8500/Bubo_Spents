<template>
  <!-- Courbe à aire verte (revenus sur quelques mois), dessinée en SVG pour suivre le thème clair ou sombre. -->
  <svg class="trend" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="aria">
    <g class="grid">
      <template v-for="t in ticks" :key="t">
        <line :x1="L" :x2="W - R" :y1="y(t)" :y2="y(t)" />
        <text :x="L - 8" :y="y(t) + 4" text-anchor="end">{{ short(t) }}</text>
      </template>
    </g>
    <path class="area" :d="areaPath" />
    <path class="line" :d="linePath" />
    <circle v-for="(p, i) in points" :key="i" class="dot" :cx="x(i)" :cy="y(p.value)" r="5" />
    <text v-for="(p, i) in points" :key="`l${i}`" class="xlabel" :x="x(i)" :y="H - 6" text-anchor="middle">{{ p.label }}</text>
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { fmtShort } from '../services/entities'

const props = defineProps<{ points: Array<{ label: string; value: number }> }>()

const W = 340
const H = 200
const L = 64 // place des montants à gauche
const R = 12
const T = 12
const B = 28 // place des mois en bas

/** Pas « rond » de l'axe : 1, 2 ou 5 × 10^n, pour 5 graduations au plus. */
const step = computed(() => {
  const max = Math.max(1, ...props.points.map((p) => p.value))
  const raw = max / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw)
})
const top = computed(() => Math.max(step.value, Math.ceil(Math.max(1, ...props.points.map((p) => p.value)) / step.value) * step.value))
const ticks = computed(() => Array.from({ length: Math.round(top.value / step.value) + 1 }, (_, i) => i * step.value))

const x = (i: number) => L + (props.points.length > 1 ? (i * (W - L - R)) / (props.points.length - 1) : (W - L - R) / 2)
const y = (v: number) => T + (1 - v / top.value) * (H - T - B)

const linePath = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' '))
const areaPath = computed(() =>
  props.points.length ? `${linePath.value} L${x(props.points.length - 1)},${y(0)} L${x(0)},${y(0)} Z` : '',
)

const short = (v: number) => fmtShort(v)
const aria = computed(() => props.points.map((p) => `${p.label} : ${fmtShort(p.value)}`).join(', '))
</script>

<style scoped>
.trend { display: block; width: 100%; height: auto; margin-top: 8px; font-size: 11px; }
.grid line { stroke: var(--ion-border-color); stroke-width: 1; }
.grid text, .xlabel { fill: var(--ion-color-medium); }
.xlabel { font-size: 12px; }
.area { fill: rgba(var(--ion-color-success-rgb), 0.22); }
.line { fill: none; stroke: var(--ion-color-success); stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
.dot { fill: var(--ion-item-background); stroke: var(--ion-color-success); stroke-width: 2.5; }
</style>
