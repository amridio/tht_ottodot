import { NextResponse } from "next/server";
import { listClasses } from "@/lib/bookings";

export async function GET() {
  const classes = await listClasses();
  return NextResponse.json({ classes });
}
