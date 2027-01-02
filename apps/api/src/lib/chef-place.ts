import { and, eq, inArray, notInArray } from 'drizzle-orm'
import { cleanServiceTitle, isChef, isHouseChef, ownStayIn } from '@safar/shared'
import { db } from '../db/index.js'
import { partners, planItems, services, type PlanItemRow, type PlanRow, type ServiceRow } from '../db/schema.js'

/**
 * Where a travelling chef cooks: the stay of the trip in his city, or the place the traveller booked
 * himself. By booking id; an empty text when nobody has said yet. The chef of a house is at home.
 */
export async function cookingPlaces(rows: { item: PlanItemRow; service: ServiceRow; plan: PlanRow }[]): Promise<Map<string, string>> {
  const asked = rows.filter(({ service }) => isChef(service) && !isHouseChef(service))
  if (asked.length === 0) return new Map()
  const stays = await db
    .select({ planId: planItems.planId, city: services.city, title: services.title, house: partners.name, address: services.location })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .innerJoin(partners, eq(planItems.partnerId, partners.id))
    .where(and(inArray(planItems.planId, [...new Set(asked.map(({ plan }) => plan.id))]), eq(services.type, 'stay'), notInArray(planItems.status, ['declined', 'expired'])))
  return new Map(
    asked.map(({ item, service, plan }) => {
      const bed = stays.find((one) => one.planId === plan.id && one.city === service.city)
      return [item.id, bed ? [cleanServiceTitle(bed.house), bed.address].filter(Boolean).join(', ') : (ownStayIn(plan, service.city) ?? '')]
    }),
  )
}
