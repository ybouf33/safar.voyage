ALTER TABLE `plans` ADD COLUMN `flight_number` varchar(12);
--> statement-breakpoint
ALTER TABLE `plans` ADD COLUMN `departure_clock` varchar(5);
--> statement-breakpoint
ALTER TABLE `plans` ADD COLUMN `child_ages` json;
--> statement-breakpoint
ALTER TABLE `plans` ADD COLUMN `driver_age` int;
--> statement-breakpoint
ALTER TABLE `plans` ADD COLUMN `traveller_notes` varchar(500);
