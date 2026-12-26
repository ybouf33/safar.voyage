ALTER TABLE `partners` ADD `default_interests` json;
--> statement-breakpoint
CREATE INDEX `idx_services_interests` ON `services` ((CAST(`interests` AS CHAR(40) ARRAY)));
