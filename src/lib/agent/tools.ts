import { prisma } from "@/lib/db/prisma";
import { assertCancelAllowed } from "@/lib/guardrails/cancel";
import { GuardrailError } from "@/lib/guardrails/errors";
import { assertRefundMatchesRequest } from "@/lib/guardrails/intent";
import { assertOrderOwnership, assertRefundAllowed } from "@/lib/guardrails/refund";
import { createEscalation, type ProposedAction } from "@/lib/services/escalations";
import { executeCancel } from "@/lib/services/mutations";
import { getOrderById, serializeOrder } from "@/lib/services/orders";

export type AgentToolContext = {
  supportRequestId: string;
  customerEmail: string;
  recordToolCall: (name: string, args: unknown, result: unknown) => Promise<void>;
};

export function buildAgentTools(ctx: AgentToolContext) {
  async function tracked(name: string, args: unknown, work: () => Promise<unknown>) {
    try {
      const result = await work();
      await ctx.recordToolCall(name, args, result);
      return JSON.stringify(result);
    } catch (error) {
      const result =
        error instanceof GuardrailError
          ? { ok: false as const, code: error.code, error: error.message }
          : { ok: false as const, code: "INTERNAL", error: "Tool failed." };
      if (!(error instanceof GuardrailError)) console.error(error);
      await ctx.recordToolCall(name, args, result);
      return JSON.stringify(result);
    }
  }

  return {
    lookup_order: {
      execute: ({ orderId }: { orderId: number }) =>
        tracked("lookup_order", { orderId }, async () => {
          const order = await getOrderById(orderId);
          return { ok: true, order: serializeOrder(order) };
        }),
    },

    find_orders_by_email: {
      execute: ({ email }: { email: string }) =>
        tracked("find_orders_by_email", { email }, async () => {
          const customer = await prisma.customer.findUnique({
            where: { email: email.toLowerCase() },
            include: {
              orders: {
                orderBy: { createdAt: "desc" },
                take: 10,
                include: { payment: true, refund: true },
              },
            },
          });
          if (!customer) {
            return { ok: false, code: "CUSTOMER_NOT_FOUND", error: `No customer for ${email}` };
          }
          return {
            ok: true,
            customer: { name: customer.name, email: customer.email },
            orders: customer.orders.map((order) => ({
              id: order.id,
              status: order.status,
              totalCents: order.totalCents,
              createdAt: order.createdAt.toISOString(),
              shippedAt: order.shippedAt?.toISOString() ?? null,
              hasRefund: Boolean(order.refund),
              paidCents: order.payment?.amountCents ?? null,
            })),
          };
        }),
    },

    request_refund: {
      execute: (args: {
        orderId: number;
        amountCents: number;
        reason: string;
        agentReasoning: string;
      }) =>
        tracked("request_refund", args, async () => {
          const request = await prisma.supportRequest.findUniqueOrThrow({
            where: { id: ctx.supportRequestId },
          });
          assertRefundMatchesRequest(request.message);
          const order = await getOrderById(args.orderId);
          assertOrderOwnership(order.customer.email, ctx.customerEmail);
          assertRefundAllowed(order, args.amountCents);
          const escalation = await createEscalation({
            supportRequestId: ctx.supportRequestId,
            action: {
              type: "REFUND",
              orderId: args.orderId,
              amountCents: args.amountCents,
              reason: args.reason,
            },
            reason: args.reason,
            agentReasoning: args.agentReasoning,
          });
          return {
            ok: true,
            escalated: true,
            escalationId: escalation.id,
            message: "Refund proposed and escalated for human approval. Do not claim it was refunded.",
          };
        }),
    },

    cancel_order: {
      execute: (args: { orderId: number; reason: string; agentReasoning: string }) =>
        tracked("cancel_order", args, async () => {
          const order = await getOrderById(args.orderId);
          assertOrderOwnership(order.customer.email, ctx.customerEmail);
          assertCancelAllowed(order);
          const updated = await executeCancel({
            orderId: args.orderId,
            reason: args.reason,
            requesterEmail: ctx.customerEmail,
          });
          await prisma.supportRequest.update({
            where: { id: ctx.supportRequestId },
            data: {
              status: "AUTO_EXECUTED",
              outcome: `Auto-cancelled order ${args.orderId}: ${args.reason}`,
            },
          });
          return {
            ok: true,
            autoExecuted: true,
            order: { id: updated.id, status: updated.status },
            message: `Order ${args.orderId} cancelled automatically.`,
          };
        }),
    },

    escalate_to_human: {
      execute: (args: {
        actionType: "REFUND" | "CANCEL" | "REPLACE";
        orderId: number;
        amountCents?: number;
        reason: string;
        agentReasoning: string;
      }) =>
        tracked("escalate_to_human", args, async () => {
          if (args.actionType === "REFUND") {
            const request = await prisma.supportRequest.findUniqueOrThrow({
              where: { id: ctx.supportRequestId },
            });
            assertRefundMatchesRequest(request.message);
          }
          const action = proposedAction(args);
          const escalation = await createEscalation({
            supportRequestId: ctx.supportRequestId,
            action,
            reason: args.reason,
            agentReasoning: args.agentReasoning,
          });
          return {
            ok: true,
            escalated: true,
            escalationId: escalation.id,
            message: "Escalated to human reviewer.",
          };
        }),
    },
  };
}

function proposedAction(args: {
  actionType: "REFUND" | "CANCEL" | "REPLACE";
  orderId: number;
  amountCents?: number;
  reason: string;
}): ProposedAction {
  if (args.actionType === "REFUND") {
    if (!args.amountCents) {
      throw new GuardrailError("MISSING_AMOUNT", "amountCents required for REFUND escalation.");
    }
    return {
      type: "REFUND",
      orderId: args.orderId,
      amountCents: args.amountCents,
      reason: args.reason,
    };
  }
  if (args.actionType === "CANCEL") {
    return { type: "CANCEL", orderId: args.orderId, reason: args.reason };
  }
  return { type: "REPLACE", orderId: args.orderId, reason: args.reason };
}
