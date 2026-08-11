# AI Usage

## Tools used

Claude Code (Anthropic), as an agentic coding assistant with terminal, file,
and browser-preview access.

## What I used it for

- Scaffolding the Next.js project and wiring up Docker Compose for Postgres.
- Writing the schema, API route handlers, the booking/payment transaction
  logic, seed script, and the Vitest suite (including the concurrency test)
  from a design I specified up front.
- Driving a headless browser to click through the booking → pay → roster
  flow to confirm it actually works, not just that the code compiles.

## Where it helped move faster

Generating the transaction boilerplate for the last-seat race check — row
locking with `SELECT ... FOR UPDATE` on both the booking and the class,
recounting confirmed seats inside the same transaction, and mapping outcomes
to statuses — was mechanical once the approach was decided, and having it
written out correctly on the first pass saved the most time versus writing
and debugging that transaction logic by hand.

## Where I corrected it

The initial plan defaulted to SQLite for zero-setup simplicity. I rejected
that and had it rebuilt on Postgres in Docker instead, specifically to get
real `SELECT ... FOR UPDATE` row locking for the race-condition handling
rather than relying on SQLite's coarser whole-database locking — it's a
closer match to how this would actually be deployed, and it's a more
convincing demonstration of the concurrency control the exercise is testing
for.

## What I'd change about the workflow next time

Decide the concurrency-control approach (row locks vs. advisory locks vs.
serializable isolation) before scaffolding, rather than mid-stream — the
Postgres switch was a rework that could have been avoided by settling the
data store first.

## How I verified it

- `npm test`: automated suite covering duplicate bookings, overbooking,
  payment failure, and the concurrent last-seat race (two simultaneous `pay`
  calls via `Promise.all`, asserting exactly one confirms and the roster
  never exceeds capacity).
- Manually exercised the UI in a browser against the seeded data: booked the
  last open seat in a 3/4-full class, paid it, and confirmed the roster and
  seat counts updated correctly.
