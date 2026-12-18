import { NextResponse } from "next/server";
import { z } from "zod";
import { ConcurrencyError, GuardrailError } from "@/lib/guardrails/errors";
import {
  approveEscalation,
  rejectEscalation,
} from "@/lib/services/escalations";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  decision: z.enum(["approve", "reject"]),
  expectedVersion: z.number().int().positive(),
  reviewerNote: z.string().max(2000).optional(),
});

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const escalation =
      parsed.data.decision === "approve"
        ? await approveEscalation({
            escalationId: id,
            expectedVersion: parsed.data.expectedVersion,
            reviewerNote: parsed.data.reviewerNote,
          })
        : await rejectEscalation({
            escalationId: id,
            expectedVersion: parsed.data.expectedVersion,
            reviewerNote: parsed.data.reviewerNote,
          });

    return NextResponse.json({ ok: true, escalation });
  } catch (error) {
    if (error instanceof ConcurrencyError) {
      return NextResponse.json(
        { ok: false, code: error.code, error: error.message },
        { status: 409 },
      );
    }
    if (error instanceof GuardrailError) {
      return NextResponse.json(
        { ok: false, code: error.code, error: error.message },
        { status: 422 },
      );
    }
    console.error(error);
    return NextResponse.json(
      { ok: false, code: "INTERNAL", error: "Decision failed" },
      { status: 500 },
    );
  }
}
