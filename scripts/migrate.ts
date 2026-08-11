import { readFileSync } from "node:fs";
import path from "node:path";
import "dotenv/config";
import { getPool } from "../lib/db";

async function main() {
  const sql = readFileSync(
    path.join(__dirname, "..", "db", "schema.sql"),
    "utf-8",
  );
  const pool = getPool();
  await pool.query(sql);
  console.log("schema applied");
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
