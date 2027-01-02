import { ownStayIn, tripLegs, type PartnerItemRow } from '@safar/shared'
import type { PlanItemRow, PlanRow, ServiceRow } from '../../db/schema.js'
import { cookingPlaces } from '../../lib/chef-place.js'
import { offeredServices } from '../../lib/offered-services.js'
import { serializeItem, serializePlan, serializeService, toPartnerPlan } from '../serialize.js'
import { roadsOf } from './roads.js'

/** Where the traveller sleeps when he booked it himself. A driver reads every city, the others only theirs. */
function bookedStay({ plan, service }: { plan: PlanRow; service: ServiceRow }): string | null {
  const legs = tripLegs(plan)
  if (legs.length === 1 || service.type !== 'transport') return ownStayIn(plan, service.city) || null
  return legs.flatMap((leg) => { const name = ownStayIn(plan, leg.city); return name ? [`${leg.city}: ${name}`] : [] }).join(' · ') || null
}

/** Requests and bookings as their partner sees them. */
export async function partnerRowsOf(rows: { item: PlanItemRow; plan: PlanRow; service: ServiceRow }[]): Promise<PartnerItemRow[]> {
  const [roads, offered, kitchens] = await Promise.all([roadsOf(rows), offeredServices(rows.map((row) => row.item)), cookingPlaces(rows)])
  return rows.map((row) => {
    // He gets the traveller's number and hotel with the booking, not with the question.
    const booked = row.item.status === 'accepted' && row.plan.status !== 'cancelled'
    return {
      item: serializeItem(row.item, row.service, offered),
      plan: toPartnerPlan(serializePlan(row.plan)),
      service: serializeService(row.service),
      road: roads.get(row.item.id) ?? null,
      contact: booked ? { phone: row.plan.whatsapp || row.plan.travellerContact || null, stay: kitchens.get(row.item.id) || bookedStay(row) } : null,
    }
  })
}
