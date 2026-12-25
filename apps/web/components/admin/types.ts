import type { PartnerDetails, PartnerKind, PlanDto, PlanItemDto, TotalsDto } from '@safar/shared'

export type AdminPartner = {
  id: string
  userId: string | null
  name: string
  type: string
  kind: PartnerKind | null
  details: PartnerDetails | null
  city: string
  phone: string
  whatsapp: string
  notes: string | null
  active: boolean
  responseTargetHours: number
  /** What a new service of this partner starts tagged with. */
  defaultInterests?: string[]
  createdAt: string
}

export type AdminPlan = {
  plan: PlanDto
  totals: TotalsDto
  items: PlanItemDto[]
}

export type AdminService = {
  id: string
  partnerId: string
  type: string
  title: string
  city: string
  description: string | null
  priceCents: number
  currency: string
  unit: string
  capacity: number
  minNights: number
  season: string
  active: boolean
  /** Only returned by GET /v1/admin/services. */
  partnerName?: string
  partnerActive?: boolean
  /** The interest keys this service is good for. */
  interests?: string[]
}
