<script setup lang="ts">
useSeoMeta({ title: 'Tambah Transaksi | Luber' })
definePageMeta({ layout: { name: 'default', props: { title: 'Tambah Transaksi', subtitle: 'Catat pemasukan atau pengeluaran', backTo: '/transactions' } } })
</script>

<template>
  <div class="mx-auto max-w-2xl px-5 py-6">
    <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <TransactionsForm />
    </div>
  </div>
</template>
