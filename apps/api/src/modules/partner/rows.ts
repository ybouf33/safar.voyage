import type { PartnerItemRow } from '@safar/shared'
import type { PlanItemRow, PlanRow, ServiceRow } from '../../db/schema.js'
import { offeredServices } from '../../lib/offered-services.js'
import { serializeItem, serializePlan, serializeService, toPartnerPlan } from '../serialize.js'
import { roadsOf } from './roads.js'

/** Requests and bookings as their partner sees them. */
export async function partnerRowsOf(rows: { item: PlanItemRow; plan: PlanRow; service: ServiceRow }[]): Promise<PartnerItemRow[]> {
  const [roads, offered] = await Promise.all([roadsOf(rows), offeredServices(rows.map((row) => row.item))])
  return rows.map((row) => {
    // He gets the traveller's number and hotel with the booking, not with the question.
    const booked = row.item.status === 'accepted' && row.plan.status !== 'cancelled'
    return {
      item: serializeItem(row.item, row.service, offered),
      plan: toPartnerPlan(serializePlan(row.plan)),
      service: serializeService(row.service),
      road: roads.get(row.item.id) ?? null,
      contact: booked ? { phone: row.plan.whatsapp || row.plan.travellerContact || null, stay: row.plan.stayName || null } : null,
    }
  })
}
