import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function GET() {
  const { rows } = await getPool().query(
    `SELECT id, name, email FROM parents ORDER BY name`,
  );
  return NextResponse.json({ parents: rows });
}
