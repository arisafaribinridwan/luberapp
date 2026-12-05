<script setup lang="ts">
import type { SummaryResponse, TransactionFeedResponse } from '../../../shared/types/report'

useSeoMeta({ title: 'Dashboard Keuangan | Luber' })

const { data: summary, pending, error } = await useFetch<SummaryResponse>('/api/public/summary')
const { data: feed, pending: feedPending, error: feedError } = await useFetch<TransactionFeedResponse>('/api/public/transactions', { query: { page: 1, limit: 5 } })
const formatMoney = (value: number | undefined) => `Rp ${(value ?? 0).toLocaleString('id-ID')}`
const formatDate = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(value))

definePageMeta({
  layout: {
    name: 'default',
    props: {
      title: 'Dashboard Keuangan',
      subtitle: 'Ringkasan kas dan transaksi terbaru',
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
        class="grid gap-3 sm:grid-cols-2"
      >
        <USkeleton
          v-for="i in 2"
          :key="i"
          class="h-28 rounded-2xl"
        />
      </div>
      <div
        v-else-if="error"
        class="rounded-2xl border border-red-100 bg-red-50 p-5 text-sm text-red-700"
      >
        Ringkasan tidak dapat dimuat.
      </div>
      <div
        v-else
        class="grid gap-3 sm:grid-cols-2"
      >
        <div
          v-for="item in [{ label: 'Kas Utama', value: summary?.kasUtama }, { label: 'Total Piutang', value: summary?.totalPiutang }]"
          :key="item.label"
          class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
        >
          <p class="text-xs text-slate-500">
            {{ item.label }}
          </p><p class="mt-2 text-2xl font-bold text-[#0C2541]">
            {{ formatMoney(item.value) }}
          </p>
        </div>
      </div>
      <section class="mt-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div class="flex items-center justify-between">
          <h2 class="font-bold text-[#0C2541]">
            Transaksi terbaru
          </h2><NuxtLink
            to="/transactions"
            class="text-xs font-semibold text-[#2A41CB]"
          >Lihat semua transaksi</NuxtLink>
        </div>
        <div
          v-if="feedPending"
          class="mt-4 space-y-3"
        >
          <USkeleton
            v-for="i in 3"
            :key="i"
            class="h-12 rounded-xl"
          />
        </div>
        <p
          v-else-if="feedError"
          class="mt-4 text-sm text-red-600"
        >
          Transaksi tidak dapat dimuat.
        </p>
        <p
          v-else-if="!feed?.items.length"
          class="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500"
        >
          Belum ada transaksi.
        </p>
        <div
          v-else
          class="mt-3 divide-y divide-slate-100"
        >
          <div
            v-for="tx in feed.items"
            :key="tx.id"
            class="flex items-center justify-between gap-3 py-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-800">
                {{ tx.member?.name || tx.txType }}
              </p><p class="text-xs text-slate-500">
                {{ formatDate(tx.txDate) }} · {{ tx.txType }}
              </p>
            </div><p class="text-sm font-bold text-slate-800">
              {{ formatMoney(tx.amount) }}
            </p>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
