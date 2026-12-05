<script setup lang="ts">
import type { MemberStatus } from '~~/server/database/schema/constants'

type MemberResult = { id: string, name: string, status: MemberStatus }
type MemberProfile = MemberResult & { netSavings: number, remainingReceivable: number, transactions: Array<{ id: string, txDate: string, txType: string, amount: number }>, page: number, totalPages: number }

useSeoMeta({ title: 'Data Anggota & Mutasi | Luber' })

definePageMeta({
  layout: {
    name: 'default',
    props: {
      title: 'Data Anggota & Mutasi',
      subtitle: 'Pencarian anggota & saldo simpanan',
      backTo: '/',
      backLabel: 'Kembali ke Launchpad'
    }
  }
})

const { role } = useRole()
const isMember = computed(() => role.value === 'member')
const query = shallowRef('')
const selected = shallowRef<MemberResult | null>(null)
const results = shallowRef<MemberResult[]>([])
const loading = shallowRef(false)
const errorMessage = shallowRef('')
let timer: ReturnType<typeof setTimeout> | undefined

const ownProfile = shallowRef<MemberProfile | null>(null)
const page = shallowRef(1)

watch(role, async (currentRole) => {
  if (currentRole !== 'member') return
  try {
    const basic = await $fetch<MemberResult>('/api/members/me')
    selected.value = basic
    await loadDetail(basic.id)
  } catch {
    errorMessage.value = 'Profil anggota tidak dapat dimuat.'
  }
}, { immediate: true })

watch(query, (value) => {
  clearTimeout(timer)
  results.value = []
  errorMessage.value = ''
  if (value.trim().length < 2 || isMember.value) return
  timer = setTimeout(async () => {
    loading.value = true
    try {
      const response = await $fetch<{ items: MemberResult[] }>('/api/members/lookup', { query: { q: value.trim() } })
      results.value = response.items
    } catch {
      errorMessage.value = 'Pencarian anggota tidak tersedia.'
    } finally {
      loading.value = false
    }
  }, 300)
})

onBeforeUnmount(() => clearTimeout(timer))

function choose(member: MemberResult) {
  selected.value = member
  query.value = `${member.name} · ${member.id}`
  results.value = []
  loadDetail(member.id)
}

async function loadDetail(id: string) {
  try {
    ownProfile.value = await $fetch<MemberProfile>(`/api/public/members/${encodeURIComponent(id)}`, { query: { page: page.value, limit: 10 } })
  } catch {
    errorMessage.value = 'Detail anggota tidak dapat dimuat.'
  }
}
watch(page, () => {
  if (selected.value) loadDetail(selected.value.id)
})
const formatMoney = (value: number) => `Rp ${value.toLocaleString('id-ID')}`
const formatDate = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(value))
</script>

<template>
  <div class="px-5 py-6">
    <section class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div class="flex items-start gap-3">
        <div class="grid size-12 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-600">
          <UIcon
            name="i-lucide-users"
            class="size-6"
            aria-hidden="true"
          />
        </div>
        <div>
          <h2 class="text-base font-bold text-[#0C2541]">
            Data Anggota
          </h2>
          <p class="mt-1 text-xs leading-relaxed text-slate-500">
            {{ isMember ? 'Profil dan mutasi Anda.' : 'Cari anggota aktif berdasarkan nama atau ID.' }}
          </p>
        </div>
      </div>

      <div
        v-if="!isMember"
        class="relative mt-5"
      >
        <label
          for="member-search"
          class="mb-1.5 block text-xs font-semibold text-slate-700"
        >Cari anggota</label>
        <UInput
          id="member-search"
          v-model="query"
          icon="i-lucide-search"
          size="xl"
          placeholder="Nama atau ID anggota"
          autocomplete="off"
          class="w-full"
          :ui="{ base: 'h-12 rounded-xl' }"
        />
        <div
          v-if="loading"
          class="mt-2 text-xs text-slate-500"
        >
          Mencari anggota...
        </div>
        <div
          v-else-if="errorMessage"
          class="mt-2 text-xs text-red-600"
          role="alert"
        >
          {{ errorMessage }}
        </div>
        <div
          v-else-if="results.length"
          class="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <button
            v-for="member in results"
            :key="member.id"
            type="button"
            class="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left text-sm transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
            @click="choose(member)"
          >
            <span class="font-semibold text-slate-800">{{ member.name }}</span>
            <span class="text-xs text-slate-500">{{ member.id }}</span>
          </button>
        </div>
      </div>

      <div
        v-if="selected"
        class="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"
      >
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="font-bold text-slate-800">
              {{ selected.name }}
            </p>
            <p class="mt-1 text-xs text-slate-500">
              {{ selected.id }}
            </p>
          </div>
          <UBadge
            :color="selected.status === 'ACTIVE' ? 'success' : 'neutral'"
            variant="soft"
          >
            {{ selected.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif' }}
          </UBadge>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-3">
          <div class="rounded-lg bg-white p-3">
            <p class="text-[11px] text-slate-500">
              Simpanan bersih
            </p>
            <p class="mt-1 text-sm font-bold text-slate-400">
              {{ ownProfile ? formatMoney(ownProfile.netSavings) : 'Rp 0' }}
            </p>
          </div>
          <div class="rounded-lg bg-white p-3">
            <p class="text-[11px] text-slate-500">
              Sisa piutang
            </p>
            <p class="mt-1 text-sm font-bold text-slate-400">
              {{ ownProfile ? formatMoney(ownProfile.remainingReceivable) : 'Rp 0' }}
            </p>
          </div>
        </div>
        <div
          v-if="ownProfile"
          class="mt-4"
        >
          <h3 class="text-sm font-bold text-slate-800">
            Mutasi anggota
          </h3><p
            v-if="!ownProfile.transactions.length"
            class="mt-2 text-xs text-slate-500"
          >
            Belum ada mutasi.
          </p><div
            v-else
            class="divide-y divide-slate-200"
          >
            <div
              v-for="tx in ownProfile.transactions"
              :key="tx.id"
              class="flex justify-between py-2 text-xs"
            >
              <span>{{ formatDate(tx.txDate) }} · {{ tx.txType }}</span><strong>{{ formatMoney(tx.amount) }}</strong>
            </div>
          </div><div
            v-if="ownProfile.totalPages > 1"
            class="mt-3 flex justify-end gap-2"
          >
            <UButton
              size="xs"
              :disabled="page <= 1"
              @click="page--"
            >
              Sebelumnya
            </UButton><UButton
              size="xs"
              :disabled="page >= ownProfile.totalPages"
              @click="page++"
            >
              Berikutnya
            </UButton>
          </div>
        </div>
      </div>

      <p
        v-else
        class="mt-6 rounded-xl bg-slate-50 px-4 py-5 text-center text-xs text-slate-500"
      >
        Ketik minimal 2 karakter untuk mencari anggota.
      </p>
    </section>
  </div>
</template>
