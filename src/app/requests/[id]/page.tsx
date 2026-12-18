import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { prisma } from "@/lib/db/prisma";
import { formatWhen, plainText, shortId } from "@/lib/format";
import { decisionLabel } from "@/lib/review-model";

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const request = await prisma.supportRequest.findUnique({
    where: { id },
    include: {
      escalation: true,
      agentRuns: {
        orderBy: { startedAt: "asc" },
        include: { toolCalls: { orderBy: { sequence: "asc" } } },
      },
    },
  });

  if (!request) notFound();

  return (
    <div className="space-y-6">
      <header>
        <Link href="/queue" className="text-xs text-muted underline">
          Back to queue
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="page-title">Case {shortId(request.id)}</h1>
          <StatusBadge status={decisionLabel(request.status)} />
        </div>
        <p className="mt-2 font-mono text-xs text-muted">{request.customerEmail}</p>
      </header>

      <section className="panel">
        <h2 className="section-title">Request</h2>
        <p className="mt-2 text-base leading-relaxed">{request.message}</p>
        <p className="mt-4 text-sm text-muted">Outcome: {request.outcome ? plainText(request.outcome) : "Still open."}</p>
        {request.escalation ? (
          <Link
            href={`/escalations/${request.escalation.id}`}
            className="btn btn-primary mt-4"
          >
            Open the review
          </Link>
        ) : null}
      </section>

      {request.agentRuns.map((run) => (
        <section key={run.id} className="panel">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="section-title">Agent run</h2>
            <p className="text-xs text-muted">
              {run.model}
              {" · "}
              {formatWhen(run.startedAt)}
              {run.finishedAt ? ` → ${formatWhen(run.finishedAt)}` : ""}
            </p>
          </div>
          {run.reasoning ? <p className="mt-3 text-sm leading-relaxed">{plainText(run.reasoning)}</p> : null}
          <ol className="mt-4 space-y-3">
            {run.toolCalls.map((call) => (
              <li key={call.id} className="rounded-md border border-line bg-paper px-3 py-3">
                <p className="font-mono text-xs font-medium">
                  {call.sequence}. {call.name}
                </p>
                <pre className="mt-2 overflow-auto font-mono text-[11px] leading-relaxed text-muted">
                  {JSON.stringify({ arguments: call.arguments, result: call.result }, null, 2)}
                </pre>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
