import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const escalation = await prisma.escalation.findUnique({
    where: { id },
    include: {
      supportRequest: {
        include: {
          agentRuns: {
            orderBy: { startedAt: "desc" },
            take: 1,
            include: { toolCalls: { orderBy: { sequence: "asc" } } },
          },
        },
      },
    },
  });

  if (!escalation) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ escalation });
}
