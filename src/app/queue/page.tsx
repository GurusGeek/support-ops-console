import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { prisma } from "@/lib/db/prisma";
import { formatWhen, plainText, shortId } from "@/lib/format";
import { decisionLabel } from "@/lib/review-model";

export const metadata = { title: "Queue" };

const FILTERS = [
  { id: "all", label: "All" },
  { id: "escalated", label: "Escalated" },
  { id: "executed", label: "Executed" },
  { id: "failed", label: "Failed" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

function matches(status: string, filter: FilterId) {
  if (filter === "all") return true;
  if (filter === "escalated") return status === "ESCALATED";
  if (filter === "executed") return status === "AUTO_EXECUTED" || status === "APPROVED";
  return status === "FAILED";
}

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ decision?: string }>;
}) {
  const params = await searchParams;
  const filter = FILTERS.some((item) => item.id === params.decision)
    ? (params.decision as FilterId)
    : "all";

  const requests = await prisma.supportRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { escalation: true },
  });
  const visible = requests.filter((request) => matches(request.status, filter));

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Queue"
        title="Every case"
        lede="Executed means the agent finished the case. Approved means a reviewer allowed it. The Executed filter shows both. Escalated means a person still has to decide."
        aside={
          <Link href="/" className="btn btn-quiet">
            New case
          </Link>
        }
      />

      <nav aria-label="Filter cases" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const selected = filter === item.id;
          return (
            <Link
              key={item.id}
              href={item.id === "all" ? "/queue" : `/queue?decision=${item.id}`}
              aria-current={selected ? "page" : undefined}
              className={`btn ${selected ? "btn-primary" : "btn-quiet"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="overflow-x-auto rounded-lg border border-line bg-panel">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">Support cases, newest first</caption>
          <thead className="border-b border-line text-xs font-semibold text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">Case</th>
              <th scope="col" className="px-4 py-3">Customer</th>
              <th scope="col" className="px-4 py-3">Request</th>
              <th scope="col" className="px-4 py-3">Decision</th>
              <th scope="col" className="px-4 py-3">Next step</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No cases in this filter.
                </td>
              </tr>
            ) : (
              visible.map((request) => (
                <tr key={request.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-4">
                    <Link href={`/requests/${request.id}`} className="font-mono text-xs font-medium underline">
                      {shortId(request.id)}
                    </Link>
                    <p className="mt-1 text-xs text-muted">{formatWhen(request.createdAt)}</p>
                  </td>
                  <td className="px-4 py-4 font-mono text-xs">{request.customerEmail}</td>
                  <td className="max-w-xs px-4 py-4">{request.message}</td>
                  <td className="px-4 py-4">
                    <StatusBadge status={decisionLabel(request.status)} />
                  </td>
                  <td className="max-w-sm px-4 py-4">
                    <p className="text-muted">
                      {plainText(request.escalation?.reason ?? request.outcome ?? "Waiting on the agent.")}
                    </p>
                    {request.escalation ? (
                      <Link href={`/escalations/${request.escalation.id}`} className="btn btn-quiet mt-3">
                        Review
                      </Link>
                    ) : (
                      <Link href={`/requests/${request.id}`} className="mt-3 inline-block text-sm font-medium underline">
                        Open record
                      </Link>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
