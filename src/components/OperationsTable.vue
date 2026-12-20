<template>
  <section class="panel ops">
    <div class="panel-head">
      <h2>Dernières opérations</h2>
      <label class="search">
        <ion-icon :icon="searchOutline" aria-hidden="true" />
        <input v-model="query" type="search" placeholder="Rechercher une opération…" aria-label="Rechercher une opération" />
      </label>
    </div>

    <table v-if="shown.length">
      <thead>
        <tr>
          <th class="c-date">
            <button type="button" class="sort" @click="toggleSort('date')">
              Date <ion-icon :icon="sortIcon('date')" aria-hidden="true" />
            </button>
          </th>
          <th>Libellé</th>
          <th class="c-pay">Paiement</th>
          <th class="c-amount">
            <button type="button" class="sort" @click="toggleSort('amount')">
              Montant <ion-icon :icon="sortIcon('amount')" aria-hidden="true" />
            </button>
          </th>
          <th class="c-more"><span class="sr">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="op in shown" :key="op.key" @click="emit('open', op)">
          <td class="c-date">{{ dateLabel(op.date) }}</td>
          <td>
            <span class="label">
              <span class="thumb" :class="op.tone">
                <img v-if="op.thumb" :src="op.thumb" alt="" />
                <ion-icon v-else :icon="op.icon" />
              </span>
              <strong>{{ op.label }}</strong>
            </span>
          </td>
          <td class="c-pay">
            <span v-if="op.mode" class="pay">
              <span class="pay-icon" :class="`m-${op.mode}`"><ion-icon :icon="payIcon(op.mode)" /></span>
              {{ modeLabel(op.mode) }}
            </span>
            <span v-else class="muted">—</span>
          </td>
          <td class="c-amount" :class="op.amount < 0 ? 'out' : 'in'">
            {{ op.amount < 0 ? '−' : '+' }}{{ fmtShort(Math.abs(op.amount)) }}
          </td>
          <td class="c-more">
            <button type="button" class="more" :aria-label="`Ouvrir ${op.label}`" @click.stop="emit('open', op)">
              <ion-icon :icon="ellipsisHorizontal" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="empty-ops">{{ query ? 'Aucune opération ne correspond.' : 'Aucune opération ce mois-ci.' }}</p>

    <router-link v-if="operations.length" class="more-link" to="/tabs/depenses">
      Voir toutes les opérations<template v-if="hidden > 0"> ({{ filtered.length }})</template>
      <ion-icon :icon="arrowForward" aria-hidden="true" />
    </router-link>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { IonIcon } from '@ionic/vue'
import {
  arrowForward, businessOutline, cashOutline, chevronDown, chevronUp, documentTextOutline, ellipsisHorizontal, phonePortraitOutline,
  searchOutline, swapVertical,
} from 'ionicons/icons'
import { fmtShort, modeLabel, type EntityKey, type Row } from '../services/entities'

export interface Operation {
  key: string
  entity: EntityKey
  row: Row
  date: string
  label: string
  thumb: string | null
  icon: string
  tone: 'in' | 'out' | 'perso'
  mode: string
  /** Montant signé : négatif pour une dépense, positif pour un revenu. */
  amount: number
}

const props = defineProps<{ operations: Operation[]; limit?: number }>()
const emit = defineEmits<{ open: [op: Operation] }>()

const query = ref('')
const sortKey = ref<'date' | 'amount'>('date')
const sortDir = ref<1 | -1>(-1)

function toggleSort(k: 'date' | 'amount') {
  if (sortKey.value === k) sortDir.value = sortDir.value === 1 ? -1 : 1
  else {
    sortKey.value = k
    sortDir.value = -1
  }
}
const sortIcon = (k: 'date' | 'amount') => (sortKey.value !== k ? swapVertical : sortDir.value === 1 ? chevronUp : chevronDown)

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const filtered = computed(() => {
  const q = norm(query.value.trim())
  const list = q
    ? props.operations.filter((o) => norm(`${o.label} ${modeLabel(o.mode)} ${o.date}`).includes(q))
    : [...props.operations]
  return list.sort((a, b) => {
    const d = sortKey.value === 'date' ? a.date.localeCompare(b.date) : Math.abs(a.amount) - Math.abs(b.amount)
    return d * sortDir.value
  })
})
const shown = computed(() => filtered.value.slice(0, props.limit ?? 6))
const hidden = computed(() => filtered.value.length - shown.value.length)

