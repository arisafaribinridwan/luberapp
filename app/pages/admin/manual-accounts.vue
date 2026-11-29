<script setup lang="ts">
import type { ManualAccountDto, ManualAccountListResponse } from '~~/shared/types/manual-account'
import type { ManualAccountStatus } from '~~/server/database/schema/constants'

definePageMeta({
  layout: {
    name: 'default',
    props: {
      title: 'Rekening',
      subtitle: 'Kelola rekening pusat komunitas',
      backTo: '/',
      backLabel: 'Kembali ke menu utama'
    }
  }
})
useSeoMeta({ title: 'Rekening Manual | Luber' })

const LIMIT = 20
const query = shallowRef('')
const debouncedQuery = shallowRef('')
const filter = shallowRef<'ALL' | ManualAccountStatus>('ALL')
const page = shallowRef(1)
const saving = shallowRef(false)
const notice = shallowRef('')
const actionError = shallowRef('')
const formError = shallowRef('')
const actionTarget = shallowRef<ManualAccountDto | null>(null)
const statusTarget = shallowRef<ManualAccountDto | null>(null)
const deleteTarget = shallowRef<ManualAccountDto | null>(null)
const actionDrawerOpen = shallowRef(false)
const formOpen = shallowRef(false)
const editing = shallowRef<ManualAccountDto | null>(null)
const form = reactive({ id: '', name: '', holderName: '', accountNumber: '' })

const filters = [
  { key: 'ALL' as const, label: 'Semua' },
  { key: 'ACTIVE' as const, label: 'Aktif' },
  { key: 'INACTIVE' as const, label: 'Nonaktif' }
]

const { data, status, error, refresh } = await useFetch<ManualAccountListResponse>('/api/admin/manual-accounts', {
  query: computed(() => ({
    q: debouncedQuery.value || undefined,
    status: filter.value === 'ALL' ? undefined : filter.value,
    page: page.value,
    limit: LIMIT
  })),
  default: () => ({ items: [], page: 1, limit: LIMIT, total: 0, totalPages: 1 }),
  dedupe: 'cancel'
})

