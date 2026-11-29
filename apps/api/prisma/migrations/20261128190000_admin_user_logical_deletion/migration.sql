-- User deletion from the Admin is logical to preserve payment, order and payout history.
ALTER TABLE "User" ADD COLUMN "adminDeletedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "adminDeletedBy" TEXT;
CREATE INDEX "User_adminDeletedAt_idx" ON "User"("adminDeletedAt");
