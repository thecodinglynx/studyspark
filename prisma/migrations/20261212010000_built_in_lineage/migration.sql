-- DropForeignKey
ALTER TABLE "LineageChart" DROP CONSTRAINT "LineageChart_subjectId_fkey";

-- DropForeignKey
ALTER TABLE "LineageProgress" DROP CONSTRAINT "LineageProgress_subjectId_fkey";

-- DropIndex
DROP INDEX "LineageProgress_subjectId_idx";

-- AlterTable
ALTER TABLE "LineageProgress" DROP CONSTRAINT "LineageProgress_pkey",
DROP COLUMN "subjectId",
ADD CONSTRAINT "LineageProgress_pkey" PRIMARY KEY ("userId", "itemKey");

-- DropTable
DROP TABLE "LineageChart";

