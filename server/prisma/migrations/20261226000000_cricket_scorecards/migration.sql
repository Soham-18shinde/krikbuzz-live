ALTER TYPE "CommentaryStatus" ADD VALUE 'PROCESSING';
CREATE TYPE "ExtraType" AS ENUM ('WIDE', 'NO_BALL', 'BYE', 'LEG_BYE');
CREATE TYPE "DismissalType" AS ENUM ('BOWLED', 'CAUGHT', 'LBW', 'STUMPED', 'RUN_OUT', 'HIT_WICKET');

ALTER TABLE "Innings"
  ADD COLUMN "cycle" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "maxOvers" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN "completed" BOOLEAN NOT NULL DEFAULT false;
DROP INDEX "Innings_matchId_number_key";
CREATE UNIQUE INDEX "Innings_match_cycle_number_key" ON "Innings"("matchId", "cycle", "number");

ALTER TABLE "Prediction" ADD COLUMN "cycle" INTEGER NOT NULL DEFAULT 1;
DROP INDEX "Prediction_userId_matchId_inningsNumber_overNumber_key";
DROP INDEX "Prediction_matchId_inningsNumber_overNumber_idx";
CREATE UNIQUE INDEX "Prediction_user_match_cycle_over_key" ON "Prediction"("userId", "matchId", "cycle", "inningsNumber", "overNumber");
CREATE INDEX "Prediction_match_cycle_over_idx" ON "Prediction"("matchId", "cycle", "inningsNumber", "overNumber");

CREATE TABLE "Player" ("id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL);
CREATE TABLE "MatchPlayer" (
  "matchId" TEXT NOT NULL, "playerId" TEXT NOT NULL, "team" TEXT NOT NULL,
  "battingOrder" INTEGER, "bowlingOrder" INTEGER, "playingXI" BOOLEAN NOT NULL DEFAULT false,
  "captain" BOOLEAN NOT NULL DEFAULT false, "keeper" BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY ("matchId", "playerId"),
  FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
ALTER TABLE "Ball"
  ADD COLUMN "strikerId" TEXT REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "nonStrikerId" TEXT REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "bowlerId" TEXT REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "dismissedId" TEXT REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "extraType" "ExtraType",
  ADD COLUMN "nonBatExtraType" "ExtraType",
  ADD COLUMN "dismissalType" "DismissalType",
  ADD COLUMN "boundary" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Commentary"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "lockedAt" TIMESTAMP(3),
  ADD COLUMN "errorCode" TEXT;
CREATE INDEX "Commentary_status_nextAttemptAt_idx" ON "Commentary"("status", "nextAttemptAt");
CREATE TABLE "ProviderUsage" (
  "id" TEXT NOT NULL PRIMARY KEY, "requests" INTEGER NOT NULL DEFAULT 0,
  "lastRequestAt" TIMESTAMP(3), "blockedUntil" TIMESTAMP(3)
);
