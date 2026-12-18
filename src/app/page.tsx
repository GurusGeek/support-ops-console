import Link from "next/link";
import { IntakeForm } from "@/components/intake/IntakeForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { prisma } from "@/lib/db/prisma";
import { formatWhen, shortId } from "@/lib/format";
import { decisionLabel } from "@/lib/review-model";

export const metadata = { title: "Intake" };

export default async function IntakePage() {
  const [pending, auto, failed, recent] = await Promise.all([
    prisma.escalation.count({ where: { status: "PENDING" } }),
    prisma.supportRequest.count({ where: { status: "AUTO_EXECUTED" } }),
    prisma.supportRequest.count({ where: { status: "FAILED" } }),
    prisma.supportRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { escalation: true },
    }),
  ]);

  const stats = [
    { label: "Waiting on a person", value: pending, href: "/escalations" },
    { label: "Handled by the agent", value: auto, href: "/queue?decision=executed" },
    { label: "Failed safely", value: failed, href: "/queue?decision=failed" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Intake"
        title="Open a support case"
        lede="The agent reads the message, looks up the order, and either cancels an unshipped order or hands the case to a reviewer. Refunds are not issued on this page."
      />

      <section className="grid gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            aria-label={`${stat.value} ${stat.label}`}
            className="block rounded-lg border border-line bg-panel px-4 py-4 hover:border-stone-400"
          >
            <p className="text-3xl font-semibold tabular-nums">{stat.value}</p>
            <p className="mt-1 text-sm text-muted">{stat.label}</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="panel" aria-labelledby="intake-heading">
          <h2 id="intake-heading" className="section-title">
            Customer message
          </h2>
          <div className="mt-4">
            <IntakeForm />
          </div>
        </section>

        <section className="panel" aria-labelledby="latest-heading">
          <div className="flex items-center justify-between">
            <h2 id="latest-heading" className="section-title">
              Latest cases
            </h2>
            <Link href="/queue" className="text-xs text-muted underline">
              Full queue
            </Link>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {recent.length === 0 ? (
              <li className="py-6 text-sm text-muted">No cases yet.</li>
            ) : (
              recent.map((request) => (
                <li key={request.id} className="py-3">
                  <Link href={`/requests/${request.id}`} className="block hover:opacity-80">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs text-muted">{shortId(request.id)}</span>
                      <StatusBadge status={decisionLabel(request.status)} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm">{request.message}</p>
                    <p className="mt-1 text-xs text-muted">{formatWhen(request.createdAt)}</p>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </section>
      </section>
    </div>
  );
}
