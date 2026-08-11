"use client";

import { useEffect, useState } from "react";

type Student = { id: number; name: string; parent_name: string };
type ClassRow = {
  id: number;
  subject: string;
  starts_at: string;
  capacity: number;
  confirmed_count: number;
  seats_remaining: number;
};
type Booking = {
  id: number;
  student_id: number;
  class_id: number;
  status: string;
  cancel_reason: string | null;
};
type RosterEntry = {
  booking_id: number;
  student_id: number;
  student_name: string;
};

const STATUS_STYLE: Record<string, string> = {
  pending_payment: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  payment_failed: "bg-red-100 text-red-800",
  cancelled: "bg-neutral-200 text-neutral-700",
};

export default function Home() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [studentsRes, classesRes] = await Promise.all([
        fetch("/api/students").then((r) => r.json()),
        fetch("/api/classes").then((r) => r.json()),
      ]);
      if (cancelled) return;
      setStudents(studentsRes.students ?? []);
      setClasses(classesRes.classes ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshClasses() {
    const res = await fetch("/api/classes").then((r) => r.json());
    setClasses(res.classes ?? []);
  }

  async function loadRoster(id: number) {
    const res = await fetch(`/api/classes/${id}/roster`).then((r) =>
      r.json(),
    );
    setRoster(res.roster ?? []);
  }

  function selectClass(c: ClassRow) {
    setSelectedClass(c);
    setBooking(null);
    setMessage(null);
    loadRoster(c.id);
  }

  async function handleBook() {
    if (!studentId || !selectedClass) return;
    setLoading(true);
    setMessage(null);
    setBooking(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, classId: selectedClass.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error ?? "Booking failed");
        return;
      }
      setBooking(data.booking);
      setMessage("Booking created — awaiting payment.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePay(forceOutcome?: "success" | "fail") {
    if (!booking) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceOutcome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error ?? "Payment failed");
        return;
      }
      setBooking(data.booking);
      setMessage(
        data.booking.status === "confirmed"
          ? "Payment successful — seat confirmed!"
          : data.booking.status === "payment_failed"
            ? "Payment declined."
            : `Payment processed, but ${data.booking.cancel_reason}.`,
      );
      await refreshClasses();
      if (selectedClass) await loadRoster(selectedClass.id);
    } finally {
      setLoading(false);
    }
  }

  const selectedStudent = students.find((s) => s.id === studentId) ?? null;

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">
          Book a trial class
        </h1>
        <p className="text-neutral-500 mt-1">
          Pick a child, choose an open trial, and complete payment.
        </p>
      </div>

      <div className="mb-8 max-w-xs">
        <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
          Child
        </label>
        <select
          className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
          value={studentId ?? ""}
          onChange={(e) => setStudentId(Number(e.target.value) || null)}
        >
          <option value="">Select a child…</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — parent: {s.parent_name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2 grid sm:grid-cols-2 gap-4 content-start">
          {classes.map((c) => {
            const full = c.seats_remaining <= 0;
            const isSelected = selectedClass?.id === c.id;
            return (
              <button
                key={c.id}
                disabled={full}
                onClick={() => selectClass(c)}
                className={`text-left rounded-xl border p-4 transition bg-white dark:bg-neutral-950 ${
                  isSelected
                    ? "border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white"
                    : "border-neutral-200 dark:border-neutral-800 hover:border-neutral-400"
                } ${full ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div className="font-medium">{c.subject}</div>
                <div className="text-xs text-neutral-500 mt-1">
                  {new Date(c.starts_at).toLocaleString()}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className={`h-full ${full ? "bg-red-400" : "bg-emerald-500"}`}
                      style={{
                        width: `${(c.confirmed_count / c.capacity) * 100}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs text-neutral-500 whitespace-nowrap">
                    {c.seats_remaining}/{c.capacity} left
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-1">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-5 sticky top-20">
            <h2 className="font-medium mb-3">Checkout</h2>

            {!selectedClass && (
              <p className="text-sm text-neutral-500">
                Select a trial class to get started.
              </p>
            )}

            {selectedClass && (
              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-neutral-500">Child</div>
                  <div>{selectedStudent?.name ?? "—"}</div>
                </div>
                <div>
                  <div className="text-neutral-500">Class</div>
                  <div>{selectedClass.subject}</div>
                </div>

                {!booking && (
                  <button
                    disabled={!studentId || loading}
                    onClick={handleBook}
                    className="w-full rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 py-2 text-sm font-medium disabled:opacity-40"
                  >
                    Reserve &amp; continue to payment
                  </button>
                )}

                {booking && booking.status === "pending_payment" && (
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                    <div
                      className={`inline-block text-xs px-2 py-0.5 rounded-full ${STATUS_STYLE[booking.status]}`}
                    >
                      {booking.status}
                    </div>
                    <button
                      disabled={loading}
                      onClick={() => handlePay("success")}
                      className="w-full rounded-lg bg-emerald-600 text-white py-2 text-sm font-medium disabled:opacity-40"
                    >
                      Pay now (mock)
                    </button>
                    <div className="flex gap-2">
                      <button
                        disabled={loading}
                        onClick={() => handlePay("fail")}
                        className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 py-1.5 text-xs"
                      >
                        Force fail
                      </button>
                      <button
                        disabled={loading}
                        onClick={() => handlePay()}
                        className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 py-1.5 text-xs"
                      >
                        Random outcome
                      </button>
                    </div>
                  </div>
                )}

                {booking && booking.status !== "pending_payment" && (
                  <div
                    className={`inline-block text-xs px-2 py-0.5 rounded-full ${STATUS_STYLE[booking.status]}`}
                  >
                    {booking.status}
                  </div>
                )}

                {message && (
                  <p className="text-sm text-neutral-600 dark:text-neutral-300 pt-1">
                    {message}
                  </p>
                )}
              </div>
            )}
          </div>

          {selectedClass && (
            <div className="mt-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-5">
              <h2 className="font-medium mb-2 text-sm">
                Confirmed roster — {selectedClass.subject}
              </h2>
              <ul className="text-sm space-y-1">
                {roster.length === 0 && (
                  <li className="text-neutral-400">No confirmed students yet.</li>
                )}
                {roster.map((r) => (
                  <li key={r.booking_id}>{r.student_name}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
