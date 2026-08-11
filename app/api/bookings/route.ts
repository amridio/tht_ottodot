import { NextResponse } from "next/server";
import {
  createBooking,
  listAllBookings,
  DuplicateBookingError,
} from "@/lib/bookings";

export async function GET() {
  const bookings = await listAllBookings();
  return NextResponse.json({ bookings });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const studentId = Number(body?.studentId);
  const classId = Number(body?.classId);

  if (!Number.isInteger(studentId) || !Number.isInteger(classId)) {
    return NextResponse.json(
      { error: "studentId and classId are required" },
      { status: 400 },
    );
  }

  try {
    const booking = await createBooking(studentId, classId);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateBookingError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }
}
