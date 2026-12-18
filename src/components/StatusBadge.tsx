const TONE: Record<string, string> = {
  RECEIVED: "bg-stone-100 text-stone-700",
  AGENT_RUNNING: "bg-amber-50 text-warn",
  AUTO_EXECUTED: "bg-emerald-50 text-good",
  ESCALATED: "bg-orange-50 text-warn",
  APPROVED: "bg-emerald-50 text-good",
  REJECTED: "bg-rose-50 text-bad",
  FAILED: "bg-rose-50 text-bad",
  PENDING: "bg-orange-50 text-warn",
  Executed: "bg-emerald-50 text-good",
  Approved: "bg-emerald-50 text-good",
  Escalated: "bg-orange-50 text-warn",
  Rejected: "bg-rose-50 text-bad",
  Failed: "bg-rose-50 text-bad",
  Open: "bg-stone-100 text-stone-700",
  DELIVERED: "bg-stone-100 text-stone-700",
  SHIPPED: "bg-stone-100 text-stone-700",
  PROCESSING: "bg-amber-50 text-warn",
  CANCELLED: "bg-rose-50 text-bad",
  REFUNDED: "bg-emerald-50 text-good",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        TONE[status] ?? "bg-stone-100 text-stone-700"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
