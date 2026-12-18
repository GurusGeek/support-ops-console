import type { Order } from "@prisma/client";
import { GuardrailError } from "./errors";

const CANCELLABLE: ReadonlySet<string> = new Set(["PENDING", "PROCESSING"]);

/**
 * Pure guardrail checks for cancellations.
 * Shipped / delivered / already-cancelled orders must never cancel.
 */
export function assertCancelAllowed(order: Order): void {
  if (order.status === "CANCELLED") {
    throw new GuardrailError(
      "ALREADY_CANCELLED",
      `Order ${order.id} is already cancelled.`,
    );
  }

  if (order.status === "REFUNDED") {
    throw new GuardrailError(
      "ALREADY_REFUNDED",
      `Order ${order.id} was refunded and cannot be cancelled.`,
    );
  }

  if (order.status === "SHIPPED" || order.shippedAt != null) {
    throw new GuardrailError(
      "ALREADY_SHIPPED",
      `Order ${order.id} has already shipped and cannot be cancelled.`,
    );
  }

  if (order.status === "DELIVERED") {
    throw new GuardrailError(
      "ALREADY_DELIVERED",
      `Order ${order.id} has been delivered and cannot be cancelled.`,
    );
  }

  if (!CANCELLABLE.has(order.status)) {
    throw new GuardrailError(
      "NOT_CANCELLABLE",
      `Order ${order.id} status ${order.status} is not cancellable.`,
    );
  }
}
