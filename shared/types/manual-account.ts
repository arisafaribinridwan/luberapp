export type ManualAccountStatus = 'ACTIVE' | 'INACTIVE'

export type ManualAccountDto = {
  id: string
  name: string
  provider: string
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
