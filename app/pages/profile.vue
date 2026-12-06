<script setup lang="ts">
useSeoMeta({ title: 'Profile | Luber' })

definePageMeta({
  layout: {
    name: 'default',
    props: {
      title: 'Profile',
      subtitle: 'Informasi pribadi',
      backTo: '/',
      backLabel: 'Kembali ke Beranda'
    }
  }
})
</script>

<template>
  <div>
    <div class="px-5 py-6">
      <div class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <p class="text-sm text-slate-600">
          Pengaturan autentikasi dua faktor belum tersedia.
        </p>
      </div>
    </div>
  </div>
</template>
