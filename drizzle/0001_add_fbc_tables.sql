CREATE TABLE `fbc_records` (
	`id` varchar(64) NOT NULL,
	`kind` enum('transaction','member','session','assessment','plan','announcement') NOT NULL,
	`data` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `fbc_records_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `fbc_role_assignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`openId` varchar(64) NOT NULL,
	`appRole` enum('pengurus','pembina') NOT NULL,
	`grantedByOpenId` varchar(64) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `fbc_role_assignments_id` PRIMARY KEY(`id`),
	CONSTRAINT `fbc_role_assignments_openId_unique` UNIQUE(`openId`)
);
