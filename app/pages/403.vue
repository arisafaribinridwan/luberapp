<script setup lang="ts">
definePageMeta({ layout: false })
useSeoMeta({ title: 'Akses Ditolak | Luber' })
</script>

<template>
  <main class="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#F8F9FB] p-6 text-center text-[#0C2541]">
    <UIcon
      name="i-lucide-shield-x"
      class="size-12 text-[#2A41CB]"
      aria-hidden="true"
    />
    <h1 class="text-2xl font-bold">
      Akses ditolak
    </h1>
    <p class="max-w-sm text-sm text-[#737B86]">
      Anda tidak memiliki izin untuk membuka halaman ini.
    </p>
    <NuxtLink
      to="/"
      class="rounded-lg bg-[#2A41CB] px-5 py-3 font-medium text-white"
    >
      Kembali ke menu utama
    </NuxtLink>
  </main>
</template>
