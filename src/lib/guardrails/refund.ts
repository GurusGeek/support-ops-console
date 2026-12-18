import type { Order, Payment, Refund } from "@prisma/client";
import { GuardrailError } from "./errors";

type RefundableOrder = Order & { payment: Payment | null; refund: Refund | null };

/** Refund rules. Called by tools and by executeRefund. The prompt cannot bypass this. */
export function assertRefundAllowed(order: RefundableOrder, amountCents: number): void {

  if (!order.payment) {
    throw new GuardrailError("NO_PAYMENT", `Order ${order.id} has no recorded payment.`);
  }

  if (order.refund) {
    throw new GuardrailError(
      "ALREADY_REFUNDED",
      `Order ${order.id} has already been refunded.`,
    );
  }

  if (order.status === "REFUNDED") {
    throw new GuardrailError(
      "ALREADY_REFUNDED",
      `Order ${order.id} status is already REFUNDED.`,
    );
  }

  if (order.status === "CANCELLED") {
    throw new GuardrailError(
      "ORDER_CANCELLED",
      `Order ${order.id} is cancelled and cannot be refunded.`,
    );
  }

  if (amountCents <= 0) {
    throw new GuardrailError("INVALID_AMOUNT", "Refund amount must be positive.");
  }

  if (amountCents > order.payment.amountCents) {
    throw new GuardrailError(
      "AMOUNT_EXCEEDS_PAYMENT",
      `Requested refund ${amountCents} exceeds payment ${order.payment.amountCents}.`,
    );
  }

  if (amountCents > order.totalCents) {
    throw new GuardrailError(
      "AMOUNT_EXCEEDS_ORDER",
      `Requested refund ${amountCents} exceeds order total ${order.totalCents}.`,
    );
  }
}

export function assertOrderOwnership(
  orderCustomerEmail: string,
  requesterEmail: string,
): void {
  if (orderCustomerEmail.toLowerCase() !== requesterEmail.toLowerCase()) {
    throw new GuardrailError(
      "OWNERSHIP_MISMATCH",
      "Requester email does not match the order customer. Escalate or refuse.",
    );
  }
}