function dateLabel(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y) return iso
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function payIcon(mode: string) {
  if (mode === 'wave' || mode === 'orange_money') return phonePortraitOutline
  if (mode === 'espece') return cashOutline
  if (mode === 'virement') return businessOutline
  return documentTextOutline
}
</script>

<style scoped>
.ops { display: flex; flex-direction: column; }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 10px; }
.panel-head h2 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.01em; color: var(--ion-text-color); }
.search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: min(360px, 50%);
  padding: 7px 12px;
  border: 1px solid var(--ion-border-color);
  border-radius: 10px;
  background: var(--bubo-surface);
  color: var(--ion-color-medium);
}
.search:focus-within { border-color: var(--ion-color-primary); }
.search ion-icon { font-size: 18px; flex: none; }
.search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14px; color: var(--ion-text-color); }

table { width: 100%; border-collapse: collapse; }
th {
  padding: 9px 10px;
  border-top: 1px solid var(--ion-border-color);
  border-bottom: 1px solid var(--ion-border-color);
  font-size: 14px;
  font-weight: 600;
  text-align: start;
  white-space: nowrap;
}
td { padding: 5px 10px; height: 48px; border-bottom: 1px solid var(--ion-border-color); font-size: 15px; vertical-align: middle; }
tbody tr { cursor: pointer; transition: background-color 0.15s; }
tbody tr:hover { background: rgba(var(--ion-color-primary-rgb), 0.05); }
.c-date { width: 150px; white-space: nowrap; }
.c-pay { width: 200px; }
.c-amount { width: 120px; text-align: end; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
th.c-amount { text-align: end; }
.c-more { width: 40px; text-align: end; }
.c-amount.out { color: var(--ion-color-danger); }
.c-amount.in { color: var(--ion-color-success); }

.sort { display: inline-flex; align-items: center; gap: 6px; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.sort ion-icon { font-size: 15px; opacity: 0.7; }

.label { display: flex; align-items: center; gap: 12px; min-width: 0; }
.label strong { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.thumb {
  flex: none;
  display: grid;
  place-items: center;
  width: 46px;
  height: 36px;
  border-radius: 8px;
  overflow: hidden;
  font-size: 19px;
  color: var(--bubo-lavender-text);
  background: var(--bubo-lavender);
}
.thumb.in { color: var(--ion-color-success); background: rgba(var(--ion-color-success-rgb), 0.12); }
.thumb.perso { color: var(--ion-color-secondary-shade); background: rgba(var(--ion-color-secondary-rgb), 0.16); }
.thumb img { width: 100%; height: 100%; object-fit: cover; }

.pay { display: inline-flex; align-items: center; gap: 10px; white-space: nowrap; }
.pay-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; font-size: 16px; color: #fff; background: var(--ion-color-medium); }
.m-wave { background: #1dc3f0; }
.m-orange_money { background: #ff8a1f; }
.m-espece { color: var(--ion-color-success); background: rgba(var(--ion-color-success-rgb), 0.14); }
.m-virement { color: var(--bubo-lavender-text); background: var(--bubo-lavender); }
.m-cheque { color: var(--bubo-lavender-text); background: var(--bubo-lavender); }
.muted { color: var(--ion-color-medium); }

.more { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 8px; background: none; color: var(--ion-text-color); font-size: 18px; cursor: pointer; }
.more:hover { background: rgba(var(--ion-color-medium-rgb), 0.14); }
.empty-ops { margin: 0; padding: 32px 0; text-align: center; color: var(--ion-color-medium); }
.more-link { display: inline-flex; align-items: center; gap: 8px; align-self: center; margin-top: 12px; font-size: 15px; font-weight: 600; color: var(--bubo-lavender-text); text-decoration: none; }
.more-link:hover { text-decoration: underline; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }

@media (max-width: 1200px) {
  .c-date { width: 130px; }
  .c-pay { width: auto; }
}
</style>
