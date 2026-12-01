-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLERK', 'REVIEWER', 'APPROVING_OFFICER', 'ADMIN');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('RECEIVED', 'DOCUMENT_VERIFICATION', 'SECONDARY_REVIEW', 'FINAL_REVIEW', 'RETURNED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "Stage" AS ENUM ('DOCUMENT_VERIFICATION', 'SECONDARY_REVIEW', 'FINAL_REVIEW');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('IDENTITY_PROOF', 'ADDRESS_PROOF', 'INCOME_PROOF', 'SELF_DECLARATION', 'AGE_PROOF', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'VERIFIED', 'NEEDS_CLARIFICATION', 'INVALID');

-- CreateEnum
CREATE TYPE "CheckResult" AS ENUM ('PENDING', 'VERIFIED', 'NEEDS_CLARIFICATION', 'MISSING', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "CheckType" AS ENUM ('IDENTITY_PROOF', 'ADDRESS_PROOF', 'INCOME_PROOF', 'SELF_DECLARATION', 'DOCUMENT_LEGIBILITY', 'APPLICANT_DETAILS_CONSISTENCY', 'FEE_PAYMENT', 'CLERK_FINDINGS_REVIEWED', 'INCOME_SOURCES_REVIEWED', 'INCOME_CALCULATION_VERIFIED', 'DISCREPANCIES_ADDRESSED', 'EVIDENCE_REVIEWED', 'PRIOR_FINDINGS_REVIEWED');

-- CreateEnum
CREATE TYPE "WorkflowAction" AS ENUM ('CREATED', 'ASSIGNED', 'VERIFICATION_STARTED', 'DOCUMENT_UPLOADED', 'DOCUMENT_STATUS_CHANGED', 'CHECK_RECORDED', 'INCOME_ENTRY_ADDED', 'INCOME_ENTRY_REMOVED', 'AI_ANALYSIS_COMPLETED', 'AI_ANALYSIS_FAILED', 'AI_FEEDBACK_RECORDED', 'FORWARDED', 'RETURNED', 'RESUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AITask" AS ENUM ('DOCUMENT_ANALYSIS', 'INCOME_REVIEW', 'CASE_SUMMARY', 'DRAFT_REMARKS');

-- CreateEnum
CREATE TYPE "AIStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "AIFeedback" AS ENUM ('HELPFUL', 'PARTIALLY_HELPFUL', 'NOT_HELPFUL', 'INCORRECT');

-- CreateEnum
CREATE TYPE "DecisionType" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "IncomePeriod" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "IncomeSource" AS ENUM ('SALARY', 'BUSINESS', 'AGRICULTURE', 'PENSION', 'RENTAL', 'OTHER');

-- CreateEnum
CREATE TYPE "EntryOrigin" AS ENUM ('AI_SUGGESTED', 'OFFICER_ENTERED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameLocal" TEXT,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "designation" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'hi',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userAgent" TEXT,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthAttempt" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "ipHash" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "applicantName" TEXT NOT NULL,
    "applicantNameLocal" TEXT,
    "guardianName" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "locality" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "occupation" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "householdSize" INTEGER NOT NULL,
    "incomeYear" TEXT NOT NULL,
    "declaredAnnualIncome" INTEGER NOT NULL,
    "feePaid" BOOLEAN NOT NULL DEFAULT true,
    "feeReceiptNumber" TEXT,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'RECEIVED',
    "returnedFromStatus" "ApplicationStatus",
    "resubmissionCount" INTEGER NOT NULL DEFAULT 0,
    "assignedOfficerId" TEXT,
    "createdById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "deadlineAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "category" "DocumentCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "replacesId" TEXT,
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "verificationStatus" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
    "officerRemarks" TEXT,
    "uploadedById" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationCheck" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "stage" "Stage" NOT NULL,
    "checkType" "CheckType" NOT NULL,
    "documentId" TEXT,
    "result" "CheckResult" NOT NULL DEFAULT 'PENDING',
    "remarks" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncomeEntry" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "documentId" TEXT,
    "source" "IncomeSource" NOT NULL,
    "description" TEXT NOT NULL,
    "period" "IncomePeriod" NOT NULL,
    "amount" INTEGER NOT NULL,
    "financialYear" TEXT NOT NULL,
    "origin" "EntryOrigin" NOT NULL,
    "aiAnalysisId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,

    CONSTRAINT "IncomeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowEvent" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" "Role",
    "action" "WorkflowAction" NOT NULL,
    "fromStatus" "ApplicationStatus",
    "toStatus" "ApplicationStatus",
    "remarks" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAnalysis" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "stage" "Stage" NOT NULL,
    "task" "AITask" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "inputFingerprint" TEXT NOT NULL,
    "inputDocumentVersions" JSONB NOT NULL,
    "status" "AIStatus" NOT NULL DEFAULT 'PENDING',
    "result" JSONB,
    "errorCode" TEXT,
    "latencyMs" INTEGER,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "feedback" "AIFeedback",
    "feedbackNote" TEXT,
    "feedbackById" TEXT,
    "feedbackAt" TIMESTAMP(3),

    CONSTRAINT "AIAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Decision" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "type" "DecisionType" NOT NULL,
    "reason" TEXT NOT NULL,
    "certificateNumber" TEXT,
    "decidedById" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Decision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "AuthAttempt_identifier_createdAt_idx" ON "AuthAttempt"("identifier", "createdAt");

-- CreateIndex
CREATE INDEX "AuthAttempt_ipHash_createdAt_idx" ON "AuthAttempt"("ipHash", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Application_referenceNumber_key" ON "Application"("referenceNumber");

-- CreateIndex
CREATE INDEX "Application_status_deadlineAt_idx" ON "Application"("status", "deadlineAt");

-- CreateIndex
CREATE INDEX "Application_assignedOfficerId_status_idx" ON "Application"("assignedOfficerId", "status");

-- CreateIndex
CREATE INDEX "Application_locality_idx" ON "Application"("locality");

-- CreateIndex
CREATE INDEX "Application_submittedAt_idx" ON "Application"("submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Document_storageKey_key" ON "Document"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "Document_replacesId_key" ON "Document"("replacesId");

-- CreateIndex
CREATE INDEX "Document_applicationId_isCurrent_idx" ON "Document"("applicationId", "isCurrent");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationCheck_applicationId_stage_checkType_key" ON "VerificationCheck"("applicationId", "stage", "checkType");

-- CreateIndex
CREATE INDEX "IncomeEntry_applicationId_removedAt_idx" ON "IncomeEntry"("applicationId", "removedAt");

-- CreateIndex
CREATE INDEX "WorkflowEvent_applicationId_createdAt_idx" ON "WorkflowEvent"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "WorkflowEvent_createdAt_idx" ON "WorkflowEvent"("createdAt");

-- CreateIndex
CREATE INDEX "WorkflowEvent_action_createdAt_idx" ON "WorkflowEvent"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AIAnalysis_applicationId_task_createdAt_idx" ON "AIAnalysis"("applicationId", "task", "createdAt");

-- CreateIndex
CREATE INDEX "AIAnalysis_inputFingerprint_status_idx" ON "AIAnalysis"("inputFingerprint", "status");

-- CreateIndex
CREATE INDEX "AIAnalysis_createdById_createdAt_idx" ON "AIAnalysis"("createdById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Decision_applicationId_key" ON "Decision"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "Decision_certificateNumber_key" ON "Decision"("certificateNumber");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_assignedOfficerId_fkey" FOREIGN KEY ("assignedOfficerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_replacesId_fkey" FOREIGN KEY ("replacesId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationCheck" ADD CONSTRAINT "VerificationCheck_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationCheck" ADD CONSTRAINT "VerificationCheck_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationCheck" ADD CONSTRAINT "VerificationCheck_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowEvent" ADD CONSTRAINT "WorkflowEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysis" ADD CONSTRAINT "AIAnalysis_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysis" ADD CONSTRAINT "AIAnalysis_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysis" ADD CONSTRAINT "AIAnalysis_feedbackById_fkey" FOREIGN KEY ("feedbackById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Append-only audit trail and final decisions.
-- Row-level UPDATE/DELETE are rejected at the database level so that no
-- application code path (or mistaken query) can rewrite history.
-- TRUNCATE (used only by the local demo reset script) is not affected.
-- Rows still cascade away if their parent application is deleted by a
-- superuser maintenance task; the app itself never deletes applications.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only (% is not allowed)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "WorkflowEvent_append_only"
  BEFORE UPDATE ON "WorkflowEvent"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

CREATE TRIGGER "Decision_append_only"
  BEFORE UPDATE ON "Decision"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- Guard against invalid money values at the database level.
ALTER TABLE "Application" ADD CONSTRAINT "Application_declaredAnnualIncome_range"
  CHECK ("declaredAnnualIncome" >= 0 AND "declaredAnnualIncome" <= 1000000000);
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_amount_range"
  CHECK ("amount" > 0 AND "amount" <= 1000000000);
ALTER TABLE "Application" ADD CONSTRAINT "Application_version_positive" CHECK ("version" >= 1);
