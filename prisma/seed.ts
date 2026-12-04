import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SEQUENCE_KEYS = [
  "shipment-tracking",
  "invoice-number",
  "payment-number",
  "customer-number",
  "package-number",
  "delivery-number",
];

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || "owner@example.com";
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!password) {
    throw new Error("SEED_ADMIN_PASSWORD environment variable is required");
  }

  // Owner
  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      name: "Business Owner",
      email,
      password: await bcrypt.hash(password, 12),
      role: UserRole.OWNER,
    },
  });

  // Company setting (single row)
  await prisma.companySetting.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", companyName: "Always in Logistics" },
  });

  // Number sequences
  for (const key of SEQUENCE_KEYS) {
    await prisma.sequence.upsert({
      where: { key },
      update: {},
      create: { key, lastValue: 0 },
    });
  }
}

main().finally(() => prisma.$disconnect());
