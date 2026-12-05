<script setup lang="ts">
import type { RecoverySummary } from '../../../shared/types/recovery'

useSeoMeta({ title: 'Dashboard Keuangan | Luber' })

const { data: summary, pending, error } = await useFetch<RecoverySummary>('/api/public/summary')

definePageMeta({
  layout: {
    name: 'default',
    props: {
      title: 'Dashboard Keuangan',
      subtitle: 'Ringkasan kas, piutang, hibah & defisit',
      backTo: '/',
      backLabel: 'Kembali ke Launchpad'
    }
  }
})
</script>

<template>
  <div>
    <div class="px-5 py-6">
      <div
        v-if="pending"
        class="rounded-2xl border border-slate-200/90 bg-white p-6 text-sm text-slate-500"
      >
        Memuat ringkasan pemulihan...
      </div>
      <div
        v-else-if="error"
        class="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-700"
      >
        Ringkasan pemulihan tidak dapat dimuat.
      </div>
      <RecoverySummaryCards
        v-else-if="summary"
        :summary="summary"
      />
      <div
        v-else
        class="rounded-2xl border border-slate-200/90 bg-white p-6 text-sm text-slate-500"
      >
        Belum ada data pemulihan defisit.
      </div>
      <div class="mt-4 rounded-2xl border border-slate-200/90 bg-white p-6 text-center">
        <div class="mx-auto flex size-14 items-center justify-center rounded-2xl bg-blue-50 text-[#2A41CB]">
          <UIcon
            name="i-lucide-layout-dashboard"
            class="size-7"
          />
        </div>
        <h2 class="mt-4 text-base font-bold text-[#0C2541]">
          Dashboard Keuangan Komunitas
        </h2>
        <p class="mt-1.5 text-xs leading-relaxed text-slate-500">
          Ringkasan ini menghitung defisit awal, hibah yang sudah dialokasikan, sisa defisit, dan sisa hibah langsung dari jurnal.
        </p>

        <NuxtLink
          to="/"
          class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2A41CB] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-transform active:scale-95"
        >
          <UIcon
            name="i-lucide-arrow-left"
            class="size-4"
          />
          <span>Kembali ke Launchpad</span>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
