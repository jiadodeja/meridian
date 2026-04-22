/*
  Warnings:

  - You are about to drop the column `tag` on the `documents` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('Draft', 'Active', 'Archived');

-- AlterTable
ALTER TABLE "documents" DROP COLUMN "tag",
ADD COLUMN     "status" "DocumentStatus" NOT NULL DEFAULT 'Draft',
ADD COLUMN     "tags" TEXT[];
