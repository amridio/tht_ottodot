import { NextResponse } from "next/server";
import { getRoster } from "@/lib/bookings";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const classId = Number(id);
  if (!Number.isInteger(classId)) {
    return NextResponse.json({ error: "invalid class id" }, { status: 400 });
  }
  const roster = await getRoster(classId);
  return NextResponse.json({ classId, roster });
}
