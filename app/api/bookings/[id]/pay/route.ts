import { NextResponse } from "next/server";
import {
  payForBooking,
  BookingNotFoundError,
  BookingNotPayableError,
} from "@/lib/bookings";
import type { PaymentOutcome } from "@/lib/payment";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const bookingId = Number(id);
  if (!Number.isInteger(bookingId)) {
    return NextResponse.json({ error: "invalid booking id" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const forceOutcome: PaymentOutcome | undefined =
    body?.forceOutcome === "success" || body?.forceOutcome === "fail"
      ? body.forceOutcome
      : undefined;

  try {
    const booking = await payForBooking(bookingId, forceOutcome);
    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof BookingNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof BookingNotPayableError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }
}