const accounts = computed(() => data.value.items)
const total = computed(() => data.value.total)
const totalPages = computed(() => Math.max(1, data.value.totalPages))
const loading = computed(() => status.value === 'pending')
const hasPrev = computed(() => page.value > 1)
const hasNext = computed(() => page.value < totalPages.value)
const loadError = computed(() => error.value ? 'Data rekening tidak dapat dimuat. Coba lagi.' : '')

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(query, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedQuery.value = value.trim()
    page.value = 1
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

function setFilter(next: 'ALL' | ManualAccountStatus) {
  filter.value = next
  page.value = 1
}
function openCreate() {
  editing.value = null
  Object.assign(form, { id: '', name: '', holderName: '', accountNumber: '' })
  formError.value = ''
  formOpen.value = true
}
function openEdit(account: ManualAccountDto) {
  editing.value = account
  Object.assign(form, { id: account.id, name: account.name, holderName: account.holderName, accountNumber: account.accountNumber ?? '' })
  formError.value = ''
  actionDrawerOpen.value = false
  formOpen.value = true
}
function openActions(account: ManualAccountDto) {
  actionTarget.value = account
  actionDrawerOpen.value = true
}
function requestStatusChange() {
  statusTarget.value = actionTarget.value
  actionDrawerOpen.value = false
}
function requestDelete() {
  deleteTarget.value = actionTarget.value
  actionDrawerOpen.value = false
}
function showNotice(message: string) {
  notice.value = message
  setTimeout(() => {
    notice.value = ''
  }, 3500)
}

async function saveAccount() {
  if (saving.value) return
  formError.value = ''
  if (!editing.value && !form.id.trim()) {
    formError.value = 'Kode rekening wajib diisi.'
    return
  }
  if (!form.name.trim() || !form.holderName.trim()) {
    formError.value = 'Nama rekening dan pemilik wajib diisi.'
    return
  }
  saving.value = true
  try {
    const body = { name: form.name, holderName: form.holderName, accountNumber: form.accountNumber || null, ...(editing.value ? {} : { id: form.id }) }
    await $fetch(editing.value ? `/api/admin/manual-accounts/${encodeURIComponent(editing.value.id)}` : '/api/admin/manual-accounts', {
      method: editing.value ? 'PATCH' : 'POST',
      body
    })
    formOpen.value = false
    showNotice(editing.value ? 'Rekening berhasil diperbarui.' : 'Rekening berhasil ditambahkan.')
    await refresh()
  } catch (caught) {
    formError.value = (caught as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Rekening tidak dapat disimpan.'
  } finally {
    saving.value = false
  }
}

async function toggleStatus() {
  const target = statusTarget.value
  if (!target || saving.value) return
  saving.value = true
  try {
    const next = target.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    await $fetch(`/api/admin/manual-accounts/${encodeURIComponent(target.id)}`, { method: 'PATCH', body: { status: next } })
    statusTarget.value = null
    showNotice(next === 'ACTIVE' ? 'Rekening diaktifkan.' : 'Rekening dinonaktifkan.')
    await refresh()
  } catch (caught) {
    actionError.value = (caught as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Status rekening tidak dapat diubah.'
  } finally {
    saving.value = false
  }
}

async function deleteAccount() {
  const target = deleteTarget.value
  if (!target || saving.value) return
  saving.value = true
  try {
    await $fetch(`/api/admin/manual-accounts/${encodeURIComponent(target.id)}`, { method: 'DELETE' })
    deleteTarget.value = null
    showNotice('Rekening berhasil dihapus.')
    await refresh()
  } catch (caught) {
    actionError.value = (caught as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Rekening tidak dapat dihapus.'
  } finally {
    saving.value = false
  }
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?'
</script>

<template>
  <div class="relative flex min-h-full w-full flex-col bg-[#EFF2FE] text-slate-800">
    <div class="shrink-0 space-y-4 rounded-b-[28px] bg-[#2A41CB] px-5 pb-5 text-white shadow-lg shadow-[#1C2868]/20">
      <div class="text-right">
        <UButton
          type="button"
          color="neutral"
          variant="solid"
          icon="i-lucide-plus"
          class="h-10 shrink-0 rounded-full border border-white/20 bg-white/10 px-4 text-xs font-bold shadow-sm transition hover:bg-[#EFF2FE] active:scale-95"
          @click="openCreate"
        >
          Tambah rekening
        </UButton>
      </div>
      <UInput
        v-model="query"
        type="search"
        icon="i-lucide-search"
        size="xl"
        placeholder="Cari nama, kode, atau pemilik"
        aria-label="Cari rekening"
        class="w-full"
        :ui="{ base: 'h-12 rounded-2xl bg-white pl-11 pr-4 text-sm font-medium text-slate-700 shadow-sm outline-none transition focus:border-[#2A41CB]' }"
      />
    </div>

    <nav
      class="flex shrink-0 gap-2 overflow-x-auto px-5 py-4"
      aria-label="Filter status rekening"
    >
      <UButton
        v-for="item in filters"
        :key="item.key"
        type="button"
        :variant="filter === item.key ? 'solid' : 'outline'"
        :color="filter === item.key ? 'primary' : 'neutral'"
        class="h-10 shrink-0 rounded-full border px-4 text-sm font-bold"
        :class="filter === item.key ? 'border-[#2A41CB] bg-[#2A41CB] text-white' : 'border-[#DFE5FC] bg-white text-slate-700'"
        :aria-pressed="filter === item.key"
        @click="setFilter(item.key)"
      >
        {{ item.label }}
        <span
          v-if="filter === item.key"
          class="rounded-full bg-white/20 px-2 py-0.5 text-[11px]"
        >{{ total }}</span>
      </UButton>
    </nav>

    <section class="min-h-0 flex-1 space-y-3 overflow-y-auto px-5">
      <div aria-live="polite">
        <UAlert
          v-if="notice"
          color="success"
          variant="soft"
          role="status"
          icon="i-lucide-badge-check"
          :description="notice"
        />
        <UAlert
          v-if="loadError || actionError"
          color="error"
          variant="soft"
          role="alert"
          icon="i-lucide-circle-alert"
          :description="loadError || actionError"
        />
      </div>
      <div
        v-if="loading && !accounts.length"
        class="space-y-3"
      >
        <USkeleton
          v-for="i in 3"
          :key="i"
          class="h-24 rounded-2xl bg-white/70"
        />
      </div>
      <div
        v-else-if="!accounts.length"
        class="flex flex-col items-center rounded-3xl border border-dashed border-[#C3CDF9] bg-white/60 px-6 py-10 text-center"
      >
        <div class="grid size-14 place-items-center rounded-full bg-[#DFE5FC] text-[#2A41CB]">
          <UIcon
            name="i-lucide-landmark"
            class="size-7"
          />
        </div>
        <p class="mt-4 text-sm font-bold text-slate-900">
          Belum ada rekening
        </p>
        <p class="mt-1 text-xs text-slate-500">
          Tambahkan rekening pusat untuk pencatatan transaksi.
        </p>
      </div>
      <div
        v-else
        class="space-y-3"
        :class="loading ? 'opacity-60' : ''"
        :aria-busy="loading"
      >
        <article
          v-for="account in accounts"
          :key="account.id"
          class="flex items-center gap-3 rounded-2xl border border-[#DFE5FC]/70 bg-white p-3 shadow-sm"
        >
          <span class="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#EFF2FE] text-sm font-extrabold text-[#2A41CB]">{{ initials(account.name) }}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <h2 class="truncate text-sm font-extrabold text-slate-900">
                {{ account.name }}
              </h2>
              <UBadge
                :color="account.status === 'ACTIVE' ? 'success' : 'neutral'"
                variant="soft"
                class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
              >
                {{ account.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif' }}
              </UBadge>
            </div>
            <p class="mt-1 truncate text-xs text-slate-500">
              {{ account.id }} · {{ account.holderName }}
            </p>
            <p class="truncate text-xs text-slate-500">
              {{ account.accountNumber || 'Nomor rekening belum diisi' }}
            </p>
          </div>
          <UButton
            type="button"
            variant="ghost"
            color="primary"
            square
            :aria-label="`Aksi untuk ${account.name}`"
            class="grid size-10 shrink-0 place-items-center rounded-xl bg-[#EFF2FE] text-[#2A41CB] transition hover:bg-[#2A41CB] hover:text-white"
            @click="openActions(account)"
          >
            <UIcon
              name="i-lucide-ellipsis-vertical"
              class="size-5"
            />
          </UButton>
        </article>
      </div>
      <div
        v-if="totalPages > 1"
        class="flex items-center justify-between gap-2 rounded-2xl border border-[#DFE5FC] bg-white px-4 py-2.5"
      >
        <UButton
          type="button"
          variant="ghost"
          color="neutral"
          :disabled="!hasPrev || loading"
          class="h-9 rounded-xl px-3 text-xs font-bold"
          @click="page--"
        >
          Sebelumnya
        </UButton>
        <span class="text-xs font-semibold text-slate-500">{{ page }} / {{ totalPages }}</span>
        <UButton
          type="button"
          variant="ghost"
          color="neutral"
          :disabled="!hasNext || loading"
          class="h-9 rounded-xl px-3 text-xs font-bold"
          @click="page++"
        >
          Berikutnya
        </UButton>
      </div>
    </section>

    <UDrawer
      v-model:open="actionDrawerOpen"
      direction="bottom"
      :handle="false"
      :overlay="true"
      :ui="{ content: 'mx-auto w-full max-w-md rounded-t-[32px] bg-white' }"
    >
      <template #body>
        <div
          v-if="actionTarget"
          class="space-y-2 p-5 pb-7"
        >
          <div class="mb-4 flex items-center justify-between">
            <div>
              <p class="text-xs font-semibold text-slate-500">
                Aksi rekening
              </p><h2 class="mt-1 text-lg font-extrabold text-slate-900">
                {{ actionTarget.name }}
              </h2>
            </div><UButton
              type="button"
              variant="ghost"
              color="neutral"
              square
              aria-label="Tutup menu aksi"
              class="grid size-10 place-items-center rounded-full bg-slate-100"
              @click="actionDrawerOpen = false"
            >
              <UIcon name="i-lucide-x" />
            </UButton>
          </div>
          <UButton
            type="button"
            variant="ghost"
            color="neutral"
            block
            class="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold"
            @click="openEdit(actionTarget)"
          >
            <UIcon
              name="i-lucide-pencil"
              class="size-5 text-[#2A41CB]"
            />Edit rekening
          </UButton>
          <UButton
            type="button"
            variant="ghost"
            :color="actionTarget.status === 'ACTIVE' ? 'error' : 'primary'"
            block
            class="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold"
            @click="requestStatusChange"
          >
            <UIcon
              :name="actionTarget.status === 'ACTIVE' ? 'i-lucide-toggle-right' : 'i-lucide-toggle-left'"
              class="size-5"
            />{{ actionTarget.status === 'ACTIVE' ? 'Nonaktifkan rekening' : 'Aktifkan rekening' }}
          </UButton>
          <UButton
            type="button"
            variant="ghost"
            color="error"
            block
            class="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold text-rose-600"
            @click="requestDelete"
          >
            <UIcon
              name="i-lucide-trash-2"
              class="size-5"
            />Hapus rekening
          </UButton>
        </div>
      </template>
    </UDrawer>

    <UDrawer
      :open="formOpen"
      direction="bottom"
      :handle="false"
      :overlay="true"
      :ui="{ content: 'mx-auto w-full max-w-md rounded-t-[32px] bg-white' }"
      @update:open="formOpen = $event"
    >
      <template #body>
        <form
          class="space-y-4 p-6"
          @submit.prevent="saveAccount"
        >
          <div>
            <h2 class="text-lg font-extrabold text-slate-900">
              {{ editing ? 'Edit rekening' : 'Tambah rekening' }}
            </h2><p class="mt-1 text-xs text-slate-500">
              Isi data rekening pusat komunitas.
            </p>
          </div>
          <UAlert
            v-if="formError"
            color="error"
            variant="soft"
            :description="formError"
          />
          <UFormField
            v-if="!editing"
            label="Kode rekening"
            required
          >
            <UInput
              v-model="form.id"
              placeholder="contoh: bca-bendahara"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Nama rekening"
            required
          >
            <UInput
              v-model="form.name"
              placeholder="BCA Bendahara"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Pemilik"
            required
          >
            <UInput
              v-model="form.holderName"
              placeholder="Bendahara"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Nomor rekening">
            <UInput
              v-model="form.accountNumber"
              placeholder="Opsional"
              class="w-full"
            />
          </UFormField>
          <div class="grid grid-cols-2 gap-2 pt-2">
            <UButton
              type="button"
              variant="soft"
              color="neutral"
              block
              class="rounded-xl py-3 font-bold"
              @click="formOpen = false"
            >
              Batal
            </UButton><UButton
              type="submit"
              color="primary"
              block
              :loading="saving"
              class="rounded-xl bg-[#2A41CB] py-3 font-bold"
            >
              Simpan
            </UButton>
          </div>
        </form>
      </template>
    </UDrawer>

    <UModal
      :open="!!statusTarget"
      :ui="{ content: 'max-w-xs rounded-3xl' }"
      @update:open="(open) => { if (!open && !saving) statusTarget = null }"
    >
      <template #content>
        <div
          v-if="statusTarget"
          class="p-6 text-center"
        >
          <div class="mx-auto grid size-14 place-items-center rounded-full bg-amber-50 text-amber-600">
            <UIcon
              name="i-lucide-circle-alert"
              class="size-6"
            />
          </div><h2 class="mt-4 text-base font-extrabold text-slate-900">
            {{ statusTarget.status === 'ACTIVE' ? 'Nonaktifkan rekening?' : 'Aktifkan rekening?' }}
          </h2><p class="mt-1 text-xs leading-relaxed text-slate-500">
            Rekening nonaktif tidak dapat dipilih untuk transaksi baru.
          </p><div class="mt-5 grid grid-cols-2 gap-2">
            <UButton
              type="button"
              variant="soft"
              color="neutral"
              block
              @click="statusTarget = null"
            >
              Batal
            </UButton><UButton
              type="button"
              color="primary"
              block
              :loading="saving"
              @click="toggleStatus"
            >
              Lanjutkan
            </UButton>
          </div>
        </div>
      </template>
    </UModal>

    <UModal
      :open="!!deleteTarget"
      :ui="{ content: 'max-w-xs rounded-3xl' }"
      @update:open="(open) => { if (!open && !saving) deleteTarget = null }"
    >
      <template #content>
        <div
          v-if="deleteTarget"
          class="p-6 text-center"
        >
          <div class="mx-auto grid size-14 place-items-center rounded-full bg-rose-50 text-rose-600">
            <UIcon
              name="i-lucide-trash-2"
              class="size-6"
            />
          </div><h2 class="mt-4 text-base font-extrabold text-slate-900">
            Hapus rekening?
          </h2><p class="mt-1 text-xs leading-relaxed text-slate-500">
            Rekening yang sudah dipakai transaksi tidak dapat dihapus.
          </p><div class="mt-5 grid grid-cols-2 gap-2">
            <UButton
              type="button"
              variant="soft"
              color="neutral"
              block
              @click="deleteTarget = null"
            >
              Batal
            </UButton><UButton
              type="button"
              color="error"
              block
              :loading="saving"
              @click="deleteAccount"
            >
              Hapus
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
