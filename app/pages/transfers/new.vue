<script setup lang="ts">
useSeoMeta({ title: 'Transfer Rekening | Luber' })
definePageMeta({ layout: { name: 'default', props: { title: 'Transfer Rekening', subtitle: 'Pemindahan antar rekening aktif', backTo: '/transfers' } } })
</script>

<template>
  <div class="mx-auto max-w-2xl px-5 py-6">
    <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <TransfersForm />
    </div>
  </div>
</template>
