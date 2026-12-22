CREATE TABLE `fans` (
	`code` text NOT NULL,
	`slot` integer NOT NULL,
	`secret` text NOT NULL,
	`name` text NOT NULL,
	`x` real NOT NULL,
	`z` real NOT NULL,
	`action` text,
	`until` integer DEFAULT 0 NOT NULL,
	`muted` integer DEFAULT 0 NOT NULL,
	`last` integer NOT NULL,
	PRIMARY KEY(`code`, `slot`),
	FOREIGN KEY (`code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `frames` (
	`code` text NOT NULL,
	`slot` integer NOT NULL,
	`seq` integer NOT NULL,
	`data` text NOT NULL,
	`meta` text NOT NULL,
	PRIMARY KEY(`code`, `slot`),
	FOREIGN KEY (`code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`updated` integer NOT NULL,
	`locked` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expiration` ON `rooms` (`updated`);