CREATE TABLE `research_todos` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`text` text NOT NULL,
	`category` text DEFAULT 'experiment' NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`owner` text DEFAULT 'You' NOT NULL,
	`due_at` text,
	`priority` text DEFAULT 'P1' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_research_todos_project_status` ON `research_todos` (`project_id`,`status`);