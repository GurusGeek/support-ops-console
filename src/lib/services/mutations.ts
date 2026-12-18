import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { assertCancelAllowed } from "@/lib/guardrails/cancel";
import { ConcurrencyError, GuardrailError } from "@/lib/guardrails/errors";
import {
  assertOrderOwnership,
  assertRefundAllowed,
} from "@/lib/guardrails/refund";
import { getOrderById } from "./orders";

export type ExecuteRefundInput = {
  orderId: number;
  amountCents: number;
  reason: string;
  requesterEmail: string;
  supportRequestId?: string;
};

export type ExecuteCancelInput = {
  orderId: number;
  reason: string;
  requesterEmail: string;
};

/**
 * Concurrency-safe refund.
 * Guardrails run in-app; UNIQUE(orderId) on Refund is the DB hard-stop.
 */
export async function executeRefund(input: ExecuteRefundInput) {
  const order = await getOrderById(input.orderId);
  assertOrderOwnership(order.customer.email, input.requesterEmail);
  assertRefundAllowed(order, input.amountCents);

  try {
    return await prisma.$transaction(async (tx) => {
      // Lock the order row so concurrent refunds serialize.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${input.orderId} FOR UPDATE`;

      const fresh = await tx.order.findUniqueOrThrow({
        where: { id: input.orderId },
        include: { payment: true, refund: true, customer: true },
      });

      assertRefundAllowed(fresh, input.amountCents);

      const refund = await tx.refund.create({
        data: {
          orderId: input.orderId,
          amountCents: input.amountCents,
          reason: input.reason,
          supportRequestId: input.supportRequestId,
        },
      });

      const updated = await tx.order.update({
        where: { id: input.orderId },
        data: { status: "REFUNDED" },
      });

      return { refund, order: updated };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConcurrencyError(
        `Refund for order ${input.orderId} already exists (concurrent request lost).`,
      );
    }
    throw error;
  }
}

/**
 * Concurrency-safe cancel with row lock + status precondition.
 */
export async function executeCancel(input: ExecuteCancelInput) {
  const order = await getOrderById(input.orderId);
  assertOrderOwnership(order.customer.email, input.requesterEmail);
  assertCancelAllowed(order);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${input.orderId} FOR UPDATE`;

    const fresh = await tx.order.findUniqueOrThrow({
      where: { id: input.orderId },
    });

    assertCancelAllowed(fresh);

    const updated = await tx.order.updateMany({
      where: {
        id: input.orderId,
        status: { in: ["PENDING", "PROCESSING"] },
        shippedAt: null,
      },
      data: { status: "CANCELLED" },
    });

    if (updated.count !== 1) {
      throw new ConcurrencyError(
        `Order ${input.orderId} could not be cancelled (status changed concurrently).`,
      );
    }

    return tx.order.findUniqueOrThrow({ where: { id: input.orderId } });
  });
}

export function isSafeError(error: unknown): error is GuardrailError | ConcurrencyError {
  return error instanceof GuardrailError || error instanceof ConcurrencyError;
}
