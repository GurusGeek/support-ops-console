import { GuardrailError } from "./errors";

const REFUND_REQUEST = /\b(refunds?|refunded|money back|reimburse\w*)\b/i;
const OTHER_REQUEST = /\b(cancel(?:led|lation|ling)?|replace\w*|damaged|damage)\b/i;

/**
 * A cancel or a replacement must not be rewritten into a refund.
 * The customer has to ask for the money back.
 */
export function assertRefundMatchesRequest(message: string): void {
  if (REFUND_REQUEST.test(message)) return;
  if (!OTHER_REQUEST.test(message)) return;
  throw new GuardrailError(
    "REFUND_NOT_REQUESTED",
    "The customer did not ask for a refund. Escalate CANCEL or REPLACE, matching their request. Do not turn it into a refund.",
  );
}
