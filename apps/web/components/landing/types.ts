import type { CatalogCategoryDto, CatalogCityDto } from '@safar/shared'

/** City row returned by GET /v1/catalog/cities (city name + active service count + city info). */
export type CityRow = CatalogCityDto

/** Category row returned by GET /v1/catalog/categories. */
export type CategoryRow = CatalogCategoryDto
