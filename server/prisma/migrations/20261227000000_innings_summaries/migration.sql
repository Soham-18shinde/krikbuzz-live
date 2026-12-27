CREATE TABLE "InningsSummary" (
  "inningsId" TEXT NOT NULL PRIMARY KEY,
  "text" TEXT NOT NULL DEFAULT '',
  "status" "CommentaryStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InningsSummary_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "Innings"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "InningsSummary_status_nextAttemptAt_idx" ON "InningsSummary"("status", "nextAttemptAt");
