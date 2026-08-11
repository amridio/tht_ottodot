# Ottodot Trial Booking

A minimal trial-class booking system: a parent picks a child and an available
trial class, books it, pays (mocked), and gets a booking status back. Teachers
can pull a class roster. The system is built to stay correct under duplicate
bookings, overbooking, payment failures, and two parents racing for the last
seat in a class.

Scope: trial bookings only. No regular enrollment, no real payment gateway.
The "signed in as" parent switcher scopes which children you can book for,
but it's a cosmetic selector, not real authentication — see Assumptions.

## Stack

- Next.js (App Router) API routes, TypeScript
- PostgreSQL (via Docker Compose), raw SQL with `pg`
- Vitest for tests

## Time spent

Roughly 4 hours, in line with the suggested timebox:

- Schema, transaction/race-condition logic, API routes: ~1.5h
- Seed data + test suite (including the concurrency test): ~1h
- Booking UI, admin dashboard, and styling pass: ~1h
- README / AI_USAGE / verification pass: ~0.5h

## Running it

Requirements: Node 20+, Docker.

```bash
npm install
npm run db:up        # starts Postgres in Docker on localhost:55432
cp .env.example .env
npm run db:migrate   # creates tables
npm run db:seed      # loads sample parents/students/classes/bookings
npm run dev           # http://localhost:3000
```

Run the test suite (needs the Postgres container running):

```bash
npm run db:up
npm test
```

Note: `npm test` truncates and reuses the same database as `dev`/seed, so
re-run `npm run db:seed` afterwards if you want the demo data back.

## What's built

- `GET /api/classes` — list trial classes with seats remaining
- `POST /api/bookings` — create a `pending_payment` booking for
  `{ studentId, classId }`; rejects duplicates
- `POST /api/bookings/:id/pay` — run the mock payment and, on success, the
  capacity check, atomically; accepts an optional `{ forceOutcome }` for
  deterministic demo/testing
- `GET /api/classes/:id/roster` — confirmed students for a class
- `GET /api/students` — list students (for the picker UI)
- `GET /api/bookings` — all bookings with student/parent/class detail (for
  the admin view)
- `/` — booking flow: pick a child, pick an open class, reserve, pay, see
  status and the class roster update live
- `/admin` — teacher/admin view: every class with a capacity bar and
  expandable roster, plus a table of every booking attempt (including
  failures and race-condition cancellations)

## Data model

```
parents          (id, name, email)
students          (id, parent_id, name)
trial_classes     (id, subject, starts_at, capacity)
bookings          (id, student_id, class_id, status, cancel_reason,
                   created_at, updated_at)
payment_attempts  (id, booking_id, outcome, created_at)
```

Booking statuses: `pending_payment` → `confirmed` | `payment_failed` | `cancelled`.

- `confirmed` — payment succeeded and a seat was available.
- `payment_failed` — the mock payment itself failed.
- `cancelled` — payment succeeded but the seat was gone by the time it
  cleared (see the race-condition section below); `cancel_reason` explains
  why. No charge is kept in this case.

Full schema, including constraints, is in `db/schema.sql`.

## Preventing duplicate bookings

`bookings` has a partial unique index:

```sql
CREATE UNIQUE INDEX bookings_active_student_class
  ON bookings (student_id, class_id)
  WHERE status IN ('pending_payment', 'confirmed');
```

A student can only have one "live" (pending or confirmed) booking per class
at a time. A second booking attempt hits this constraint and is rejected
with a 409, regardless of whether the check happens under concurrent
requests — the database enforces it, not application code, so there's no
race window between an application-level check and the insert.

## The last-seat race

**Scenario:** Two parents both reach the payment step for the same class
with one seat left. Only one may end up confirmed.

**Approach chosen: confirm-time capacity check inside a single transaction,
not reservation-on-pending.**

- Creating a booking (`pending_payment`) does **not** reserve a seat.
- `POST /bookings/:id/pay` opens a transaction that:
  1. Locks the booking row (`SELECT ... FOR UPDATE`) and checks it's still
     `pending_payment`.
  2. Locks the class row (`SELECT ... FOR UPDATE`) — this is what serializes
     concurrent payment attempts for the *same class*, so two payments can't
     both read a stale "3/4 confirmed" count and both proceed.
  3. Runs the mock payment and records the attempt in `payment_attempts`
     regardless of outcome.
  4. On payment success, re-counts confirmed bookings for the class inside
     the same transaction. If capacity is already full, the booking is
     marked `cancelled` with a reason instead of `confirmed`.
  5. Commits — the row lock is released only once the class's confirmed
     count and this booking's status are updated together.

