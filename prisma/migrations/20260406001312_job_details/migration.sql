-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "experience_level" TEXT,
ADD COLUMN     "is_remote" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "source" TEXT;
