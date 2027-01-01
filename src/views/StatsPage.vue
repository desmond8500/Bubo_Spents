<template>
  <ion-page>
    <app-header title="Statistiques" :back="back">
      <ion-toolbar>
        <ion-segment :value="mode" @ion-change="onMode">
          <ion-segment-button value="month" layout="icon-start">
            <ion-icon :icon="barChartOutline" />
            <ion-label>Mois</ion-label>
          </ion-segment-button>
          <ion-segment-button value="year" layout="icon-start">
            <ion-icon :icon="calendarOutline" />
            <ion-label>Année</ion-label>
          </ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </app-header>

    <ion-content class="wide">
      <div class="period bubo-card">
        <ion-button fill="clear" aria-label="Période précédente" @click="shift(-1)">
          <ion-icon slot="icon-only" :icon="chevronBack" />
        </ion-button>
        <strong>{{ periodLabel }}</strong>
        <ion-button fill="clear" aria-label="Période suivante" :disabled="isCurrent" @click="shift(1)">
          <ion-icon slot="icon-only" :icon="chevronForward" />
        </ion-button>
      </div>

      <div class="scope" role="tablist" aria-label="Dépenses analysées">
        <button
          v-for="o in SCOPES"
          :key="o.value"
          type="button"
          role="tab"
          :aria-selected="scope === o.value"
          :class="{ on: scope === o.value }"
          @click="scope = o.value"
        >
          {{ o.label }}
        </button>
      </div>

      <div v-if="!stats.count" class="empty">
        <ion-icon :icon="moonOutline" />
        <p>Aucune dépense sur cette période.</p>
      </div>

      <template v-else>
        <div class="split">
          <div>
            <!-- Anneau : répartition par catégorie (5 plus grosses, puis « Autres »). -->
            <div class="bubo-card donut-card">
              <svg class="donut" viewBox="0 0 120 120" role="img" :aria-label="donutAria">
                <circle class="track" cx="60" cy="60" r="46" />
                <circle
                  v-for="a in arcs"
                  :key="a.key"
                  class="arc"
                  cx="60"
                  cy="60"
                  r="46"
                  :stroke="a.color"
                  :stroke-dasharray="`${a.len} ${CIRC - a.len}`"
                  :stroke-dashoffset="-a.offset"
                />
                <foreignObject x="22" y="34" width="76" height="52">
                  <div class="center">
                    <ion-icon :icon="layersOutline" />
                    <span>Dépenses</span>
                    <strong>{{ fmtShort(stats.total) }}</strong>
                  </div>
                </foreignObject>
              </svg>
              <ul class="legend">
                <li v-for="a in arcs" :key="a.key">
                  <span class="swatch" :style="{ background: a.color }" />
                  <span class="name">{{ a.label }}<strong>{{ fmtShort(a.total) }}</strong></span>
                </li>
              </ul>
            </div>

            <div class="kpis">
              <div class="bubo-card"><span>Dépenses</span><strong>{{ stats.count }}</strong></div>
              <div class="bubo-card"><span>Moyenne</span><strong>{{ fmtShort(stats.average) }}</strong></div>
              <div v-if="mode === 'year'" class="bubo-card"><span>Par mois</span><strong>{{ fmtShort(Math.round(stats.total / 12)) }}</strong></div>
            </div>

            <div v-if="mode === 'year'" class="bubo-card">
              <strong class="card-title">Mois par mois</strong>
              <div class="months" role="img" aria-label="Dépenses de chaque mois">
                <div v-for="(t, i) in stats.byMonth" :key="i" class="month">
                  <div class="bar-wrap">
                    <div class="bar" :style="{ height: monthHeight(t) + '%' }" :title="fmt(t)" />
                  </div>
                  <small>{{ MONTHS[i] }}</small>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h2 class="section-title"><ion-icon :icon="trophyOutline" class="trophy" /> Classement des achats</h2>
            <ion-list inset class="ranking">
              <ion-item v-for="(t, i) in stats.top" :key="t.label">
                <span slot="start" class="rank">{{ i + 1 }}</span>
                <div slot="start" class="thumb">
                  <img v-if="photoOf(t.label)" :src="photoOf(t.label)!" alt="" />
                  <ion-icon v-else :icon="bagHandleOutline" />
                </div>
                <ion-label>{{ t.label }}</ion-label>
                <div slot="end" class="rank-end">
                  <strong>{{ fmtShort(t.total) }}</strong>
                  <small>{{ share(t.total) }} %</small>
                </div>
              </ion-item>
            </ion-list>
          </div>
        </div>
      </template>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  IonPage, IonToolbar, IonButton, IonContent, IonIcon, IonSegment, IonSegmentButton, IonLabel, IonList, IonItem,
} from '@ionic/vue'
import {
  bagHandleOutline, barChartOutline, calendarOutline, chevronBack, chevronForward, layersOutline, moonOutline, trophyOutline,
} from 'ionicons/icons'
import AppHeader from '../components/AppHeader.vue'
import { entityByKey, fmt, fmtShort } from '../services/entities'
import { computeStats, periodOf, shiftPeriod, type StatMode } from '../services/stats'
import { lookup, visible } from '../services/store'

