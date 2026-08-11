"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  Skeleton,
  StatusBadge,
} from "@/components/ui";

type Parent = { id: number; name: string; email: string };
type Student = { id: number; name: string; parent_name: string; parent_id?: number };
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

const PARENT_STORAGE_KEY = "ottodot_parent_id";

export default function Home() {
  const [parents, setParents] = useState<Parent[]>([]);
  const [parentId, setParentId] = useState<number | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [payLoading, setPayLoading] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [parentsRes, studentsRes, classesRes] = await Promise.all([
        fetch("/api/parents").then((r) => r.json()),
        fetch("/api/students").then((r) => r.json()),
        fetch("/api/classes").then((r) => r.json()),
      ]);
      if (cancelled) return;
      const loadedParents: Parent[] = parentsRes.parents ?? [];
      setParents(loadedParents);
      setStudents(studentsRes.students ?? []);
      setClasses(classesRes.classes ?? []);

      const stored = Number(localStorage.getItem(PARENT_STORAGE_KEY));
      const initialParent = loadedParents.find((p) => p.id === stored)
        ? stored
        : (loadedParents[0]?.id ?? null);
      setParentId(initialParent);

      setInitialLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleParentChange(id: number) {
    setParentId(id);
    setStudentId(null);
    setSelectedClass(null);
    setBooking(null);
    setMessage(null);
    localStorage.setItem(PARENT_STORAGE_KEY, String(id));
  }

  const myChildren = useMemo(
    () => students.filter((s) => s.parent_id === parentId),
    [students, parentId],
  );

  async function refreshClasses() {
    const res = await fetch("/api/classes").then((r) => r.json());
    setClasses(res.classes ?? []);
  }

  async function loadRoster(id: number) {
    setRosterLoading(true);
    try {
      const res = await fetch(`/api/classes/${id}/roster`).then((r) =>
        r.json(),
      );
      setRoster(res.roster ?? []);
    } finally {
      setRosterLoading(false);
    }
  }

  function selectClass(c: ClassRow) {
    setSelectedClass(c);
    setBooking(null);
    setMessage(null);
    loadRoster(c.id);
  }

  async function handleBook() {
    if (!studentId || !selectedClass) return;
    setBookingLoading(true);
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
        setMessage({ tone: "error", text: data.error ?? "Booking failed" });
        return;
      }
      setBooking(data.booking);
      setMessage({ tone: "info", text: "Booking created — awaiting payment." });
    } finally {
      setBookingLoading(false);
    }
  }

  async function handlePay(forceOutcome?: "success" | "fail") {
    if (!booking) return;
    setPayLoading(forceOutcome ?? "random");
    setMessage(null);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceOutcome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ tone: "error", text: data.error ?? "Payment failed" });
        return;
      }
      setBooking(data.booking);
      setMessage({
        tone: data.booking.status === "confirmed" ? "success" : "error",
        text:
          data.booking.status === "confirmed"
            ? "Payment successful — seat confirmed."
            : data.booking.status === "payment_failed"
              ? "Payment declined — no seat was charged or reserved."
              : `Payment processed, but ${data.booking.cancel_reason}.`,
      });
      await refreshClasses();
      if (selectedClass) await loadRoster(selectedClass.id);
    } finally {
      setPayLoading(null);
    }
  }

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId) ?? null,
    [students, studentId],
  );

  const step = !studentId ? 1 : !selectedClass ? 2 : 3;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">
          Book a trial class
        </h1>
        <p className="mt-1 text-neutral-500">
          Pick a child, choose an open trial, and complete payment.
        </p>
      </div>

      <ol className="mb-8 flex items-center gap-6 text-sm">
        {[
          { n: 1, label: "Choose child" },
          { n: 2, label: "Choose class" },
          { n: 3, label: "Pay" },
        ].map((s, i) => (
          <li key={s.n} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                step >= s.n
                  ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                  : "bg-neutral-200 text-neutral-500 dark:bg-neutral-800"
              }`}
            >
              {s.n}
            </span>
            <span
              className={
                step >= s.n
                  ? "text-neutral-900 dark:text-white"
                  : "text-neutral-400"
              }
            >
              {s.label}
            </span>
            {i < 2 && <span className="ml-4 h-px w-8 bg-neutral-200 dark:bg-neutral-800" />}
          </li>
        ))}
      </ol>

      <div className="mb-8 flex flex-wrap gap-6">
        <div className="w-64">
          <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Signed in as
          </label>
          {initialLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <select
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:focus-visible:ring-white"
              value={parentId ?? ""}
              onChange={(e) => handleParentChange(Number(e.target.value))}
            >
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.email})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="w-64">
          <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
            Child
          </label>
          {initialLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <select
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:focus-visible:ring-white"
              value={studentId ?? ""}
              onChange={(e) => setStudentId(Number(e.target.value) || null)}
            >
              <option value="">Select a child…</option>
              {myChildren.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        <div className="grid content-start gap-4 sm:grid-cols-2 md:col-span-2">
          {initialLoading &&
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-2xl" />
            ))}

          {!initialLoading && classes.length === 0 && (
            <Card className="sm:col-span-2 p-8">
              <EmptyState>No trial classes available right now.</EmptyState>
            </Card>
          )}

          {classes.map((c) => {
            const full = c.seats_remaining <= 0;
            const isSelected = selectedClass?.id === c.id;
            return (
              <button
                key={c.id}
                disabled={full}
                onClick={() => selectClass(c)}
                className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition dark:bg-neutral-950 ${
                  isSelected
                    ? "border-neutral-900 ring-1 ring-neutral-900 dark:border-white dark:ring-white"
                    : "border-neutral-200 hover:border-neutral-400 dark:border-neutral-800"
                } ${full ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium">{c.subject}</div>
                  {full && <StatusBadge status="cancelled" />}
                </div>
                <div className="mt-1 text-xs text-neutral-500">
                  {new Date(c.starts_at).toLocaleString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar
                      value={c.confirmed_count}
                      max={c.capacity}
                      tone={full ? "danger" : "ok"}
                    />
                  </div>
                  <span className="whitespace-nowrap text-xs text-neutral-500">
                    {c.seats_remaining}/{c.capacity} left
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-1">
          <Card className="sticky top-20 p-5">
            <h2 className="mb-3 font-medium">Checkout</h2>

            {!selectedClass && (
              <EmptyState>Select a trial class to get started.</EmptyState>
            )}

            {selectedClass && (
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2">
                  {selectedStudent && <Avatar name={selectedStudent.name} />}
                  <div>
                    <div className="text-xs text-neutral-500">Child</div>
                    <div className="font-medium">
                      {selectedStudent?.name ?? "—"}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Class</div>
                  <div className="font-medium">{selectedClass.subject}</div>
                </div>

                {!booking && (
                  <Button
                    className="w-full"
                    disabled={!studentId}
                    loading={bookingLoading}
                    onClick={handleBook}
                  >
                    Reserve &amp; continue to payment
                  </Button>
                )}

                {booking && booking.status === "pending_payment" && (
                  <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <StatusBadge status={booking.status} />
                    <Button
                      variant="secondary"
                      className="w-full"
                      loading={payLoading === "success"}
                      disabled={!!payLoading}
                      onClick={() => handlePay("success")}
                    >
                      Pay now (mock)
                    </Button>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="flex-1"
                        loading={payLoading === "fail"}
                        disabled={!!payLoading}
                        onClick={() => handlePay("fail")}
                      >
                        Force fail
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1"
                        loading={payLoading === "random"}
                        disabled={!!payLoading}
                        onClick={() => handlePay()}
                      >
                        Random
                      </Button>
                    </div>
                  </div>
                )}

                {booking && booking.status !== "pending_payment" && (
                  <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <StatusBadge status={booking.status} />
                  </div>
                )}

                {message && <Alert tone={message.tone}>{message.text}</Alert>}
              </div>
            )}
          </Card>

          {selectedClass && (
            <Card className="mt-4 p-5">
              <h2 className="mb-2 text-sm font-medium">
                Confirmed roster — {selectedClass.subject}
              </h2>
              {rosterLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : roster.length === 0 ? (
                <p className="text-sm text-neutral-400">
                  No confirmed students yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {roster.map((r) => (
                    <li
                      key={r.booking_id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Avatar name={r.student_name} />
                      {r.student_name}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
