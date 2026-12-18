import Link from "next/link";
import { notFound } from "next/navigation";
import { DecisionPanel } from "@/components/review/DecisionPanel";
import { LiveCase } from "@/components/review/LiveCase";
import { OrderFacts } from "@/components/orders/OrderFacts";
import { StatusBadge } from "@/components/StatusBadge";
import { prisma } from "@/lib/db/prisma";
import { formatMoney, formatWhen, shortId } from "@/lib/format";
import {
  approvalEffect,
  asOrderSnapshot,
  asProposedAction,
  risksForReview,
} from "@/lib/review-model";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const escalation = await prisma.escalation.findUnique({
    where: { id },
    include: {
      supportRequest: {
        include: {
          agentRuns: {
            orderBy: { startedAt: "desc" },
            take: 1,
            include: { toolCalls: { orderBy: { sequence: "asc" } } },
          },
        },
      },
    },
  });

  if (!escalation) notFound();

  const order = asOrderSnapshot(escalation.orderSnapshot);
  const action = asProposedAction(escalation.proposedAction);
  const risks = risksForReview({
    requesterEmail: escalation.supportRequest.customerEmail,
    order,
    action,
  });
  const run = escalation.supportRequest.agentRuns[0];
  const blocked = risks.some((risk) => risk.level === "block");
  const amount =
    action?.type === "REFUND" && action.amountCents != null ? formatMoney(action.amountCents) : null;

  return (
    <div className="space-y-6">
      <LiveCase escalationId={escalation.id} status={escalation.status} />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/escalations" className="text-xs text-muted underline">
            Back to review
          </Link>
          <h1 className="page-title">
            {escalation.actionType}
            {amount ? ` ${amount}` : ""}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Case {shortId(escalation.id)} · {escalation.supportRequest.customerEmail} ·{" "}
            {formatWhen(escalation.createdAt)}
          </p>
        </div>
        <StatusBadge status={escalation.status} />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <div className="order-2 space-y-4 lg:order-1">
          <section className="panel">
            <h2 className="section-title">Customer</h2>
            <p className="mt-2 text-base leading-relaxed">{escalation.supportRequest.message}</p>
          </section>

          <section className="panel">
            <h2 className="section-title">Why the agent stopped</h2>
            <p className="mt-2 text-sm leading-relaxed">{escalation.agentReasoning}</p>
            <p className="mt-3 text-sm text-muted">Escalation note: {escalation.reason}</p>
          </section>

          <section className="panel">
            <h2 className="section-title">Order when the case was escalated</h2>
            <div className="mt-3">
              {order ? (
                <OrderFacts order={order} />
              ) : (
                <p className="text-sm text-bad">The order snapshot could not be read.</p>
              )}
            </div>
          </section>

          {run ? (
            <section className="panel">
              <h2 className="section-title">Tool trace</h2>
              <p className="mt-1 font-mono text-xs text-muted">{run.model}</p>
              <ol className="mt-3 space-y-3">
                {run.toolCalls.map((call) => (
                  <li key={call.id} className="rounded-md border border-line px-3 py-3">
                    <p className="font-mono text-xs font-medium">
                      {call.sequence}. {call.name}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-muted">
                      {summarizeTool(call.name, call.result)}
                    </p>
                  </li>
                ))}
                {run.toolCalls.length === 0 ? (
                  <li className="text-sm text-muted">The agent did not call a tool.</li>
                ) : null}
              </ol>
              <Link
                href={`/requests/${escalation.supportRequestId}`}
                className="mt-3 inline-block text-sm underline"
              >
                Full case record
              </Link>
            </section>
          ) : null}
        </div>

        <div className="order-1 space-y-4 lg:sticky lg:top-6 lg:order-2">
          <section className="panel">
            <h2 className="section-title">Check first</h2>
            <ul className="mt-3 space-y-3">
              {risks.map((risk) => (
                <li key={risk.title}>
                  <p className={`text-sm font-medium ${risk.level === "block" ? "text-bad" : "text-ink"}`}>
                    {risk.title}
                  </p>
                  <p className="text-sm text-muted">{risk.detail}</p>
                </li>
              ))}
            </ul>
          </section>
          <DecisionPanel
            escalationId={escalation.id}
            version={escalation.version}
            status={escalation.status}
            effect={
              blocked
                ? "Approval stays off. The server would reject this action even if the button were forced."
                : approvalEffect(action, order)
            }
            approveBlocked={blocked}
          />
          {escalation.reviewerNote ? (
            <p className="text-sm text-muted">Reviewer note: {escalation.reviewerNote}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function summarizeTool(name: string, result: unknown): string {
  const payload = result as { ok?: boolean; error?: string; message?: string; code?: string };
  if (payload?.ok === false) {
    return `Refused (${payload.code ?? "error"}): ${payload.error ?? "no detail"}`;
  }
  if (typeof payload?.message === "string") return payload.message;
  if (name === "lookup_order") return "Loaded the order, payment, and any existing refund.";
  if (name === "find_orders_by_email") return "Listed this customer's recent orders.";
  return "Completed.";
}
