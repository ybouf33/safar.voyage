-- The browsers that follow a trip. `last_day` is the last morning each was told what the day holds.
CREATE TABLE `push_subscriptions` (
	`id` varchar(36) NOT NULL,
	`plan_id` varchar(36) NOT NULL,
	`endpoint_hash` varchar(64) NOT NULL,
	`endpoint` varchar(1000) NOT NULL,
	`p256dh` varchar(120) NOT NULL,
	`auth` varchar(40) NOT NULL,
	`last_day` varchar(10),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `push_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `push_subscriptions_plan_browser` UNIQUE(`plan_id`, `endpoint_hash`),
	CONSTRAINT `push_subscriptions_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE cascade
);
