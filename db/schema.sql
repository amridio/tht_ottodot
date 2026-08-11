-- Trial booking schema.
-- Booking status lifecycle: pending_payment -> confirmed | payment_failed | cancelled

DROP TABLE IF EXISTS payment_attempts;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS trial_classes;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS parents;

CREATE TABLE parents (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);

CREATE TABLE students (
  id SERIAL PRIMARY KEY,
  parent_id INTEGER NOT NULL REFERENCES parents(id),
  name TEXT NOT NULL
);

CREATE TABLE trial_classes (
  id SERIAL PRIMARY KEY,
  subject TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4
);

CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id),
  class_id INTEGER NOT NULL REFERENCES trial_classes(id),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'confirmed', 'payment_failed', 'cancelled')),
  cancel_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Only one row per (student, class) can be in a "live" state at a time. This
-- is what stops a child ending up with two confirmed bookings, or a retry
-- after a payment failure creating a duplicate live row.
CREATE UNIQUE INDEX bookings_active_student_class
  ON bookings (student_id, class_id)
  WHERE status IN ('pending_payment', 'confirmed');

CREATE TABLE payment_attempts (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'fail')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX bookings_class_status ON bookings (class_id, status);
