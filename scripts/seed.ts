import "dotenv/config";
import { getPool } from "../lib/db";
import { createBooking, payForBooking } from "../lib/bookings";

async function main() {
  const pool = getPool();

  // Truncate so this script is safe to re-run.
  await pool.query(
    "TRUNCATE payment_attempts, bookings, trial_classes, students, parents RESTART IDENTITY CASCADE",
  );

  const parents = await pool.query(
    `INSERT INTO parents (name, email) VALUES
      ('Alice Tan', 'alice.tan@example.com'),
      ('Ben Wong', 'ben.wong@example.com'),
      ('Carla Reyes', 'carla.reyes@example.com'),
      ('Dev Kumar', 'dev.kumar@example.com'),
      ('Eva Lopez', 'eva.lopez@example.com')
    RETURNING id`,
  );
  const [alice, ben, carla, dev, eva] = parents.rows.map((r) => r.id);

  const students = await pool.query(
    `INSERT INTO students (parent_id, name) VALUES
      ($1, 'Mia Tan'),
      ($2, 'Noah Wong'),
      ($3, 'Olivia Reyes'),
      ($4, 'Priya Kumar'),
      ($5, 'Quinn Lopez'),
      ($1, 'Ryan Tan')
    RETURNING id`,
    [alice, ben, carla, dev, eva],
  );
  const [mia, noah, olivia, priya, quinn, ryan] = students.rows.map(
    (r) => r.id,
  );

  const classes = await pool.query(
    `INSERT INTO trial_classes (subject, starts_at, capacity) VALUES
      ('Science - Intro to Physics', now() + interval '3 days', 4),
      ('Math - Fractions', now() + interval '4 days', 4),
      ('Science - Chemistry Basics', now() + interval '5 days', 4)
    RETURNING id`,
  );
  const [openClass, almostFullClass, failureDemoClass] = classes.rows.map(
    (r) => r.id,
  );

  // openClass: 2/4 confirmed, seats available.
  for (const studentId of [mia, noah]) {
    const booking = await createBooking(studentId, openClass);
    await payForBooking(booking.id, "success");
  }

  // almostFullClass: exactly 3/4 confirmed - the interesting "last seat" case.
  for (const studentId of [olivia, priya, quinn]) {
    const booking = await createBooking(studentId, almostFullClass);
    await payForBooking(booking.id, "success");
  }

  // Duplicate booking demo: ryan already has a confirmed booking on
  // openClass; a second attempt for the same student+class is rejected.
  const ryanBooking = await createBooking(ryan, openClass);
  await payForBooking(ryanBooking.id, "success");

  // Payment failure demo: a booking that fails payment and must not show
  // up on the roster.
  const failedBooking = await createBooking(quinn, failureDemoClass);
  await payForBooking(failedBooking.id, "fail");

  console.log("seed complete");
  console.log({
    openClass,
    almostFullClass,
    failureDemoClass,
    duplicateBookingDemo: { studentId: ryan, classId: openClass },
    failedBookingId: failedBooking.id,
  });

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
