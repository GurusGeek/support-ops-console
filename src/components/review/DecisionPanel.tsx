"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function DecisionPanel({
  escalationId,
  version,
  status,
  effect,
  approveBlocked,
}: {
  escalationId: string;
  version: number;
  status: string;
  effect: string;
  approveBlocked: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const closed = status !== "PENDING";

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const decision = submitter instanceof HTMLButtonElement && submitter.value === "reject"
      ? "reject"
      : "approve";
    setError(null);
    startTransition(async () => {
      const response = await fetch(`/api/escalations/${escalationId}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          expectedVersion: version,
          reviewerNote: note || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(
          response.status === 409
            ? "Another reviewer already decided this case. This screen is refreshing."
            : (data.error ?? "The decision did not go through."),
        );
      }
      router.refresh();
    });
  }

  if (closed) {
    return (
      <section className="panel" aria-labelledby="decision-title">
        <h2 id="decision-title" className="section-title">
          Decision
        </h2>
        <p className="mt-3 text-sm">
          This case is {status.toLowerCase()}. Approving again will not run the action a second time.
        </p>
      </section>
    );
  }

  return (
    <form className="panel space-y-4" onSubmit={onSubmit} aria-busy={pending}>
      <div>
        <h2 className="section-title">Decision</h2>
        <p className="mt-2 text-sm leading-relaxed">{effect}</p>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="reviewer-note">
          Note for the audit trail
        </label>
        <textarea
          id="reviewer-note"
          name="reviewerNote"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="control"
          placeholder="Optional"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-bad">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          value="approve"
          className="btn btn-good"
          disabled={pending || approveBlocked}
        >
          {pending ? "Saving" : approveBlocked ? "Approve blocked" : "Approve"}
        </button>
        <button type="submit" value="reject" className="btn btn-quiet" disabled={pending}>
          Reject
        </button>
      </div>
      <p className="text-sm text-muted">Version {version}. Only the first approval runs.</p>
    </form>
  );
}
