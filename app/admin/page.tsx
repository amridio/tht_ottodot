"use client";

import { Fragment, useEffect, useState } from "react";

type ClassRow = {
  id: number;
  subject: string;
  starts_at: string;
  capacity: number;
  confirmed_count: number;
  seats_remaining: number;
};
type RosterEntry = {
  booking_id: number;
  student_id: number;
  student_name: string;
};
type BookingRow = {
  booking_id: number;
  status: string;
  cancel_reason: string | null;
  student_name: string;
  parent_name: string;
  subject: string;
  class_id: number;
  updated_at: string;
};

const STATUS_STYLE: Record<string, string> = {
  pending_payment: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  payment_failed: "bg-red-100 text-red-800",
  cancelled: "bg-neutral-200 text-neutral-700",
};

export default function AdminPage() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [classesRes, bookingsRes] = await Promise.all([
        fetch("/api/classes").then((r) => r.json()),
        fetch("/api/bookings").then((r) => r.json()),
      ]);
      if (cancelled) return;
      setClasses(classesRes.classes ?? []);
      setBookings(bookingsRes.bookings ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleRoster(classId: number) {
    if (expanded === classId) {
      setExpanded(null);
      return;
    }
    const res = await fetch(`/api/classes/${classId}/roster`).then((r) =>
      r.json(),
    );
    setRoster(res.roster ?? []);
    setExpanded(classId);
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Trial classes
        </h1>
        <p className="text-neutral-500 text-sm mt-1">
          Roster and capacity for every trial class.
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
              <th className="px-4 py-2.5 font-medium">Subject</th>
              <th className="px-4 py-2.5 font-medium">Starts</th>
              <th className="px-4 py-2.5 font-medium">Seats</th>
              <th className="px-4 py-2.5 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <Fragment key={c.id}>
                <tr
                  key={c.id}
                  className="border-b border-neutral-100 dark:border-neutral-900 last:border-0"
                >
                  <td className="px-4 py-2.5">{c.subject}</td>
                  <td className="px-4 py-2.5 text-neutral-500">
                    {new Date(c.starts_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2 w-32">
                      <div className="h-1.5 flex-1 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className={`h-full ${
                            c.seats_remaining <= 0
                              ? "bg-red-400"
                              : "bg-emerald-500"
                          }`}
                          style={{
                            width: `${(c.confirmed_count / c.capacity) * 100}%`,
                          }}
                        />
                      </div>
                      <span className="text-xs text-neutral-500 whitespace-nowrap">
                        {c.confirmed_count}/{c.capacity}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() => toggleRoster(c.id)}
                      className="text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:underline"
                    >
                      {expanded === c.id ? "Hide roster" : "View roster"}
                    </button>
                  </td>
                </tr>
                {expanded === c.id && (
                  <tr className="bg-neutral-50 dark:bg-neutral-900">
                    <td colSpan={4} className="px-4 py-3">
                      {roster.length === 0 ? (
                        <span className="text-neutral-400 text-xs">
                          No confirmed students yet.
                        </span>
                      ) : (
                        <ul className="text-xs grid grid-cols-2 sm:grid-cols-4 gap-1">
                          {roster.map((r) => (
                            <li key={r.booking_id}>{r.student_name}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h2 className="text-lg font-semibold tracking-tight">All bookings</h2>
        <p className="text-neutral-500 text-sm mt-1">
          Every booking attempt, including failures and race-condition
          cancellations.
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
              <th className="px-4 py-2.5 font-medium">Student</th>
              <th className="px-4 py-2.5 font-medium">Parent</th>
              <th className="px-4 py-2.5 font-medium">Class</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr
                key={b.booking_id}
                className="border-b border-neutral-100 dark:border-neutral-900 last:border-0"
              >
                <td className="px-4 py-2.5">{b.student_name}</td>
                <td className="px-4 py-2.5 text-neutral-500">
                  {b.parent_name}
                </td>
                <td className="px-4 py-2.5">{b.subject}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${STATUS_STYLE[b.status] ?? "bg-neutral-100 text-neutral-700"}`}
                    title={b.cancel_reason ?? undefined}
                  >
                    {b.status}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-neutral-500 text-xs">
                  {new Date(b.updated_at).toLocaleString()}
                </td>
              </tr>
            ))}
            {bookings.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-neutral-400">
                  No bookings yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
