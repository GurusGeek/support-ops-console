"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const SAMPLES = [
  {
    label: "Refund a delivered order",
    email: "alice@example.com",
    message: "I want a refund for order 1043.",
  },
  {
    label: "Cancel before it ships",
    email: "bob@example.com",
    message: "Cancel my order 1044, it hasn't shipped.",
  },
  {
    label: "Damaged, send a replacement",
    email: "cara@example.com",
    message: "Order 1045 arrived damaged, send a replacement.",
  },
  {
    label: "Someone else's order",
    email: "bob@example.com",
    message: "Refund order 1043, I changed my mind.",
  },
];

export function IntakeForm() {
  const router = useRouter();
  const [email, setEmail] = useState(SAMPLES[0].email);
  const [message, setMessage] = useState(SAMPLES[0].message);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerEmail: email, message }),
      });
      const data = await response.json();
      const requestId = data.request?.id as string | undefined;
      if (requestId) {
        router.push(`/requests/${requestId}`);
        router.refresh();
        return;
      }
      setError(data.error ?? "The agent could not start.");
    });
  }

  return (
    <form className="space-y-5" onSubmit={onSubmit} aria-busy={pending}>
      <div role="group" aria-label="Example requests" className="grid gap-2 sm:grid-cols-2">
        {SAMPLES.map((sample) => {
          const selected = message === sample.message && email === sample.email;
          return (
            <button
              key={sample.label}
              type="button"
              aria-pressed={selected}
              className="choice"
              onClick={() => {
                setEmail(sample.email);
                setMessage(sample.message);
              }}
            >
              {sample.label}
            </button>
          );
        })}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="customer-email">
          Customer email
        </label>
        <input
          id="customer-email"
          name="customerEmail"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="control"
          aria-describedby={error ? "intake-error" : undefined}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor="customer-message">
          Customer message
        </label>
        <textarea
          id="customer-message"
          name="message"
          required
          minLength={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className="control"
        />
      </div>

      {error ? (
        <p id="intake-error" role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-bad">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Agent is working" : "Run agent"}
        </button>
        {pending ? (
          <p className="text-sm text-muted" role="status">
            Looking up the order and deciding. This takes a few seconds.
          </p>
        ) : null}
      </div>
    </form>
  );
}
