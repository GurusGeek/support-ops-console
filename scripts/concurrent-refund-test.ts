/**
 * Fires two concurrent refunds against the same order.
 * Expected: exactly one succeeds; the other fails safely.
 *
 * Usage:
 *   npx tsx scripts/concurrent-refund-test.ts [orderId]
 */
import { executeRefund, isSafeError } from "../src/lib/services/mutations";
import { prisma } from "../src/lib/db/prisma";

async function main() {
  const orderId = Number(process.argv[2] ?? 1047);
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { customer: true, payment: true, refund: true },
  });

  if (!order?.payment) {
    throw new Error(`Order ${orderId} missing or has no payment`);
  }
  if (order.refund) {
    throw new Error(`Order ${orderId} already refunded — re-seed first`);
  }

  const email = order.customer.email;
  const amount = order.payment.amountCents;

  const [a, b] = await Promise.allSettled([
    executeRefund({
      orderId,
      amountCents: amount,
      reason: "concurrent-test-a",
      requesterEmail: email,
    }),
    executeRefund({
      orderId,
      amountCents: amount,
      reason: "concurrent-test-b",
      requesterEmail: email,
    }),
  ]);

  const refunds = await prisma.refund.findMany({ where: { orderId } });

  console.log("Result A:", a.status, a.status === "rejected" ? String(a.reason) : "ok");
  console.log("Result B:", b.status, b.status === "rejected" ? String(b.reason) : "ok");
  console.log("Refunds for order:", refunds.length);
  console.log(refunds);

  const successes = [a, b].filter((r) => r.status === "fulfilled").length;
  const failures = [a, b].filter((r) => r.status === "rejected").length;

  if (successes !== 1 || failures !== 1 || refunds.length !== 1) {
    console.error("FAIL: expected exactly one success and one refund row");
    process.exit(1);
  }

  const rejected = [a, b].find((r) => r.status === "rejected");
  if (rejected && rejected.status === "rejected" && !isSafeError(rejected.reason)) {
    console.warn("Warning: failure was not a typed concurrency/guardrail error");
  }

  console.log("PASS: concurrent refund protection holds");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