withDefaults(defineProps<{ back?: string }>(), { back: '/tabs/resume' })

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const scope = ref<'depenses' | 'depenses_personnelles'>('depenses')
const mode = ref<StatMode>('month')
const today = new Date().toISOString().slice(0, 10)
const period = ref(periodOf(today, 'month'))

const SCOPES = [
  { value: 'depenses' as const, label: 'Générales (foyer)' },
  { value: 'depenses_personnelles' as const, label: 'Personnelles' },
]
function onMode(ev: CustomEvent) {
  mode.value = ev.detail.value as StatMode
  period.value = periodOf(today, mode.value)
}
function shift(delta: number) {
  period.value = shiftPeriod(period.value, mode.value, delta)
}
const isCurrent = computed(() => period.value === periodOf(today, mode.value))

const periodLabel = computed(() => {
  if (mode.value === 'year') return period.value
  const [y, m] = period.value.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
})

const stats = computed(() => {
  const def = entityByKey(scope.value)
  const rows = visible(scope.value).map((r) => ({
    date: String(r.date ?? ''),
    montant: r.montant as number,
    categorie_uuid: (r.categorie_uuid as string | null | undefined) ?? null,
    label: def.label(r, lookup),
  }))
  return computeStats(rows, mode.value, period.value)
})

/** Anneau : les 5 plus grosses catégories, le reste dans « Autres ». */
const COLORS = ['#f5a524', '#4f4bc4', '#c9c6f7', '#2e9e5b', '#e0567a', '#9aa0b4']
const R = 46
const CIRC = 2 * Math.PI * R
const arcs = computed(() => {
  const cats = [...stats.value.byCategory]
  const main = cats.slice(0, 5).map((c) => ({ key: c.uuid || 'none', label: categoryName(c.uuid), total: c.total }))
  const rest = cats.slice(5).reduce((sum, c) => sum + c.total, 0)
  if (rest > 0) main.push({ key: 'autres', label: 'Autres', total: rest })
  const sum = main.reduce((s2, c) => s2 + c.total, 0) || 1
  let offset = 0
  return main.map((c, i) => {
    const len = (c.total / sum) * CIRC
    const arc = { ...c, color: COLORS[i % COLORS.length], len: Math.max(0, len - 1.2), offset }
    offset += len
    return arc
  })
})
const donutAria = computed(() => arcs.value.map((a) => `${a.label} : ${fmt(a.total)}`).join(', '))
const share = (t: number) => (stats.value.total ? (Math.round((t / stats.value.total) * 1000) / 10).toLocaleString('fr-FR') : '0')
const photoOf = (label: string) => visible('articles').find((a) => a.nom === label)?.images?.[0] ?? null

