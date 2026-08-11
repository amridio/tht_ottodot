import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPool } from "@/lib/db";
import {
  createBooking,
  payForBooking,
  getRoster,
  DuplicateBookingError,
} from "@/lib/bookings";
import { resetDb, seedParentStudentClass, addStudent } from "./setup";

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await getPool().end();
});

describe("duplicate booking", () => {
  it("rejects a second active booking for the same student + class", async () => {
    const { studentId, classId } = await seedParentStudentClass();
    await createBooking(studentId, classId);

    await expect(createBooking(studentId, classId)).rejects.toBeInstanceOf(
      DuplicateBookingError,
    );
  });

  it("allows a new booking once the previous one is no longer active", async () => {
    const { studentId, classId } = await seedParentStudentClass();
    const booking = await createBooking(studentId, classId);
    await payForBooking(booking.id, "fail");

    const second = await createBooking(studentId, classId);
    expect(second.status).toBe("pending_payment");
  });
});

describe("overbooking", () => {
  it("confirms exactly `capacity` bookings and rejects the next one", async () => {
    const { classId, parentId } = await seedParentStudentClass(4);

    for (let i = 0; i < 4; i++) {
      const studentId = await addStudent(parentId);
      const booking = await createBooking(studentId, classId);
      const paid = await payForBooking(booking.id, "success");
      expect(paid.status).toBe("confirmed");
    }

    const fifthStudent = await addStudent(parentId);
    const fifthBooking = await createBooking(fifthStudent, classId);
    const result = await payForBooking(fifthBooking.id, "success");

    expect(result.status).toBe("cancelled");
    expect(result.cancel_reason).toMatch(/seat/i);

    const roster = await getRoster(classId);
    expect(roster).toHaveLength(4);
  });
});

describe("payment failure", () => {
  it("marks the booking payment_failed and keeps it off the roster", async () => {
    const { studentId, classId } = await seedParentStudentClass();
    const booking = await createBooking(studentId, classId);

    const result = await payForBooking(booking.id, "fail");
    expect(result.status).toBe("payment_failed");

    const roster = await getRoster(classId);
    expect(roster).toHaveLength(0);
  });
});

describe("last-seat race", () => {
  it("confirms exactly one of two concurrent payments for the final seat", async () => {
    const { classId, parentId } = await seedParentStudentClass(4);

    // Fill 3 of 4 seats up front.
    for (let i = 0; i < 3; i++) {
      const studentId = await addStudent(parentId);
      const booking = await createBooking(studentId, classId);
      await payForBooking(booking.id, "success");
    }

    // Two students race for the last seat.
    const studentA = await addStudent(parentId);
    const studentB = await addStudent(parentId);
    const bookingA = await createBooking(studentA, classId);
    const bookingB = await createBooking(studentB, classId);

    const [resultA, resultB] = await Promise.all([
      payForBooking(bookingA.id, "success"),
      payForBooking(bookingB.id, "success"),
    ]);

    const statuses = [resultA.status, resultB.status].sort();
    expect(statuses).toEqual(["cancelled", "confirmed"]);

    const roster = await getRoster(classId);
    expect(roster).toHaveLength(4);
  });
});
