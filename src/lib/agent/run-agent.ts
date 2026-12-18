import OpenAI from "openai";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import { prisma } from "@/lib/db/prisma";
import { SYSTEM_PROMPT } from "./system-prompt";
import { buildAgentTools, type AgentToolContext } from "./tools";

const MAX_STEPS = 8;

/**
 * Groq speaks the OpenAI tool-calling protocol, so the same loop runs there.
 * OpenAI remains available when its key is the one that is funded.
 */
function llmClient(): { client: OpenAI; model: string } {
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    return {
      client: new OpenAI({
        apiKey: groqKey,
        baseURL: "https://api.groq.com/openai/v1",
      }),
      model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
    };
  }

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    return {
      client: new OpenAI({ apiKey: openaiKey }),
      model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    };
  }

  throw new Error("Set GROQ_API_KEY or OPENAI_API_KEY.");
}

type ToolName =
  | "lookup_order"
  | "find_orders_by_email"
  | "request_refund"
  | "cancel_order"
  | "escalate_to_human";

const TOOL_SCHEMAS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "lookup_order",
      description:
        "Look up a single order by numeric ID before proposing any action.",
      parameters: {
        type: "object",
        properties: {
          orderId: { type: "integer", description: "Numeric order id" },
        },
        required: ["orderId"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_orders_by_email",
      description: "List recent orders for a customer email.",
      parameters: {
        type: "object",
        properties: {
          email: { type: "string" },
        },
        required: ["email"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "request_refund",
      description:
        "Propose a refund only when the customer asked for a refund. Always escalates; never auto-executes. Do not use this for a cancel or a replacement.",
      parameters: {
        type: "object",
        properties: {
          orderId: { type: "integer" },
          amountCents: { type: "integer" },
          reason: { type: "string" },
          agentReasoning: { type: "string" },
        },
        required: ["orderId", "amountCents", "reason", "agentReasoning"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "cancel_order",
      description:
        "Cancel an unshipped order. Auto-executes only if guardrails pass. If the order has shipped, escalate with actionType CANCEL. Do not turn it into a refund.",
      parameters: {
        type: "object",
        properties: {
          orderId: { type: "integer" },
          reason: { type: "string" },
          agentReasoning: { type: "string" },
        },
        required: ["orderId", "reason", "agentReasoning"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "escalate_to_human",
      description:
        "Escalate a case. Use CANCEL when a cancel cannot auto-run. Use REPLACE for damage or a replacement. Use REFUND only when the customer asked for a refund.",
      parameters: {
        type: "object",
        properties: {
          actionType: {
            type: "string",
            enum: ["REFUND", "CANCEL", "REPLACE"],
          },
          orderId: { type: "integer" },
          amountCents: { type: "integer" },
          reason: { type: "string" },
          agentReasoning: { type: "string" },
        },
        required: ["actionType", "orderId", "reason", "agentReasoning"],
        additionalProperties: false,
      },
    },
  },
];

export async function runSupportAgent(input: {
  supportRequestId: string;
  customerEmail: string;
  message: string;
}) {
  const { client, model } = llmClient();

  const agentRun = await prisma.agentRun.create({
    data: {
      supportRequestId: input.supportRequestId,
      model,
    },
  });

  await prisma.supportRequest.update({
    where: { id: input.supportRequestId },
    data: { status: "AGENT_RUNNING" },
  });

  let sequence = 0;
  const ctx: AgentToolContext = {
    supportRequestId: input.supportRequestId,
    customerEmail: input.customerEmail,
    recordToolCall: async (name, args, result) => {
      sequence += 1;
      await prisma.toolCall.create({
        data: {
          agentRunId: agentRun.id,
          sequence,
          name,
          arguments: args as object,
          result: result as object,
        },
      });
    },
  };

  const tools = buildAgentTools(ctx);

  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Customer email: ${input.customerEmail}\nSupport request:\n${input.message}`,
    },
  ];

  let finalAssistantText = "";

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const completion = await client.chat.completions.create({
        model,
        messages,
        tools: TOOL_SCHEMAS,
        tool_choice: "auto",
        parallel_tool_calls: false,
        temperature: 0.1,
      });

      const choice = completion.choices[0];
      if (!choice) break;

      const assistantMessage = choice.message;
      messages.push(assistantMessage);

      const toolCalls = assistantMessage.tool_calls ?? [];
      if (toolCalls.length === 0) {
        finalAssistantText = assistantMessage.content ?? "";
        break;
      }

      for (const call of toolCalls) {
        if (call.type !== "function") continue;
        const name = call.function.name as ToolName;
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(call.function.arguments || "{}");
        } catch {
          parsedArgs = {};
        }

        const impl = tools[name];
        let resultText: string;
        if (!impl) {
          resultText = JSON.stringify({
            ok: false,
            code: "UNKNOWN_TOOL",
            error: `Unknown tool ${name}`,
          });
          await ctx.recordToolCall(name, parsedArgs, JSON.parse(resultText));
        } else {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          resultText = await impl.execute(parsedArgs as any);
        }

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: resultText,
        });
      }

      // Terminal outcomes: stop looping early when request left agent-running.
      const current = await prisma.supportRequest.findUnique({
        where: { id: input.supportRequestId },
      });
      if (
        current &&
        ["AUTO_EXECUTED", "ESCALATED", "APPROVED", "REJECTED", "FAILED"].includes(
          current.status,
        )
      ) {
        finalAssistantText =
          assistantMessage.content ??
          current.outcome ??
          "Completed via tool outcome.";
        break;
      }
    }

    const finished = await prisma.supportRequest.findUnique({
      where: { id: input.supportRequestId },
    });

    // If the model finished without a tool-driven status change, mark failed safely.
    if (finished?.status === "AGENT_RUNNING" || finished?.status === "RECEIVED") {
      await prisma.supportRequest.update({
        where: { id: input.supportRequestId },
        data: {
          status: "FAILED",
          outcome:
            finalAssistantText ||
            "Agent ended without a safe executable or escalation outcome.",
        },
      });
    }

    await prisma.agentRun.update({
      where: { id: agentRun.id },
      data: {
        finishedAt: new Date(),
        reasoning: finalAssistantText || finished?.outcome,
        finalOutcome: (await prisma.supportRequest.findUnique({
          where: { id: input.supportRequestId },
        }))?.outcome,
      },
    });

    return prisma.supportRequest.findUniqueOrThrow({
      where: { id: input.supportRequestId },
      include: {
        agentRuns: {
          include: { toolCalls: { orderBy: { sequence: "asc" } } },
          orderBy: { startedAt: "desc" },
        },
        escalation: true,
      },
    });
  } catch (error) {
    await prisma.agentRun.update({
      where: { id: agentRun.id },
      data: {
        finishedAt: new Date(),
        finalOutcome: error instanceof Error ? error.message : "Agent failed",
      },
    });
    await prisma.supportRequest.update({
      where: { id: input.supportRequestId },
      data: {
        status: "FAILED",
        outcome: error instanceof Error ? error.message : "Agent failed",
      },
    });
    throw error;
  }
}
