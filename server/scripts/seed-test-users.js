// Creates test accounts for development, one for every role.
//
//   npm run seed:test-users
//
// Safe to run again: existing accounts are reset to these details.
// For development only. Don't run this against a real database.
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import prisma from "../db/prisma.js";
import { requiredDocuments, saveFile } from "../services/kyb.service.js";
import { sha256 } from "../utils/crypto.js";

if (process.env.NODE_ENV === "production") {
  console.log("Refusing to create test users in production.");
  process.exit(1);
}

const STAFF_PASSWORD = "Admin-pass-2026";
const MERCHANT_PASSWORD = "Merchant-pass-2026";

const staff = [
  { fullName: "Amina Super", email: "super@imarapay.test", role: "super_admin" },
  { fullName: "Hassan Compliance", email: "compliance@imarapay.test", role: "compliance" },
  { fullName: "Faadumo Finance", email: "finance@imarapay.test", role: "finance" },
  { fullName: "Omar Support", email: "support@imarapay.test", role: "support" },
];

const businesses = [
  {
    legalName: "Hodan Electronics Ltd",
    tradingName: "Hodan Electronics",
    country: "SO",
    businessType: "company",
    status: "active",
    kybStatus: "approved",
    documentStatus: "approved", // its documents were approved
    team: [
      { fullName: "Hodan Ali", email: "owner@hodan.test", role: "owner" },
      { fullName: "Abdi Admin", email: "admin@hodan.test", role: "admin" },
      { fullName: "Dahir Developer", email: "developer@hodan.test", role: "developer" },
      { fullName: "Sahra Viewer", email: "viewer@hodan.test", role: "viewer" },
    ],
  },
  {
    legalName: "Bakaal Fresh Market",
    tradingName: "Bakaal Fresh",
    country: "SO",
    businessType: "sole_trader",
    status: "pending",
    kybStatus: "submitted", // waiting in the admin review queue
    documentStatus: "pending", // its documents are waiting to be checked
    team: [{ fullName: "Yusuf Bakaal", email: "owner@bakaal.test", role: "owner" }],
  },
];

const staffHash = await bcrypt.hash(STAFF_PASSWORD, 12);
const merchantHash = await bcrypt.hash(MERCHANT_PASSWORD, 12);

for (const person of staff) {
  await prisma.user.upsert({
    where: { email: person.email },
    create: { ...person, passwordHash: staffHash },
    update: { ...person, passwordHash: staffHash, status: "active" },
  });
}

// A tiny real PDF, so "View" in the admin console opens something.
const samplePdf = (title) =>
  Buffer.from(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 60>>stream
BT /F1 18 Tf 30 100 Td (Sample: ${title}) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>
%%EOF`);

for (const { team, documentStatus, ...business } of businesses) {
  // Find the business through its owner, so running again doesn't make a copy.
  const owner = await prisma.merchantUser.findUnique({ where: { email: team[0].email } });

  const merchant = owner
    ? await prisma.merchant.update({ where: { id: owner.merchantId }, data: business })
    : await prisma.merchant.create({ data: business });

  for (const person of team) {
    await prisma.merchantUser.upsert({
      where: { email: person.email },
      create: { ...person, merchantId: merchant.id, passwordHash: merchantHash },
      update: { ...person, merchantId: merchant.id, passwordHash: merchantHash, status: "active" },
    });
  }

  const ownerPerson = team.find((person) => person.role === "owner") ?? team[0];
  await prisma.merchantOwner.upsert({
    where: { merchantId: merchant.id },
    create: { merchantId: merchant.id, fullName: ownerPerson.fullName, email: ownerPerson.email },
    update: { fullName: ownerPerson.fullName, email: ownerPerson.email },
  });

  // Sample verification documents (only added once).
  if ((await prisma.kybDocument.count({ where: { merchantId: merchant.id } })) === 0) {
    for (const type of requiredDocuments(business.businessType)) {
      const file = samplePdf(type.replaceAll("_", " "));
      const fileKey = `${merchant.id}/${crypto.randomUUID()}.pdf`;
      await saveFile(fileKey, file);
      await prisma.kybDocument.create({
        data: {
          merchantId: merchant.id, type, fileKey, fileName: `${type}.pdf`, mimeType: "application/pdf",
          sizeBytes: file.length, sha256: sha256(file), status: documentStatus,
        },
      });
    }
  } else if (documentStatus === "pending") {
    // Running again puts the review back to the start.
    await prisma.kybDocument.updateMany({ where: { merchantId: merchant.id }, data: { status: "pending", reviewNote: null, reviewedBy: null, reviewedAt: null } });
  }
}

console.log("\nStaff — sign in at http://localhost:3000/admin/login");
console.log(`Password for all: ${STAFF_PASSWORD}`);
console.table(staff.map(({ email, role }) => ({ email, role })));

console.log("\nBusinesses — sign in at http://localhost:3000/login");
console.log(`Password for all: ${MERCHANT_PASSWORD}`);
console.table(
  businesses.flatMap((b) => b.team.map(({ email, role }) => ({ business: b.tradingName, email, role, status: b.status, verification: b.kybStatus }))),
);

await prisma.$disconnect();
