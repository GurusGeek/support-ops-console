import { prisma } from "@/lib/db/prisma";
import { GuardrailError } from "@/lib/guardrails/errors";

export async function getOrderById(orderId: number) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      customer: true,
      items: true,
      payment: true,
      refund: true,
    },
  });

  if (!order) {
    throw new GuardrailError("ORDER_NOT_FOUND", `Order ${orderId} does not exist.`);
  }

  return order;
}

export function serializeOrder(
  order: Awaited<ReturnType<typeof getOrderById>>,
) {
  return {
    id: order.id,
    status: order.status,
    totalCents: order.totalCents,
    currency: order.currency,
    shippingAddr: order.shippingAddr,
    createdAt: order.createdAt.toISOString(),
    shippedAt: order.shippedAt?.toISOString() ?? null,
    customer: {
      id: order.customer.id,
      email: order.customer.email,
      name: order.customer.name,
    },
    items: order.items.map((item) => ({
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      unitCents: item.unitCents,
    })),
    payment: order.payment
      ? {
          amountCents: order.payment.amountCents,
          method: order.payment.method,
          paidAt: order.payment.paidAt.toISOString(),
        }
      : null,
    refund: order.refund
      ? {
          amountCents: order.refund.amountCents,
          reason: order.refund.reason,
          createdAt: order.refund.createdAt.toISOString(),
        }
      : null,
  };
}
