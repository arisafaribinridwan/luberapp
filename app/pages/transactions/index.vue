<script setup lang="ts">
useSeoMeta({ title: 'Transaksi | Luber' })
definePageMeta({ layout: { name: 'default', props: { title: 'Transaksi', subtitle: 'Pemasukan dan pengeluaran', backTo: '/' } } })
</script>

<template>
  <div class="mx-auto max-w-2xl px-5 py-6">
    <div class="rounded-2xl border border-slate-200 bg-white p-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[#0C2541]">
            Pencatatan transaksi
          </h2><p class="mt-1 text-sm text-slate-500">
            Catat kas dengan bukti yang lengkap.
          </p>
        </div><NuxtLink to="/transactions/new"><UButton>Tambah</UButton></NuxtLink>
      </div>
    </div>
  </div>
</template>
