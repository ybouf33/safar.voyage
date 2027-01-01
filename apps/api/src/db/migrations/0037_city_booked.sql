-- The place the traveller booked himself in each city of a trip, in the order of `cities`; null where Safar finds one.
ALTER TABLE `plans` ADD `city_booked` json;
