-- The ordered list of cities a trip covers. Additive and safe to run more than once:
-- the ALTER only fires when the column is missing, so an existing database (with or
-- without plans in it) is untouched and no data is rewritten. It does not depend on 0017.
SET @add_plan_cities = (
	SELECT IF(
		COUNT(*) = 0,
		'ALTER TABLE `plans` ADD COLUMN `cities` json NULL',
		'DO 0'
	)
	FROM information_schema.COLUMNS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plans' AND COLUMN_NAME = 'cities'
);
--> statement-breakpoint
PREPARE add_plan_cities FROM @add_plan_cities;
--> statement-breakpoint
EXECUTE add_plan_cities;
--> statement-breakpoint
DEALLOCATE PREPARE add_plan_cities;
