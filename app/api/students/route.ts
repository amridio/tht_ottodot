import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function GET() {
  const { rows } = await getPool().query(`
    SELECT s.id, s.name, s.parent_id, p.name AS parent_name
    FROM students s
    JOIN parents p ON p.id = s.parent_id
    ORDER BY s.id
  `);
  return NextResponse.json({ students: rows });
}
