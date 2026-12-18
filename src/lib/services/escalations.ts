import type { ProposedActionType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { ConcurrencyError, GuardrailError } from "@/lib/guardrails/errors";
import { executeCancel, executeRefund, isSafeError } from "./mutations";
import { getOrderById, serializeOrder } from "./orders";

export type ProposedAction =
  | {
      type: "REFUND";
      orderId: number;
      amountCents: number;
      reason: string;
    }
  | {
      type: "CANCEL";
      orderId: number;
      reason: string;
    }
  | {
      type: "REPLACE";
      orderId: number;
      reason: string;
    };

export async function createEscalation(input: {
  supportRequestId: string;
  action: ProposedAction;
  reason: string;
  agentReasoning: string;
}) {
  const order = await getOrderById(input.action.orderId);

  return prisma.$transaction(async (tx) => {
    const escalation = await tx.escalation.create({
      data: {
        supportRequestId: input.supportRequestId,
        actionType: input.action.type as ProposedActionType,
        proposedAction: input.action,
        reason: input.reason,
        agentReasoning: input.agentReasoning,
        orderSnapshot: serializeOrder(order),
        status: "PENDING",
        version: 1,
      },
    });

    await tx.supportRequest.update({
      where: { id: input.supportRequestId },
      data: {
        status: "ESCALATED",
        outcome: `Escalated: ${input.reason}`,
      },
    });

    return escalation;
  });
}

/**
 * Approve with optimistic concurrency on Escalation.version + status.
 * Exactly one concurrent approve wins; the loser gets ConcurrencyError.
 * Guarded mutation still runs through executeRefund/executeCancel.
 */
export async function approveEscalation(input: {
  escalationId: string;
  expectedVersion: number;
  reviewerNote?: string;
}) {
  const escalation = await prisma.escalation.findUnique({
    where: { id: input.escalationId },
    include: { supportRequest: true },
  });

  if (!escalation) {
    throw new GuardrailError("ESCALATION_NOT_FOUND", "Escalation not found.");
  }

  if (escalation.status !== "PENDING") {
    throw new ConcurrencyError(
      `Escalation already ${escalation.status.toLowerCase()}.`,
    );
  }

  const claimed = await prisma.escalation.updateMany({
    where: {
      id: input.escalationId,
      status: "PENDING",
      version: input.expectedVersion,
    },
    data: {
      status: "APPROVED",
      version: { increment: 1 },
      reviewedAt: new Date(),
      reviewerNote: input.reviewerNote ?? null,
    },
  });

  if (claimed.count !== 1) {
    throw new ConcurrencyError(
      "Another reviewer already resolved this escalation.",
    );
  }

  const action = escalation.proposedAction as ProposedAction;
  const email = escalation.supportRequest.customerEmail;

  try {
    if (action.type === "REFUND") {
      await executeRefund({
        orderId: action.orderId,
        amountCents: action.amountCents,
        reason: action.reason,
        requesterEmail: email,
        supportRequestId: escalation.supportRequestId,
      });
    } else if (action.type === "CANCEL") {
      await executeCancel({
        orderId: action.orderId,
        reason: action.reason,
        requesterEmail: email,
      });
    } else if (action.type === "REPLACE") {
      // Replacement modeled as escalated-only policy action for this assessment:
      // create a follow-up note outcome without inventing inventory systems.
      await prisma.supportRequest.update({
        where: { id: escalation.supportRequestId },
        data: {
          status: "APPROVED",
          outcome: `Replacement approved for order ${action.orderId}: ${action.reason}`,
        },
      });
      return prisma.escalation.findUniqueOrThrow({
        where: { id: input.escalationId },
        include: { supportRequest: true },
      });
    }

    await prisma.supportRequest.update({
      where: { id: escalation.supportRequestId },
      data: {
        status: "APPROVED",
        outcome: `Approved ${action.type} for order ${action.orderId}`,
      },
    });
  } catch (error) {
    // Roll escalation back to a rejected-with-note state if guarded execution fails
    // after claim — keeps audit trail honest.
    await prisma.escalation.update({
      where: { id: input.escalationId },
      data: {
        status: "REJECTED",
        reviewerNote: `Approved but execution failed: ${
          isSafeError(error) ? error.message : "internal error"
        }`,
      },
    });
    await prisma.supportRequest.update({
      where: { id: escalation.supportRequestId },
      data: {
        status: "FAILED",
        outcome: isSafeError(error) ? error.message : "Execution failed after approval",
      },
    });
    throw error;
  }

  return prisma.escalation.findUniqueOrThrow({
    where: { id: input.escalationId },
    include: { supportRequest: true },
  });
}

export async function rejectEscalation(input: {
  escalationId: string;
  expectedVersion: number;
  reviewerNote?: string;
}) {
  const claimed = await prisma.escalation.updateMany({
    where: {
      id: input.escalationId,
      status: "PENDING",
      version: input.expectedVersion,
    },
    data: {
      status: "REJECTED",
      version: { increment: 1 },
      reviewedAt: new Date(),
      reviewerNote: input.reviewerNote ?? "Rejected by reviewer",
    },
  });

  if (claimed.count !== 1) {
    throw new ConcurrencyError(
      "Another reviewer already resolved this escalation.",
    );
  }

  const escalation = await prisma.escalation.findUniqueOrThrow({
    where: { id: input.escalationId },
  });

  await prisma.supportRequest.update({
    where: { id: escalation.supportRequestId },
    data: {
      status: "REJECTED",
      outcome: input.reviewerNote ?? "Rejected by reviewer",
    },
  });

  return prisma.escalation.findUniqueOrThrow({
    where: { id: input.escalationId },
    include: { supportRequest: true },
  });
}
