import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";
import "dotenv/config";

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const sql = neon(dbUrl);
const migrationSql = readFileSync(
  resolve(process.cwd(), "drizzle/0024_payment_verification_requests.sql"),
  "utf8",
);

const statements = migrationSql
  .split(/;\s*(?:\r?\n|$)/)
  .map((s) => s.trim())
  .filter(Boolean);

for (const stmt of statements) {
  await sql.query(stmt, []);
}

console.log("Applied 0024_payment_verification_requests.sql cleanly.");
