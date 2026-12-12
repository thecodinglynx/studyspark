-- CreateTable
CREATE TABLE "LineageChart" (
    "subjectId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LineageChart_pkey" PRIMARY KEY ("subjectId")
);

-- CreateTable
CREATE TABLE "LineageProgress" (
    "userId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "itemKey" TEXT NOT NULL,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "incorrectCount" INTEGER NOT NULL DEFAULT 0,
    "lastStudiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LineageProgress_pkey" PRIMARY KEY ("userId","subjectId","itemKey")
);

-- CreateIndex
CREATE INDEX "LineageProgress_subjectId_idx" ON "LineageProgress"("subjectId");

-- AddForeignKey
ALTER TABLE "LineageChart" ADD CONSTRAINT "LineageChart_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineageProgress" ADD CONSTRAINT "LineageProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineageProgress" ADD CONSTRAINT "LineageProgress_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

