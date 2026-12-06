<script setup lang="ts">
import type { ManualAccountDto } from '~/../shared/types/manual-account'

const form = reactive({
  sourceAccount: '', destinationAccount: '', amount: '',
  txDate: new Date().toISOString().slice(0, 10), description: ''
})
const accounts = ref<ManualAccountDto[]>([])
const file = ref<File | null>(null)
const error = ref('')
const success = ref('')
const loading = ref(false)
const idempotencyKey = ref('')
const amountLabel = computed(() => form.amount ? `Rp${Number(form.amount).toLocaleString('id-ID')}` : '')

onMounted(async () => {
  try {
    accounts.value = (await $fetch<{ items: ManualAccountDto[] }>('/api/admin/manual-accounts', { query: { status: 'ACTIVE', limit: 100 } })).items
  } catch {
    error.value = 'Rekening aktif tidak dapat dimuat.'
  }
})

function setAmount(value: string) {
  form.amount = value.replace(/\D/g, '')
}

async function submit() {
  if (loading.value) return
  error.value = ''
  success.value = ''
  loading.value = true
  try {
    if (form.sourceAccount === form.destinationAccount) throw new Error('Rekening sumber dan tujuan harus berbeda.')
    if (!file.value) throw new Error('Bukti transfer wajib diunggah.')
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.value.type) || file.value.size > 5 * 1024 * 1024) throw new Error('Bukti harus JPG, PNG, atau PDF dengan ukuran maksimal 5 MB.')
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Bukti gagal dibaca.'))
      reader.readAsDataURL(file.value!)
    })
    const result = await $fetch<{ transactionId: string }>('/api/admin/transfers', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey.value || (idempotencyKey.value = crypto.randomUUID()) },
      body: { ...form, amount: Number(form.amount), attachment: { fileBase64: data.split(',')[1] ?? '', fileName: file.value.name, mimeType: file.value.type } }
    })
    success.value = `Transfer berhasil disimpan dengan ID ${result.transactionId}.`
  } catch (err: unknown) {
    error.value = err instanceof Error ? err.message : 'Transfer gagal disimpan.'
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
        label="Rekening sumber"
        required
      >
        <USelect
          v-model="form.sourceAccount"
          :items="accounts.map(a => ({ label: a.name, value: a.id }))"
          class="w-full"
        />
      </UFormField><UFormField
        label="Rekening tujuan"
        required
      >
        <USelect
          v-model="form.destinationAccount"
          :items="accounts.filter(a => a.id !== form.sourceAccount).map(a => ({ label: a.name, value: a.id }))"
          class="w-full"
        />
      </UFormField>
    </div><UFormField
      label="Nominal"
      required
    >
      <UInput
        :model-value="amountLabel"
        inputmode="numeric"
        placeholder="Rp0"
        class="w-full"
        @update:model-value="setAmount"
      />
    </UFormField><UFormField
      label="Tanggal"
      required
    >
      <UInput
        v-model="form.txDate"
        type="date"
        class="w-full"
      />
    </UFormField><UFormField
      label="Keterangan"
      required
    >
      <UTextarea
        v-model="form.description"
        :rows="3"
        class="w-full"
      />
    </UFormField><UFormField
      label="Bukti transfer (JPG, PNG, PDF; maksimal 5 MB)"
      required
    >
      <UInput
        type="file"
        accept=".jpg,.jpeg,.png,.pdf"
        class="w-full"
        @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null"
      />
    </UFormField><UAlert
      v-if="error"
      color="error"
      variant="soft"
      :title="error"
    /><UAlert
      v-if="success"
      color="success"
      variant="soft"
      :title="success"
    /><UButton
      type="submit"
      block
      :loading="loading"
      :disabled="loading"
    >
      Simpan transfer
    </UButton>
  </form>
</template>