const categoryName = (uuid: string) => (uuid ? (lookup('categories', uuid)?.nom ?? 'Catégorie supprimée') : 'Sans catégorie')
const monthHeight = (t: number) => {
  const max = Math.max(...stats.value.byMonth, 1)
  return t > 0 ? Math.max(4, Math.round((t / max) * 100)) : 0
}
</script>

<style scoped>
.period { display: flex; align-items: center; justify-content: space-between; padding: 4px; }
.period strong { text-transform: capitalize; font-size: 18px; }
.scope { display: flex; gap: 8px; margin: 0 16px 12px; }
.scope button {
  padding: 6px 14px;
  border-radius: 16px;
  border: 1px solid var(--ion-border-color);
  background: var(--ion-item-background);
  color: var(--ion-text-color);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.scope button.on { color: var(--bubo-lavender-text); background: var(--bubo-lavender); border-color: transparent; }

.donut-card { display: flex; align-items: center; gap: 12px; }
.donut { flex: 0 0 52%; max-width: 220px; height: auto; transform: rotate(-90deg); }
.donut .track { fill: none; stroke: var(--bubo-track); stroke-width: 18; }
.donut .arc { fill: none; stroke-width: 18; }
.donut foreignObject { transform: rotate(90deg); transform-origin: 60px 60px; }
.center { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; line-height: 1.1; }
.center ion-icon { font-size: 11px; }
.center span { font-size: 7px; font-weight: 600; }
.center strong { font-size: 9.5px; font-weight: 800; color: var(--ion-color-danger); white-space: nowrap; }
.legend { list-style: none; margin: 0; padding: 0; flex: 1; min-width: 0; display: grid; gap: 10px; }
.legend li { display: flex; gap: 10px; align-items: flex-start; }
.swatch { width: 16px; height: 16px; border-radius: 50%; flex: none; margin-top: 2px; }
.name { display: flex; flex-direction: column; font-size: 14px; min-width: 0; }
.name strong { font-size: 17px; font-weight: 700; font-variant-numeric: tabular-nums; }

.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 12px; margin: 0 16px 12px; }
.kpis .bubo-card { margin: 0; display: flex; flex-direction: column; }
.kpis span { font-size: 13px; color: var(--ion-color-medium); }
.kpis strong { font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; }
.card-title { display: block; font-size: 17px; margin-bottom: 8px; }
.months { display: grid; grid-template-columns: repeat(12, 1fr); gap: 4px; align-items: end; }
.month { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.bar-wrap { display: flex; align-items: flex-end; width: 100%; height: 110px; }
.bar { width: 100%; border-radius: 4px 4px 0 0; background: var(--ion-color-primary); }
.month small { font-size: 11px; color: var(--ion-color-medium); }

.section-title { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.trophy { color: var(--ion-color-secondary); font-size: 26px; }
.ranking ion-item { --min-height: 64px; }
.rank {
  width: 28px;
  height: 28px;
  margin-inline-end: 10px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-size: 14px;
  font-weight: 700;
  color: var(--bubo-lavender-text);
  background: var(--bubo-lavender);
}
.ranking ion-item:first-child .rank { color: var(--bubo-admin-text); background: var(--bubo-admin-bg); }
.thumb {
  width: 48px;
  height: 48px;
  margin: 6px 12px 6px 0;
  border-radius: 10px;
  overflow: hidden;
  display: grid;
  place-items: center;
  font-size: 22px;
  color: var(--ion-color-primary);
  background: var(--bubo-lavender);
}
.thumb img { width: 100%; height: 100%; object-fit: cover; }
ion-label { font-weight: 600; font-size: 16px; }
.rank-end { display: flex; flex-direction: column; align-items: flex-end; }
.rank-end strong { color: var(--ion-color-danger); font-weight: 800; font-variant-numeric: tabular-nums; }
.rank-end small { color: var(--ion-color-medium); }

/* Ordinateur : anneau et classement côte à côte. */
@media (min-width: 992px) {
  .split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  .split .section-title { margin-top: 0; }
}
</style>
