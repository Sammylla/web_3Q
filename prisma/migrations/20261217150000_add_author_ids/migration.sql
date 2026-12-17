-- Add scalar author IDs for checking which logged-in user created each post.
-- These columns intentionally have no relation or foreign key constraint.
ALTER TABLE "Question" ADD COLUMN "authorId" INTEGER;
ALTER TABLE "Answer" ADD COLUMN "authorId" INTEGER;
