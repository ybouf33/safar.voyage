-- How the traveller gets from city to city, and the days he has the rental car (null: the whole trip).
ALTER TABLE `plans` ADD `journeys` json;
--> statement-breakpoint
ALTER TABLE `plans` ADD `car_days` json;
