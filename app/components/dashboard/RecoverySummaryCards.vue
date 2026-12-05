<script setup lang="ts">
import type { RecoverySummary } from '../../../shared/types/recovery'

defineProps<{ summary: RecoverySummary }>()

const formatRupiah = (value: number) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
}).format(value)
</script>

<template>
  <section class="space-y-3">
    <div class="grid gap-3 sm:grid-cols-2">
      <div
        v-for="item in [
          { label: 'Defisit awal', value: summary.initialDeficit },
          { label: 'Defisit tertutup', value: summary.coveredDeficit },
          { label: 'Sisa defisit', value: summary.remainingDeficit },
          { label: 'Sisa hibah', value: summary.remainingGrant }
        ]"
        :key="item.label"
        class="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
      >
        <p class="text-xs text-slate-500">
          {{ item.label }}
        </p>
        <p class="mt-1 text-lg font-bold text-[#0C2541]">
          {{ formatRupiah(item.value) }}
        </p>
      </div>
    </div>
    <div class="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm font-semibold text-[#0C2541]">
      Status: {{ summary.deficitStatus }}
    </div>
  </section>
</template>
