import { formatMoney, formatWhen } from "@/lib/format";
import type { OrderSnapshot } from "@/lib/review-model";
import { StatusBadge } from "@/components/StatusBadge";

export function OrderFacts({
  order,
  titleAs = "h3",
}: {
  order: OrderSnapshot;
  titleAs?: "h1" | "h2" | "h3";
}) {
  const Title = titleAs;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Title className={titleAs === "h1" ? "page-title" : "text-lg font-semibold"}>
          Order {order.id}
        </Title>
        <StatusBadge status={order.status} />
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Fact label="Customer" value={`${order.customer.name}`} />
        <Fact label="Email" value={order.customer.email} mono />
        <Fact label="Paid" value={order.payment ? formatMoney(order.payment.amountCents) : "No payment"} />
        <Fact
          label="Refunded"
          value={order.refund ? formatMoney(order.refund.amountCents) : "Not refunded"}
        />
        <Fact label="Shipped" value={order.shippedAt ? formatWhen(order.shippedAt) : "Not shipped"} />
        <Fact label="Ship to" value={order.shippingAddr} />
      </dl>
      <ul className="divide-y divide-line rounded-md border border-line">
        {order.items.map((item) => (
          <li key={item.sku} className="flex items-center justify-between px-3 py-2 text-sm">
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="tabular-nums text-muted">{formatMoney(item.unitCents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className={mono ? "font-mono text-xs" : ""}>{value}</dd>
    </div>
  );
}
