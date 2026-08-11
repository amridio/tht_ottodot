import type { PoolClient } from "pg";
import { getPool, withTransaction } from "./db";
import { mockPay, type PaymentOutcome } from "./payment";

export type BookingStatus =
  | "pending_payment"
  | "confirmed"
  | "payment_failed"
  | "cancelled";

export interface ClassWithSeats {
  id: number;
  subject: string;
  starts_at: string;
  capacity: number;
  confirmed_count: number;
  seats_remaining: number;
}

export interface Booking {
  id: number;
  student_id: number;
  class_id: number;
  status: BookingStatus;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
}

export class DuplicateBookingError extends Error {
  constructor() {
    super("Student already has an active booking for this class");
    this.name = "DuplicateBookingError";
  }
}

export class BookingNotFoundError extends Error {
  constructor() {
    super("Booking not found");
    this.name = "BookingNotFoundError";
  }
}

export class BookingNotPayableError extends Error {
  constructor(status: BookingStatus) {
    super(`Booking is not awaiting payment (status: ${status})`);
    this.name = "BookingNotPayableError";
  }
}

export async function listClasses(): Promise<ClassWithSeats[]> {
  const { rows } = await getPool().query(`
    SELECT
      c.id,
      c.subject,
      c.starts_at,
      c.capacity,
      COUNT(b.id) FILTER (WHERE b.status = 'confirmed') AS confirmed_count,
      c.capacity - COUNT(b.id) FILTER (WHERE b.status = 'confirmed') AS seats_remaining
    FROM trial_classes c
    LEFT JOIN bookings b ON b.class_id = c.id
    GROUP BY c.id
    ORDER BY c.starts_at
  `);
  return rows.map((r) => ({
    ...r,
    capacity: Number(r.capacity),
    confirmed_count: Number(r.confirmed_count),
    seats_remaining: Number(r.seats_remaining),
  }));
}

export interface BookingWithDetails {
  booking_id: number;
  status: BookingStatus;
  cancel_reason: string | null;
  student_id: number;
  student_name: string;
  parent_name: string;
  class_id: number;
  subject: string;
  starts_at: string;
  created_at: string;
  updated_at: string;
}

export async function listAllBookings(): Promise<BookingWithDetails[]> {
  const { rows } = await getPool().query(`
    SELECT
      b.id AS booking_id,
      b.status,
      b.cancel_reason,
      s.id AS student_id,
      s.name AS student_name,
      p.name AS parent_name,
      c.id AS class_id,
      c.subject,
      c.starts_at,
      b.created_at,
      b.updated_at
    FROM bookings b
    JOIN students s ON s.id = b.student_id
    JOIN parents p ON p.id = s.parent_id
    JOIN trial_classes c ON c.id = b.class_id
    ORDER BY b.updated_at DESC
  `);
  return rows;
}

export async function getRoster(classId: number): Promise<
  { student_id: number; student_name: string; booking_id: number }[]
> {
  const { rows } = await getPool().query(
    `
    SELECT b.id AS booking_id, s.id AS student_id, s.name AS student_name
    FROM bookings b
    JOIN students s ON s.id = b.student_id
    WHERE b.class_id = $1 AND b.status = 'confirmed'
    ORDER BY b.updated_at
    `,
    [classId],
  );
  return rows;
}

/**
 * Create a pending_payment booking for a student/class pair. Does not
 * count against capacity - capacity is only enforced at payment time
 * (see payForBooking). Rejects duplicates via the DB's partial unique
 * index rather than a pre-check, so it stays correct under concurrent
 * requests too.
 */
export async function createBooking(
  studentId: number,
  classId: number,
): Promise<Booking> {
  try {
    const { rows } = await getPool().query(
      `INSERT INTO bookings (student_id, class_id, status)
       VALUES ($1, $2, 'pending_payment')
       RETURNING *`,
      [studentId, classId],
    );
    return rows[0];
  } catch (err: unknown) {
    if (isUniqueViolation(err)) {
      throw new DuplicateBookingError();
    }
    throw err;
  }
}

/**
 * Runs the mock payment and, on success, the capacity check, as a single
 * atomic transaction. Locking the trial_classes row up front serializes
 * concurrent payment attempts for the same class, so two bookings racing
 * for the last seat cannot both pass the "count < capacity" check - this
 * is what makes the last-seat scenario safe.
 */
export async function payForBooking(
  bookingId: number,
  forceOutcome?: PaymentOutcome,
): Promise<Booking> {
  return withTransaction(async (client) => {
    const booking = await lockBooking(client, bookingId);
    if (!booking) throw new BookingNotFoundError();
    if (booking.status !== "pending_payment") {
      throw new BookingNotPayableError(booking.status);
    }

    // Lock the class row so concurrent payments for the same class
    // serialize here instead of both reading a stale confirmed count.
    const classRes = await client.query(
      `SELECT * FROM trial_classes WHERE id = $1 FOR UPDATE`,
      [booking.class_id],
    );
    const trialClass = classRes.rows[0];

    const outcome = mockPay(bookingId, forceOutcome);
    await client.query(
      `INSERT INTO payment_attempts (booking_id, outcome) VALUES ($1, $2)`,
      [bookingId, outcome],
    );

    if (outcome === "fail") {
      return updateStatus(client, bookingId, "payment_failed", null);
    }

    const countRes = await client.query(
      `SELECT COUNT(*)::int AS count FROM bookings
       WHERE class_id = $1 AND status = 'confirmed'`,
      [booking.class_id],
    );
    const confirmedCount = countRes.rows[0].count as number;

    if (confirmedCount >= trialClass.capacity) {
      return updateStatus(
        client,
        bookingId,
        "cancelled",
        "seat no longer available - payment not charged",
      );
    }

    return updateStatus(client, bookingId, "confirmed", null);
  });
}

async function lockBooking(
  client: PoolClient,
  bookingId: number,
): Promise<Booking | undefined> {
  const { rows } = await client.query(
    `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
    [bookingId],
  );
  return rows[0];
}

async function updateStatus(
  client: PoolClient,
  bookingId: number,
  status: BookingStatus,
  cancelReason: string | null,
): Promise<Booking> {
  const { rows } = await client.query(
    `UPDATE bookings SET status = $2, cancel_reason = $3, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [bookingId, status, cancelReason],
  );
  return rows[0];
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: string }).code === "23505"
  );
}