Because the count-then-write happens under a lock held for the whole
transaction, two concurrent `pay` calls for the same class are forced to run
one after another at that point, even though the HTTP requests arrived at
the same time. The second one to acquire the lock always sees the first
one's committed result.

**Why this approach:** it's the simplest correct option and doesn't need a
background job. The alternative — reserving a seat as soon as a booking goes
to `pending_payment`, with a timeout/cleanup job to release abandoned
reservations — gives a marginally better UX (no one reaches the payment
screen for a seat that's already gone) but adds a cron/cleanup job and more
failure modes for a 4-hour scope.

**Tradeoff accepted:** two parents can both reach the payment screen for the
"last seat." Whoever's payment transaction commits first gets it; the other
gets a clear "seat no longer available, payment not charged" result instead
of a false confirmation. This is verified directly with a concurrency test
(see below) that fires two `pay` calls at the same booking pair with
`Promise.all` and asserts exactly one ends `confirmed` and the roster never
exceeds capacity.

## Payment failure

`mockPay` is a single function that returns `success` or `fail` (random, or
forced via `forceOutcome` for tests/demo). Every call is logged to
`payment_attempts` regardless of outcome. The booking only flips to
`confirmed` when both the payment succeeds *and* the capacity check inside
the same transaction passes — a failed payment always results in
`payment_failed` and the student never appears on the roster.

## Which checks live where

- **UI:** disables actions when no child/class is selected — convenience
  only, not a correctness boundary.
- **Backend (route handlers / `lib/bookings.ts`):** input validation,
  translating DB errors into HTTP responses, orchestrating the transaction.
- **Database:** the actual invariants — the partial unique index for
  duplicate bookings, and row locks (`FOR UPDATE`) plus a same-transaction
  capacity recount for overbooking/the race condition. The database is the
  source of truth here, not application code, because it's the only layer
  that sees all concurrent requests atomically.
- **Background job:** none needed for the approach chosen above.

## Seed data

`npm run db:seed` creates:

- A class with 2/4 seats confirmed (open).
- A class with exactly 3/4 seats confirmed (the "last seat" case).
- A class with 0/4 confirmed, used for the payment-failure demo.
- A duplicate-booking demo: one student with an existing confirmed booking;
  trying to book them into the same class again is rejected.
- A payment-failure demo: one booking forced to fail payment.

## Tests

`npm test` runs (`tests/bookings.test.ts`), against the same Postgres
instance:

1. Duplicate booking is rejected; a new booking is allowed once the earlier
   one is no longer active.
2. Exactly `capacity` bookings confirm; the next one is `cancelled` with a
   seat-taken reason, and the roster never exceeds capacity.
3. A failed payment marks the booking `payment_failed` and keeps it off the
   roster.
4. The required race scenario: with 3/4 seats confirmed, two bookings pay
   concurrently for the last seat via `Promise.all`; exactly one ends
   `confirmed`, the other `cancelled`, and the roster is exactly 4.

## Assumptions

- No real authentication. The "signed in as" parent dropdown on the booking
  page scopes the child picker to that parent's own children (stored
  client-side, no session/cookie) so the demo behaves like a logged-in
  parent — but there's no password and nothing stops picking a different
  parent from the dropdown. The `/admin` view has no access control at all.
- Single currency, no real payment gateway.
- One trial class capacity value per class (default 4), not configurable
  per-request.
- A cancelled-due-to-race booking is not automatically retried against
  another class.

## What was deliberately cut

- Real payment gateway integration.
- Real authentication (passwords, sessions, admin access control).
- Reserve-on-pending capacity with a background expiry/cleanup job.
- Idempotency keys on the pay endpoint (a real client could double-submit a
  payment call; not handled here).

## What I'd monitor after release

- `payment_failed` rate, to catch gateway/integration issues early.
- Rate of bookings ending `cancelled` due to the seat-taken race — a
  sustained high rate would suggest popular classes need either bigger
  capacity or a reservation-with-expiry model instead.
- Roster count drift — a periodic check that `confirmed` counts per class
  never exceed `capacity` (should be structurally impossible given the
  constraints, but worth alerting on as a data-integrity backstop).
- p95 latency on `POST /bookings/:id/pay`, since it holds a row lock on the
  class for the duration of the transaction — under high concurrency for one
  class this is a serialization point.

## What I'd do next with more time

- Reserve-on-pending with an expiry job (approach B), for better UX on
  popular classes.
- Idempotency keys on `POST /bookings/:id/pay` to make retries safe.
- Real payment gateway integration behind the same `mockPay` interface.
- Basic auth so parents only see/book their own children.
