import type { ManualAccountStatus } from '~~/server/database/schema/constants'

export type ManualAccountDto = {
  id: string
  name: string
  accountNumber: string | null
  holderName: string
  status: ManualAccountStatus
  createdAt: string
  updatedAt: string
}

export type ManualAccountListResponse = {
  items: ManualAccountDto[]
  page: number
  limit: number
  total: number
  totalPages: number
}
