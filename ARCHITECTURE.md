# Support Ops Console — Architecture

## Agent Boundary

The product rule is absolute: **an incorrect refund or cancellation is worse than over-escalating**. The reviewer decides. The agent proposes actions, and it may auto-execute only a narrow set of them.

### Autonomous (agent may execute)

- **Read tools only:** `lookup_order`, `find_orders_by_email`
- **Cancel unshipped orders** via `cancel_order` when status is `PENDING` or `PROCESSING`, `shippedAt` is null, and ownership matches

### Requires human approval

- **All refunds** — `request_refund` never mutates payments; it only creates an `Escalation`
- **Replacements / damaged goods** — `escalate_to_human` with `REPLACE`
- **Ambiguous or ownership-risk cases** — escalate rather than act
- **Any cancel the agent is unsure about** — escalate with `CANCEL` instead of auto-running

### Enforcement in code (not prompts)

| Rule | Code |
| --- | --- |
| Refund amount ≤ payment | `assertRefundAllowed` in `src/lib/guardrails/refund.ts` |
| No double refund | Same guardrail + `Refund.orderId @unique` + `SELECT … FOR UPDATE` in `executeRefund` |
| No cancel after ship | `assertCancelAllowed` in `src/lib/guardrails/cancel.ts` |
| Ownership | `assertOrderOwnership` inside `executeRefund` and `executeCancel`, including the approval path |
| Refund never auto-executes | `request_refund` tool only calls `createEscalation` |
| Approval executes once | `Escalation` optimistic lock (`status=PENDING` AND `version`) in `approveEscalation` |

Prompts describe policy for the model. Approval calls `executeRefund` and `executeCancel`, which always run ownership, amount, and shipment checks. A reviewer cannot bypass them, and the Approve button stays disabled when the case already shows a blocking risk.

## Tool Design

Tools are function-calling schemas with TypeScript executors in `src/lib/agent/tools.ts`. The loop in `src/lib/agent/run-agent.ts` lets the model choose tools up to `MAX_STEPS`; the sequence is **not hardcoded**. The deployed model is Groq `openai/gpt-oss-120b` via the OpenAI-compatible API. OpenAI is only used when `GROQ_API_KEY` is absent.

Design choices:

1. **Narrow write surface** — writes go through `executeRefund` / `executeCancel` / `createEscalation` only.
2. **Structured failures** — tools return `{ ok: false, code, error }` so the model can recover (e.g. escalate after `ALREADY_SHIPPED`) without hallucinating success.
3. **Trace every call** — each invocation persists `ToolCall(arguments, result, sequence)` on the `AgentRun`.
4. **Data exposure** — order payloads are serialized DTOs (no internal PKs beyond order id, no payment processor tokens). Enough for a reviewer; not a raw DB dump.

Why not let the agent call SQL or a generic CRUD API? Because the assessment’s failure modes (hallucinated IDs, over-refunds, cross-customer orders) need a **typed, validated boundary**.

## Failure Handling

| Failure | Behavior |
| --- | --- |
| Hallucinated order ID | `lookup_order` → `ORDER_NOT_FOUND`; agent should stop or escalate with honest reasoning; no mutation |
| Refund > payment | `AMOUNT_EXCEEDS_PAYMENT` from guardrails; no escalation with invalid amount if `request_refund` is used (pre-check fails) |
| Someone else’s order | `OWNERSHIP_MISMATCH`; agent instructed to escalate, not retry as another user |
| Already refunded | Guardrail + unique constraint; concurrent second refund → `ConcurrencyError` |
| Cancel after ship | `ALREADY_SHIPPED`. A cancel request is escalated as CANCEL, and Approve stays blocked. The code refuses to rewrite it into a refund (`assertRefundMatchesRequest`). |
| Concurrent approvals | Second `approve` gets HTTP 409; UI refreshes to show resolved state |

## Build vs Buy (production)

| Concern | This assessment | Production |
| --- | --- | --- |
| Agent loop | Hand-rolled OpenAI tool loop | Prefer **Vercel AI SDK** / **OpenAI Agents SDK** or **Temporal** for durable steps |
| Queue | Synchronous request → agent in API route | **SQS / BullMQ / Temporal** so HTTP isn’t tied to LLM latency |
| DB | PostgreSQL + Prisma | Same; add read replicas, PgBouncer |
| Guardrails | In-process TypeScript | Keep in-process **and** add policy engine / OPA for multi-service enforcement |
| Observability | DB traces | **OpenTelemetry**, Langfuse/Braintrust for LLM traces, Sentry |
| Auth | None (demo console) | SSO + RBAC for reviewers; audit who approved |
| Secrets | `.env` | Cloud secret manager |
| Infra | Docker Compose + single Next.js app | ECS/Fly/Kubernetes or Vercel + Neon/RDS |

We did not build a queue or an agent framework for an 8-hour assessment. We did keep money movement and concurrency in testable TypeScript and Postgres constraints.

## Design Decisions

### 1. Escalations for all refunds; auto-cancel only for unshipped

- **Alternatives:** (a) auto-refund below a dollar threshold; (b) escalate everything including cancels.
- **Rejected (a)** — threshold policies drift and are easy to get wrong under partial shipments; conflicts with “incorrect refund is worse.”
- **Rejected pure (b)** — a clearly allowed unshipped cancel does little harm, and it shows a real auto-execute path without weakening refund safety.
- **Chose** a hybrid that matches the product rule above.

### 2. Database constraints + row locks, not “check-then-act” in the LLM layer

- **Alternatives:** in-memory mutex; “only one agent job at a time”; rely on prompt “don’t double refund.”
- **Rejected** — reviewers send concurrent requests on purpose; prompts and process-local locks fail across instances.
- **Chose** `Refund.orderId` uniqueness, `SELECT FOR UPDATE`, and escalation `updateMany` with version/status predicates.

### 3. Single Next.js app (API + UI) over a split service

- **Alternatives:** Nest/Fastify API + separate React SPA; Python agent service.
- **Rejected for this scope** — a second service adds another deploy, plus CORS and auth wiring, and does not improve the evaluation criteria.
- **Chose** TypeScript end-to-end in Next.js App Router so one URL serves the console, the agent, and the guardrails. Domain logic stays under `src/lib/`.
