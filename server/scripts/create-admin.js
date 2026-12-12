// Creates the first super admin, so someone can sign in to the admin console.
//
//   npm run create-admin -- "Your Name" you@getimarapay.com "a-long-password"
//
// Running it again with the same email resets that person's password and role.
import bcrypt from "bcryptjs";
import prisma from "../db/prisma.js";

const [fullName, rawEmail, password] = process.argv.slice(2);

if (!fullName || !rawEmail || !password) {
  console.log('Usage: npm run create-admin -- "Full Name" email@example.com "password"');
  process.exit(1);
}
if (password.length < 10) {
  console.log("The password needs at least 10 characters.");
  process.exit(1);
}

const email = rawEmail.trim().toLowerCase();
const passwordHash = await bcrypt.hash(password, 12);

const user = await prisma.user.upsert({
  where: { email },
  create: { fullName, email, passwordHash, role: "super_admin" },
  update: { fullName, passwordHash, role: "super_admin", status: "active", sessionVersion: { increment: 1 } },
});

console.log(`Super admin ready: ${user.email}. Sign in at http://localhost:3000/admin/login`);
await prisma.$disconnect();
