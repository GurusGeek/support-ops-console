import { formatMoney } from "./format";

/**
 * Turns stored escalation JSON into the facts a reviewer needs
 * before they approve money movement. UI must not make them parse JSON.
 */

export type OrderSnapshot = {
  id: number;
  status: string;
  totalCents: number;
  currency: string;
  shippingAddr: string;
  createdAt?: string;
  shippedAt: string | null;
  customer: { id?: string; name: string; email: string };
  items: { sku: string; name: string; quantity: number; unitCents: number }[];
  payment: { amountCents: number; method: string; paidAt?: string } | null;
  refund: { amountCents: number; reason: string; createdAt?: string } | null;
};

export type ProposedActionView = {
  type: "REFUND" | "CANCEL" | "REPLACE";
  orderId: number;
  amountCents?: number;
  reason: string;
};

export type ReviewRisk = {
  level: "block" | "warn";
  title: string;
  detail: string;
};

export function asOrderSnapshot(value: unknown): OrderSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const order = value as OrderSnapshot;
  if (typeof order.id !== "number" || !order.customer) return null;
  return order;
}

export function asProposedAction(value: unknown): ProposedActionView | null {
  if (!value || typeof value !== "object") return null;
  const action = value as ProposedActionView;
  if (action.type !== "REFUND" && action.type !== "CANCEL" && action.type !== "REPLACE") {
    return null;
  }
  return action;
}

export function decisionLabel(status: string): string {
  if (status === "AUTO_EXECUTED") return "Executed";
  if (status === "APPROVED") return "Approved";
  if (status === "ESCALATED") return "Escalated";
  if (status === "REJECTED") return "Rejected";
  if (status === "FAILED") return "Failed";
  return "Open";
}

export function risksForReview(input: {
  requesterEmail: string;
  order: OrderSnapshot | null;
  action: ProposedActionView | null;
}): ReviewRisk[] {
  const { requesterEmail, order, action } = input;
  if (!order || !action) {
    return [
      {
        level: "block",
        title: "Incomplete case",
        detail: "Order snapshot or proposed action is missing. Reject and re-run.",
      },
    ];
  }

  const risks: ReviewRisk[] = [];
  const owner = order.customer.email.toLowerCase();
  if (owner !== requesterEmail.toLowerCase()) {
    risks.push({
      level: "block",
      title: "Customer does not own this order",
      detail: `${requesterEmail} asked about an order belonging to ${order.customer.email}.`,
    });
  }

  if (action.type === "REFUND") {
    const paid = order.payment?.amountCents ?? 0;
    const amount = action.amountCents ?? 0;
    if (!order.payment) {
      risks.push({
        level: "block",
        title: "No payment on file",
        detail: "A refund cannot be taken against an order that was never paid.",
      });
    } else if (amount > paid) {
      risks.push({
        level: "block",
        title: "Refund is larger than the payment",
        detail: `Proposed ${amount} cents against ${paid} cents paid. Approval will be rejected by the guardrail.`,
      });
    }
    if (order.refund || order.status === "REFUNDED") {
      risks.push({
        level: "block",
        title: "Already refunded",
        detail: "A second refund must fail. Approving will not create another refund row.",
      });
    }
  }

  if (action.type === "CANCEL") {
    if (order.status === "SHIPPED" || order.status === "DELIVERED" || order.shippedAt) {
      risks.push({
        level: "block",
        title: "Order already left the warehouse",
        detail: "Cancellation of a shipped or delivered order is refused in code.",
      });
    }
  }

  if (action.type === "REPLACE") {
    risks.push({
      level: "warn",
      title: "Replacement is a manual fulfillment",
      detail: "Approval records the decision. It does not create a new shipment by itself.",
    });
  }

  if (risks.length === 0) {
    risks.push({
      level: "warn",
      title: "No automatic block found",
      detail: "Still confirm the amount, the customer, and the reason before approving.",
    });
  }

  return risks;
}

export function approvalEffect(action: ProposedActionView | null, order: OrderSnapshot | null): string {
  if (!action) return "Approval will not change an order until a valid action is present.";
  if (action.type === "REFUND") {
    const paid = order?.payment?.amountCents;
    const paidText = paid == null ? "the recorded payment" : `${formatMoney(paid)} paid`;
    return `Approval writes exactly one refund of ${formatMoney(action.amountCents ?? 0)} against ${paidText}, then marks order ${action.orderId} refunded.`;
  }
  if (action.type === "CANCEL") {
    return `Approval cancels order ${action.orderId} only if it is still unshipped. A shipped order is refused.`;
  }
  return `Approval records a replacement for order ${action.orderId}. Warehouse fulfillment stays manual.`;
}
