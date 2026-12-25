-- النزولات الميدانية: إضافات فقط، وتُشغَّل قبل نشر كود الـ backend الجديد
-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "submissionId" TEXT,
ADD COLUMN     "visitId" TEXT,
ADD COLUMN     "visitLate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "visitNewFamily" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "visitParticipantId" TEXT;

-- CreateTable
CREATE TABLE "FieldVisit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "place" TEXT,
    "token" TEXT NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FieldVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisitVolunteer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VisitVolunteer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisitParticipant" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VisitParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FieldVisit_token_key" ON "FieldVisit"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VisitVolunteer_phone_key" ON "VisitVolunteer"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "VisitParticipant_visitId_volunteerId_key" ON "VisitParticipant"("visitId", "volunteerId");

-- CreateIndex
CREATE UNIQUE INDEX "Case_submissionId_key" ON "Case"("submissionId");

-- CreateIndex
CREATE INDEX "Case_visitId_idx" ON "Case"("visitId");

-- CreateIndex
CREATE INDEX "Case_visitParticipantId_idx" ON "Case"("visitParticipantId");

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "FieldVisit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_visitParticipantId_fkey" FOREIGN KEY ("visitParticipantId") REFERENCES "VisitParticipant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldVisit" ADD CONSTRAINT "FieldVisit_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitParticipant" ADD CONSTRAINT "VisitParticipant_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "FieldVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitParticipant" ADD CONSTRAINT "VisitParticipant_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "VisitVolunteer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

