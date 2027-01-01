<template>
  <!-- Résumé : plafonds par catégorie du mois affiché (dépenses générales du foyer). -->
  <section v-if="caps.length" class="caps">
    <div class="head">
      <ion-icon :icon="speedometerOutline" />
      <strong>Plafonds par catégorie</strong>
    </div>
    <ul>
      <li v-for="c in shown" :key="c.categorie.uuid" :class="`l${c.level}`">
        <div class="icon-tile" :class="look(c).tone"><ion-icon :icon="look(c).icon" /></div>
        <div class="body">
          <div class="line">
            <span class="name">{{ c.categorie.nom }}</span>
            <span class="pct">{{ c.pct }} %</span>
          </div>
          <div class="amber-bar" role="progressbar" :aria-label="c.categorie.nom" :aria-valuenow="Math.min(100, c.pct)" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: `${Math.min(100, c.pct)}%` }" />
          </div>
          <small>
            <span>{{ fmtShort(c.depense) }} sur {{ fmtShort(c.plafond) }}</span> ·
            <span class="state">{{ c.level === 2 ? `dépassé de ${fmtShort(-c.reste)}` : `reste ${fmtShort(c.reste)}` }}</span>
          </small>
        </div>
      </li>
    </ul>
    <button v-if="caps.length > PAGE" type="button" class="more" @click="all = !all">
      {{ all ? 'Voir moins' : `Voir les ${caps.length} plafonds` }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { IonIcon } from '@ionic/vue'
import { speedometerOutline } from 'ionicons/icons'
import { capsOf, type Cap } from '../services/caps'
import { categoryLook } from '../services/categories'
import { fmtShort } from '../services/entities'

const props = defineProps<{
  /** Mois affiché (« AAAA-MM »). */
  month: string
}>()

/** Plafonds montrés avant « Voir les … ». */
const PAGE = 4
const all = ref(false)
const caps = computed(() => capsOf(props.month))
const shown = computed(() => (all.value ? caps.value : caps.value.slice(0, PAGE)))
const look = (c: Cap) => categoryLook(c.categorie.nom)
</script>

<style scoped>
.head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; font-size: 18px; }
.head ion-icon { font-size: 26px; }
ul { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 12px; }
.icon-tile { width: 40px; height: 40px; border-radius: 11px; font-size: 22px; }
.body { flex: 1; min-width: 0; display: grid; gap: 5px; }
.line { display: flex; justify-content: space-between; gap: 12px; font-size: 16px; font-weight: 600; }
.name { min-width: 0; overflow-wrap: break-word; }
.pct { white-space: nowrap; font-variant-numeric: tabular-nums; }
.amber-bar { height: 8px; }
.l0 .amber-bar > span { background: var(--ion-color-success); }
.l2 .amber-bar > span { background: var(--ion-color-danger); }
/* Un montant ne se coupe pas entre le nombre et la devise. */
small span { white-space: nowrap; }
small { font-size: 14px; color: var(--ion-color-medium); }
.l1 .pct { color: var(--ion-color-secondary-shade); }
.l2 .pct, .l2 .state { color: var(--ion-color-danger); font-weight: 600; }
.more {
  margin-top: 12px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--ion-color-primary);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
</style>
