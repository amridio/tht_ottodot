export type PaymentOutcome = "success" | "fail";

/**
 * Stand-in for a real payment gateway call. Deterministic when
 * forceOutcome is passed (used by tests / demo), otherwise random.
 */
export function mockPay(
  _bookingId: number,
  forceOutcome?: PaymentOutcome,
): PaymentOutcome {
  if (forceOutcome) return forceOutcome;
  return Math.random() < 0.8 ? "success" : "fail";
}
