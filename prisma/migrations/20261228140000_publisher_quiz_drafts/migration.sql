BEGIN;
-- CreateTable
CREATE TABLE "PublisherQuiz" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "sourceQuizId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "questionCount" INTEGER NOT NULL,
    "document" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdByAccountId" UUID NOT NULL,
    "updatedByAccountId" UUID NOT NULL,

    CONSTRAINT "PublisherQuiz_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublisherQuiz_sourceQuizId_key" ON "PublisherQuiz"("sourceQuizId");

-- CreateIndex
CREATE INDEX "PublisherQuiz_workspaceId_id_idx" ON "PublisherQuiz"("workspaceId", "id");

-- AddForeignKey
ALTER TABLE "PublisherQuiz" ADD CONSTRAINT "PublisherQuiz_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "PublisherWorkspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublisherQuiz" ADD CONSTRAINT "PublisherQuiz_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "PublisherAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublisherQuiz" ADD CONSTRAINT "PublisherQuiz_updatedByAccountId_fkey" FOREIGN KEY ("updatedByAccountId") REFERENCES "PublisherAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
