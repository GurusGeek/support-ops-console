import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { prisma } from "@/lib/db/prisma";
import { formatMoney } from "@/lib/format";

export const metadata = { title: "Orders" };

export default async function OrdersPage() {
  const orders = await prisma.order.findMany({
    orderBy: { id: "asc" },
    include: { customer: true, payment: true, refund: true },
  });
  const refundCount = orders.filter((order) => order.refund).length;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Ledger"
        title="Orders"
        lede={`${refundCount} refund ${refundCount === 1 ? "row" : "rows"} on file. A second refund for the same order cannot be inserted.`}
      />

      <div className="overflow-x-auto rounded-lg border border-line bg-panel">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Orders, payments, and refunds</caption>
          <thead className="border-b border-line text-xs font-semibold text-muted">
            <tr>
              <th scope="col" className="px-4 py-3">Order</th>
              <th scope="col" className="px-4 py-3">Customer</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Paid</th>
              <th scope="col" className="px-4 py-3">Refund</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">
                  <Link href={`/orders/${order.id}`} className="font-medium underline">
                    {order.id}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <p>{order.customer.name}</p>
                  <p className="font-mono text-[11px] text-muted">{order.customer.email}</p>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={order.status} />
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {order.payment ? formatMoney(order.payment.amountCents) : "—"}
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {order.refund ? formatMoney(order.refund.amountCents) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
