<script setup lang="ts">
useSeoMeta({ title: 'Transfer Antar Rekening | Luber' })
definePageMeta({ layout: { name: 'default', props: { title: 'Transfer Rekening', subtitle: 'Pemindahan internal antar rekening', backTo: '/' } } })
</script>

<template>
  <div class="mx-auto max-w-2xl px-5 py-6">
    <div class="rounded-2xl border border-slate-200 bg-white p-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold text-[#0C2541]">
            Transfer antar rekening
          </h2><p class="mt-1 text-sm text-slate-500">
            Gunakan rekening aktif dan bukti transfer.
          </p>
        </div><NuxtLink to="/transfers/new"><UButton>Transfer baru</UButton></NuxtLink>
      </div>
    </div>
  </div>
</template>
