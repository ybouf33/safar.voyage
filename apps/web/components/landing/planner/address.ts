/**
 * OpenStreetMap hands back the whole administrative chain ("Riyad Chennaoui, Rue de la Bahia,
 * Douar Graoua, Medina, Arrondissement de Marrakech-Medina, ..., Marrakech-Safi, 40040, Morocco").
 * A card only has room for the street and the district, so drop the name (the title already has
 * it), the postcode and everything administrative, and keep the first two parts that survive.
 */
const ADMIN =
  /^(arrondissement|pr[ée]fecture|pachalik|province|r[ée]gion|commune|cercle|district|marrakech-safi|marrakesh-safi|morocco|maroc|\u0627\u0644\u0645\u063a\u0631\u0628|\u0645\u0642\u0627\u0637\u0639\u0629|\u0639\u0645\u0627\u0644\u0629|\u0625\u0642\u0644\u064a\u0645|\u062c\u0647\u0629)\b/i

export function shortAddress(address?: string | null, name?: string | null): string {
  if (!address) return ''
  const parts = address.split(',').map((one) => one.trim()).filter(Boolean)
  const out: string[] = []
  for (const part of parts) {
    if (/^\d{4,6}$/.test(part)) continue
    if (name && part.toLowerCase() === name.trim().toLowerCase()) continue
    if (ADMIN.test(part)) continue
    out.push(part)
    if (out.length === 2) break
  }
  return out.join(', ')
}
