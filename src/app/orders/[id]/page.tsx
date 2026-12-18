import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderFacts } from "@/components/orders/OrderFacts";
import { prisma } from "@/lib/db/prisma";
import { serializeOrder } from "@/lib/services/orders";
import { asOrderSnapshot } from "@/lib/review-model";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId)) notFound();

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { customer: true, items: true, payment: true, refund: true },
  });
  if (!order) notFound();

  const snapshot = asOrderSnapshot(serializeOrder(order));
  const related = await prisma.supportRequest.findMany({
    where: {
      OR: [{ orderIdHint: orderId }, { message: { contains: String(orderId) } }],
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return (
    <div className="space-y-6">
      <Link href="/orders" className="text-xs text-muted underline">
        All orders
      </Link>
      <section className="panel">
        {snapshot ? <OrderFacts order={snapshot} titleAs="h1" /> : null}
      </section>
      <section className="panel">
        <h2 className="section-title">Related cases</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {related.length === 0 ? (
            <li className="text-muted">No support cases mention this order yet.</li>
          ) : (
            related.map((request) => (
              <li key={request.id}>
                <Link href={`/requests/${request.id}`} className="underline">
                  {request.message}
                </Link>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
