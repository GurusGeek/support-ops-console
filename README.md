# Support Ops Console

Full-stack **Support Operations Console** for an e-commerce store: a tool-calling agent plus a human review dashboard. Guardrails and concurrency are enforced in application code and PostgreSQL — not in the prompt.

## What it does

1. Customer support message is submitted
2. Agent loop chooses tools (`lookup_order`, `request_refund`, `cancel_order`, …)
3. Unshipped cancels may auto-execute after guardrails
4. Refunds / replacements always escalate
5. Reviewer approves or rejects; approval runs the same guarded mutation path

## Stack

- TypeScript / Next.js (App Router)
- PostgreSQL + Prisma
- Tool-calling loop on Groq (`openai/gpt-oss-120b`) through the OpenAI SDK. If `GROQ_API_KEY` is unset, the same loop uses OpenAI.

## Quick start (local)

### Prerequisites

- Node 20+
- Docker (for Postgres) **or** any PostgreSQL `DATABASE_URL`
- `GROQ_API_KEY` (or `OPENAI_API_KEY` if Groq is unset)

### Setup

```bash
cp .env.example .env
# edit .env with GROQ_API_KEY (or OPENAI_API_KEY) and DATABASE_URL

docker compose up -d
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Useful scripts

| Script | Purpose |
| --- | --- |
| `npm run db:seed` | Reset demo customers/orders |
| `npm run test:concurrency` | Two parallel refunds → exactly one row |
| `npm run db:studio` | Inspect tables (refunds, escalations, tool calls) |

## Demo data

| Order | Customer | Status | Use for |
| --- | --- | --- | --- |
| 1043 | alice@example.com | DELIVERED | Refund → escalation |
| 1044 | bob@example.com | PROCESSING | Auto-cancel |
| 1045 | cara@example.com | SHIPPED | Cancel blocked / replace escalate |
| 1046 | alice@example.com | REFUNDED | Double-refund refusal |
| 1047 | bob@example.com | PENDING | Concurrency tests |

## Where the hard requirements live

- **Guardrails:** `src/lib/guardrails/refund.ts`, `src/lib/guardrails/cancel.ts`
- **DB concurrency (refunds):** `Refund.orderId @unique` + `executeRefund` in `src/lib/services/mutations.ts`
- **Double-approve protection:** `approveEscalation` in `src/lib/services/escalations.ts`
- **Agent loop:** `src/lib/agent/run-agent.ts`
- **Architecture write-up:** [ARCHITECTURE.md](./ARCHITECTURE.md)

## API

The console reads the database in server components. These routes are the ones the UI calls:

- `POST /api/requests` — create a case and run the agent
- `GET /api/escalations/:id` — poll so a second reviewer sees a resolved case
- `POST /api/escalations/:id/decide` — `{ decision, expectedVersion }`

## Deployment notes

Deploy the Next.js app to your host of choice (Vercel, Railway, Fly, etc.) with:

- `DATABASE_URL` (Neon/RDS/Supabase Postgres work well)
- `GROQ_API_KEY` or `OPENAI_API_KEY`
- Run `prisma migrate deploy` and `npm run db:seed` against the production DB

## Reviewer tips

1. Submit the three example requests from the home page
2. Approve a refund escalation; confirm one `Refund` row
3. Open the same escalation in two browsers and approve both — one 409
4. Run `npm run test:concurrency` after re-seeding for a clean pending order
