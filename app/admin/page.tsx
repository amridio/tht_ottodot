"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Card,
  EmptyState,
  ProgressBar,
  Skeleton,
  StatTile,
  StatusBadge,
} from "@/components/ui";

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

export default function AdminPage() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);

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
      setLoading(false);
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
    setExpanded(classId);
    setRosterLoading(true);
    try {
      const res = await fetch(`/api/classes/${classId}/roster`).then((r) =>
        r.json(),
      );
      setRoster(res.roster ?? []);
    } finally {
      setRosterLoading(false);
    }
  }

  const stats = useMemo(() => {
    const confirmed = bookings.filter((b) => b.status === "confirmed").length;
    const pending = bookings.filter(
      (b) => b.status === "pending_payment",
    ).length;
    const failed = bookings.filter(
      (b) => b.status === "payment_failed" || b.status === "cancelled",
    ).length;
    return { confirmed, pending, failed, classes: classes.length };
  }, [bookings, classes]);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Admin dashboard
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          Roster, capacity, and booking outcomes across every trial class.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))
        ) : (
          <>
            <StatTile label="Trial classes" value={stats.classes} />
            <StatTile label="Confirmed" value={stats.confirmed} />
            <StatTile
              label="Pending payment"
              value={stats.pending}
              tone="warn"
            />
            <StatTile
              label="Failed / cancelled"
              value={stats.failed}
              tone="danger"
            />
          </>
        )}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium text-neutral-500">
          Trial classes
        </h2>
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-neutral-500 dark:border-neutral-800">
                <th className="px-4 py-2.5 font-medium">Subject</th>
                <th className="px-4 py-2.5 font-medium">Starts</th>
                <th className="px-4 py-2.5 font-medium">Seats</th>
                <th className="px-4 py-2.5 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="border-b border-neutral-100 dark:border-neutral-900">
                    <td className="px-4 py-3" colSpan={4}>
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))}
              {!loading && classes.length === 0 && (
                <tr>
                  <td colSpan={4}>
                    <EmptyState>No trial classes yet.</EmptyState>
                  </td>
                </tr>
              )}
              {classes.map((c) => (
                <Fragment key={c.id}>
                  <tr className="border-b border-neutral-100 last:border-0 dark:border-neutral-900">
                    <td className="px-4 py-2.5">{c.subject}</td>
                    <td className="px-4 py-2.5 text-neutral-500">
                      {new Date(c.starts_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex w-32 items-center gap-2">
                        <ProgressBar
                          value={c.confirmed_count}
                          max={c.capacity}
                          tone={c.seats_remaining <= 0 ? "danger" : "ok"}
                        />
                        <span className="whitespace-nowrap text-xs text-neutral-500">
                          {c.confirmed_count}/{c.capacity}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() => toggleRoster(c.id)}
                        className="text-xs font-medium text-neutral-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:text-neutral-300 dark:focus-visible:ring-white"
                      >
                        {expanded === c.id ? "Hide roster" : "View roster"}
                      </button>
                    </td>
                  </tr>
                  {expanded === c.id && (
                    <tr className="bg-neutral-50 dark:bg-neutral-900">
                      <td colSpan={4} className="px-4 py-3">
                        {rosterLoading ? (
                          <Skeleton className="h-4 w-1/2" />
                        ) : roster.length === 0 ? (
                          <span className="text-xs text-neutral-400">
                            No confirmed students yet.
                          </span>
                        ) : (
                          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {roster.map((r) => (
                              <li
                                key={r.booking_id}
                                className="flex items-center gap-1.5 text-xs"
                              >
                                <Avatar name={r.student_name} />
                                {r.student_name}
                              </li>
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
        </Card>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium text-neutral-500">
          All bookings
        </h2>
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-neutral-500 dark:border-neutral-800">
                <th className="px-4 py-2.5 font-medium">Student</th>
                <th className="px-4 py-2.5 font-medium">Parent</th>
                <th className="px-4 py-2.5 font-medium">Class</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="border-b border-neutral-100 dark:border-neutral-900">
                    <td className="px-4 py-3" colSpan={5}>
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))}
              {!loading &&
                bookings.map((b) => (
                  <tr
                    key={b.booking_id}
                    className="border-b border-neutral-100 last:border-0 dark:border-neutral-900"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar name={b.student_name} />
                        {b.student_name}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-neutral-500">
                      {b.parent_name}
                    </td>
                    <td className="px-4 py-2.5">{b.subject}</td>
                    <td className="px-4 py-2.5" title={b.cancel_reason ?? undefined}>
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-neutral-500">
                      {new Date(b.updated_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              {!loading && bookings.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState>No bookings yet.</EmptyState>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
