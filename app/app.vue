<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'id' },
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1' },
    { name: 'theme-color', content: '#2A41CB' }
  ],
  link: [
    { rel: 'icon', href: '/favicon.ico' }
  ]
})

useSeoMeta({
  title: 'Luber - Lunas Bersama',
  description: 'Aplikasi pencatatan keuangan simpan pinjam komunitas berprinsip ta\'awun dan murni bebas riba.'
})
</script>

<template>
  <UApp>
    <!-- 1. Canvas Layar Luar (Background desktop, flex center) -->
    <div class="min-h-dvh w-full bg-slate-100 flex justify-center items-center">
      <!-- 2. Mobile Container Utama (Terkunci max-w-md & h-dvh / h-[92vh]) -->
      <div class="w-full max-w-md h-dvh sm:h-[92vh] bg-[#F7F8FA] sm:rounded-4xl shadow-xl flex min-h-0 flex-col overflow-hidden relative">
        <!-- 3. Area konten utama yang bisa di-scroll -->
        <main class="min-h-0 flex-1 overflow-y-auto scrollbar-none">
          <NuxtLayout>
            <NuxtPage />
          </NuxtLayout>
        </main>
      </div>
    </div>

    <PwaUpdateNotice />
  </UApp>
</template>
