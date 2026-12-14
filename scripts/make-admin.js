// Usage: npm run make-admin -- someone@example.com
// Admins can only be created by someone with direct database access.
import { client, collections } from "../src/config/db.js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- <email of a registered account>");
  process.exit(1);
}

const result = await collections.users.updateOne(
  { email },
  { $set: { role: "admin", isBlocked: false, updatedAt: new Date() } },
);
console.log(
  result.matchedCount
    ? `${email} is now an admin. Sign out and sign in again.`
    : `No account found for ${email}. Register it on the site first.`,
);
await client.close();
