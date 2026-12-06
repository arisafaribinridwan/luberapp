<script setup lang="ts">
import type { AuditLogDto } from '~~/shared/types/audit-log'

defineProps<{
  items: AuditLogDto[]
  pending: boolean
}>()

function formatDate(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value))
}
</script>

<template>
  <div class="rounded-2xl border border-slate-200 bg-white shadow-xs">
    <div class="grid gap-3 p-3">
      <article
        v-for="item in items"
        :key="`card-${item.id}`"
        class="rounded-xl border border-slate-100 p-3 text-xs"
      >
        <div class="flex justify-between gap-3">
          <strong>{{ item.eventType }}</strong><span>{{ formatDate(item.createdAt) }}</span>
        </div>
        <p class="mt-2">
          {{ item.summary }}
        </p>
        <p class="mt-2 text-slate-500">
          {{ item.actor?.name ?? 'Sistem / anonim' }} · {{ item.targetType ? `${item.targetType}: ${item.targetId}` : '—' }}
        </p>
      </article>
      <p
        v-if="!pending && items.length === 0"
        class="px-4 py-6 text-center text-slate-500"
      >
        Belum ada log yang cocok dengan filter.
      </p>
    </div>
  </div>
</template>
