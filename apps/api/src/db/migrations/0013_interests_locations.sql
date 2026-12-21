ALTER TABLE `services` ADD `location` varchar(200);
--> statement-breakpoint
ALTER TABLE `services` ADD `lat` double;
--> statement-breakpoint
ALTER TABLE `services` ADD `lon` double;
--> statement-breakpoint
ALTER TABLE `services` ADD `interests` json;
--> statement-breakpoint
ALTER TABLE `services` ADD `stay_kind` enum('riad','hotel','villa');
--> statement-breakpoint
ALTER TABLE `plans` ADD `interests` json;
--> statement-breakpoint
ALTER TABLE `plans` ADD `stay_mode` enum('recommend','booked') DEFAULT 'recommend' NOT NULL;
--> statement-breakpoint
ALTER TABLE `plans` ADD `stay_name` varchar(200);
