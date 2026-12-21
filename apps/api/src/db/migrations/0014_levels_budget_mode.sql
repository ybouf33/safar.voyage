ALTER TABLE `services` ADD `level` enum('essential','comfort','vip');
--> statement-breakpoint
ALTER TABLE `plans` ADD `level` enum('essential','comfort','vip') DEFAULT 'comfort' NOT NULL;
--> statement-breakpoint
ALTER TABLE `plans` ADD `budget_mode` enum('set','auto') DEFAULT 'set' NOT NULL;
