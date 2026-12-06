<script setup lang="ts">
import type { ManualAccountDto } from '~/../shared/types/manual-account'
import type { MemberDto } from '~/../shared/types/member'

const types = [
  { value: 'SIMPANAN_MASUK', label: 'Pemasukan simpanan', direction: 'in', member: true },
  { value: 'HIBAH_MASUK', label: 'Pemasukan hibah', direction: 'in', member: false },
  { value: 'PENARIKAN_SIMPANAN', label: 'Pengeluaran simpanan', direction: 'out', member: true },
  { value: 'BEBAN_OPERASIONAL', label: 'Pengeluaran operasional', direction: 'out', member: false }
] as const
const form = reactive({ txType: 'SIMPANAN_MASUK', amount: '', txDate: new Date().toISOString().slice(0, 10), description: '', memberId: '', destinationAccount: '', sourceAccount: '', fundPurpose: '' })
const accounts = ref<ManualAccountDto[]>([])
const members = ref<MemberDto[]>([])
const query = ref('')
const file = ref<File | null>(null)
const error = ref('')
const success = ref('')
const loading = ref(false)
const idempotencyKey = ref('')
const uploadProgress = ref(0)
const transactionTypeOptions = types.map(type => ({ label: type.label, value: type.value }))
const selectedType = computed(() => types.find(type => type.value === form.txType) ?? types[0])
const formattedAmount = computed(() => form.amount ? `Rp${Number(form.amount.replace(/\D/g, '')).toLocaleString('id-ID')}` : '')

function createIdempotencyKey() {
  const uuid = globalThis.crypto?.randomUUID
  if (typeof uuid === 'function') return uuid.call(globalThis.crypto)
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

watch(query, async (value) => {
  if (value.trim().length < 2) {
    members.value = []
    return
  }
  try {
    members.value = (await $fetch<{ items: MemberDto[] }>('/api/members/lookup', { query: { q: value } })).items
  } catch {
    members.value = []
  }
})

onMounted(async () => {
  try {
    accounts.value = (await $fetch<{ items: ManualAccountDto[] }>('/api/admin/manual-accounts', { query: { status: 'ACTIVE', limit: 100 } })).items
  } catch {
    error.value = 'Rekening aktif tidak dapat dimuat.'
  }
})

function onAmountInput(value: string) {
  form.amount = value.replace(/\D/g, '')
}
async function readAttachment(): Promise<{ fileBase64: string, fileName: string, mimeType: string }> {
  if (!file.value) throw new Error('Bukti transaksi wajib diunggah.')
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.value.type)) throw new Error('Bukti harus JPG, PNG, atau PDF.')
  if (file.value.size > 5 * 1024 * 1024) throw new Error('Ukuran bukti maksimal 5 MB.')
  uploadProgress.value = 25
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Bukti gagal dibaca.'))
    reader.readAsDataURL(file.value!)
  })
  uploadProgress.value = 100
  return { fileBase64: data.split(',')[1] ?? '', fileName: file.value.name, mimeType: file.value.type }
}
async function submit() {
  if (loading.value) return
  error.value = ''
  success.value = ''
  loading.value = true
  try {
    const attachment = await readAttachment()
    const payload = { ...form, amount: Number(form.amount), memberId: selectedType.value.member ? form.memberId : undefined, sourceAccount: selectedType.value.direction === 'out' ? form.sourceAccount : undefined, destinationAccount: selectedType.value.direction === 'in' ? form.destinationAccount : undefined, fundPurpose: form.txType === 'HIBAH_MASUK' ? form.fundPurpose : undefined, attachment }
    const result = await $fetch<{ id: string }>('/api/admin/transactions', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey.value || (idempotencyKey.value = createIdempotencyKey()) }, body: payload })
    success.value = `Transaksi berhasil disimpan dengan ID ${result.id}.`
  } catch (err: unknown) {
    error.value = err instanceof Error ? err.message : 'Transaksi gagal disimpan. Periksa kembali data dan coba lagi.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form
    class="space-y-5"
    @submit.prevent="submit"
  >
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        label="Jenis transaksi"
        required
      >
        <USelect
          v-model="form.txType"
          :items="transactionTypeOptions"
          class="w-full"
        />
      </UFormField>
      <UFormField
        label="Tanggal"
        required
      >
        <UInput
          v-model="form.txDate"
          type="date"
          class="w-full"
        />
      </UFormField>
    </div>
    <UFormField
      label="Nominal"
      required
    >
      <UInput
        :model-value="formattedAmount"
        inputmode="numeric"
        placeholder="Rp0"
        class="w-full"
        @update:model-value="onAmountInput"
      />
    </UFormField>
    <UFormField
      v-if="selectedType.member"
      label="Anggota"
      required
    >
      <UInput
        v-model="query"
        placeholder="Cari nama atau nomor anggota"
        class="w-full"
      /><div
        v-if="members.length"
        class="mt-2 overflow-hidden rounded-lg border bg-white"
      >
        <button
          v-for="member in members"
          :key="member.id"
          type="button"
          class="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
          @click="form.memberId = member.id; query = member.name"
        >
          {{ member.name }} <span class="text-xs text-slate-500">{{ member.status }}</span>
        </button>
      </div>
    </UFormField>
    <UFormField
      v-if="selectedType.direction === 'in'"
      label="Rekening tujuan"
      required
    >
      <USelect
        v-model="form.destinationAccount"
        :items="accounts.map(account => ({ label: `${account.name}${account.accountNumber ? ` · ${account.accountNumber}` : ''}`, value: account.id }))"
        placeholder="Pilih rekening aktif"
        class="w-full"
      />
    </UFormField>
    <UFormField
      v-else
      label="Rekening sumber"
      required
    >
      <USelect
        v-model="form.sourceAccount"
        :items="accounts.map(account => ({ label: `${account.name}${account.accountNumber ? ` · ${account.accountNumber}` : ''}`, value: account.id }))"
        placeholder="Pilih rekening aktif"
        class="w-full"
      />
    </UFormField>
    <UFormField
      v-if="form.txType === 'HIBAH_MASUK'"
      label="Tujuan hibah"
      required
    >
      <USelect
        v-model="form.fundPurpose"
        :items="[{ label: 'Penutupan defisit', value: 'PENUTUPAN_DEFISIT' }, { label: 'Modal putar', value: 'MODAL_PUTAR' }, { label: 'Operasional', value: 'OPERASIONAL' }]"
        class="w-full"
      />
    </UFormField>
    <UFormField
      label="Keterangan"
      required
    >
      <UTextarea
        v-model="form.description"
        :rows="3"
        class="w-full"
      />
    </UFormField>
    <UFormField
      label="Bukti transaksi (JPG, PNG, PDF; maksimal 5 MB)"
      required
    >
      <UInput
        type="file"
        accept=".jpg,.jpeg,.png,.pdf"
        class="w-full"
        @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null"
      /><div
        v-if="uploadProgress"
        class="mt-2 h-1 rounded bg-slate-100"
      >
        <div
          class="h-1 rounded bg-brand-600 transition-all"
          :style="{ width: `${uploadProgress}%` }"
        />
      </div>
    </UFormField>
    <UAlert
      v-if="error"
      color="error"
      variant="soft"
      :title="error"
    />
    <UAlert
      v-if="success"
      color="success"
      variant="soft"
      :title="success"
    />
    <UButton
      type="submit"
      block
      :loading="loading"
      :disabled="loading"
    >
      Simpan transaksi
    </UButton>
  </form>
</template>
