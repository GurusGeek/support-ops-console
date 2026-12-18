import { NextResponse } from "next/server";
import { z } from "zod";
import { runSupportAgent } from "@/lib/agent/run-agent";
import { prisma } from "@/lib/db/prisma";

const bodySchema = z.object({
  customerEmail: z.string().email(),
  message: z.string().min(3).max(4000),
  orderIdHint: z.number().int().positive().optional(),
});

export async function POST(req: Request) {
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

  const { customerEmail, message, orderIdHint } = parsed.data;

  const supportRequest = await prisma.supportRequest.create({
    data: {
      customerEmail: customerEmail.toLowerCase(),
      message,
      orderIdHint,
      status: "RECEIVED",
    },
  });

  try {
    const result = await runSupportAgent({
      supportRequestId: supportRequest.id,
      customerEmail: customerEmail.toLowerCase(),
      message,
    });
    return NextResponse.json({ ok: true, request: result });
  } catch (error) {
    const failed = await prisma.supportRequest.findUnique({
      where: { id: supportRequest.id },
      include: { agentRuns: { include: { toolCalls: true } }, escalation: true },
    });
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Agent failed",
        request: failed,
      },
      { status: 500 },
    );
  }
}
