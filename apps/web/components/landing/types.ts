import type { CatalogCategoryDto, CatalogCityDto, Interest } from '@safar/shared'

/** City row returned by GET /v1/catalog/cities (city name + active service count + city info). */
export type CityRow = CatalogCityDto

/** Category row returned by GET /v1/catalog/categories. */
export type CategoryRow = CatalogCategoryDto

/**
 * One activity from GET /v1/catalog/services?type=activity, as shown in the landing
 * activities section. Everything here comes from the catalogue: no price, title or
 * rating is written in the component.
 */
export type ActivityCard = {
  id: string
  title: string
  city: string
  priceCents: number
  currency: string
  unit: 'night' | 'person' | 'group' | 'day' | 'trip'
  /** Photo of the city the activity runs in, when the city has one. */
  image: string | null
  focus: string
  /** Where it starts, as the partner wrote it ("Souk Semmarine, Medina"). */
  location: string | null
  /** What the traveller would pick it for; the first one sets the look of its card. */
  interests: Interest[]
}
