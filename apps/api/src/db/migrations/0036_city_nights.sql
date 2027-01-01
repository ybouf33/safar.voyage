-- Nights in each city of a trip, in the order of `cities`. Null on trips planned in one city.
ALTER TABLE `plans` ADD `city_nights` json;
