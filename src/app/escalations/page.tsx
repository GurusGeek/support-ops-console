import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { prisma } from "@/lib/db/prisma";
import { formatMoney, formatWhen, plainText, shortId } from "@/lib/format";
import { asProposedAction } from "@/lib/review-model";

export const metadata = { title: "Review" };

export default async function EscalationsPage() {
  const escalations = await prisma.escalation.findMany({
    orderBy: { createdAt: "desc" },
    include: { supportRequest: true },
  });

  const pending = escalations.filter((item) => item.status === "PENDING");
  const closed = escalations.filter((item) => item.status !== "PENDING");

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Review"
        title="Waiting on a person"
        lede="Approval is the only path that moves money or cancels through this queue. Two people approving the same case still produce one action."
      />

      <CaseList title="Open" items={pending} empty="No cases waiting. The queue is clear." />
      <CaseList title="Already decided" items={closed} empty="No closed reviews yet." />
    </div>
  );
}

function CaseList({
  title,
  items,
  empty,
}: {
  title: string;
  items: {
    id: string;
    status: string;
    actionType: string;
    reason: string;
    proposedAction: unknown;
    createdAt: Date;
    supportRequest: { customerEmail: string; message: string };
  }[];
  empty: string;
}) {
  return (
    <section className="space-y-3">
      <h2 className="section-title">
        {title} <span className="font-normal text-muted">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-4 py-6 text-sm text-muted">
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
          {items.map((item) => {
            const action = asProposedAction(item.proposedAction);
            const amount =
              action?.type === "REFUND" && action.amountCents != null
                ? formatMoney(action.amountCents)
                : null;
            return (
              <li key={item.id}>
                <Link
                  href={`/escalations/${item.id}`}
                  className="grid gap-3 px-4 py-4 hover:bg-stone-50 sm:grid-cols-[8rem_1fr_auto]"
                >
                  <div>
                    <StatusBadge status={item.status} />
                    <p className="mt-2 font-mono text-[11px] text-muted">{shortId(item.id)}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">
                      {item.actionType}
                      {amount ? ` ${amount}` : ""} · {item.supportRequest.customerEmail}
                    </p>
                    <p className="mt-1 text-sm text-muted">{plainText(item.reason)}</p>
                  </div>
                  <p className="text-xs text-muted">{formatWhen(item.createdAt)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
