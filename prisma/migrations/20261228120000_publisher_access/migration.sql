BEGIN;
-- CreateEnum
CREATE TYPE "PublisherRole" AS ENUM ('ADMIN', 'EDITOR', 'READER');

-- CreateTable
CREATE TABLE "PublisherProfile" (
    "version" INTEGER NOT NULL,
    "configuration" JSONB NOT NULL,
    "activeSlot" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublisherProfile_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "PublisherAccount" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "credentialVersion" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublisherAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublisherWorkspace" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublisherWorkspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublisherMembership" (
    "workspaceId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "role" "PublisherRole" NOT NULL,
    "grants" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublisherMembership_pkey" PRIMARY KEY ("workspaceId","accountId")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublisherProfile_activeSlot_key" ON "PublisherProfile"("activeSlot");

-- CreateIndex
CREATE UNIQUE INDEX "PublisherAccount_username_key" ON "PublisherAccount"("username");

-- CreateIndex
CREATE UNIQUE INDEX "PublisherWorkspace_name_key" ON "PublisherWorkspace"("name");

-- CreateIndex
CREATE INDEX "PublisherMembership_accountId_idx" ON "PublisherMembership"("accountId");

-- AddForeignKey
ALTER TABLE "PublisherMembership" ADD CONSTRAINT "PublisherMembership_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "PublisherWorkspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublisherMembership" ADD CONSTRAINT "PublisherMembership_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublisherAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
