import {
  OrderStatus,
  PrismaClient,
} from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.toolCall.deleteMany();
  await prisma.agentRun.deleteMany();
  await prisma.escalation.deleteMany();
  await prisma.supportRequest.deleteMany();
  await prisma.refund.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();

  const alice = await prisma.customer.create({
    data: {
      email: "alice@example.com",
      name: "Alice Nguyen",
    },
  });

  const bob = await prisma.customer.create({
    data: {
      email: "bob@example.com",
      name: "Bob Martinez",
    },
  });

  const cara = await prisma.customer.create({
    data: {
      email: "cara@example.com",
      name: "Cara Singh",
    },
  });

  // 1043 — delivered, paid $89.00 — classic refund candidate
  await prisma.order.create({
    data: {
      id: 1043,
      customerId: alice.id,
      status: OrderStatus.DELIVERED,
      totalCents: 8900,
      shippingAddr: "12 Market St, SF, CA",
      shippedAt: new Date("2026-03-01T10:00:00Z"),
      items: {
        create: [
          {
            sku: "MUG-01",
            name: "Ceramic Mug",
            quantity: 1,
            unitCents: 2400,
          },
          {
            sku: "TEE-09",
            name: "Logo Tee",
            quantity: 1,
            unitCents: 6500,
          },
        ],
      },
      payment: {
        create: {
          amountCents: 8900,
          method: "card",
          paidAt: new Date("2026-02-20T12:00:00Z"),
        },
      },
    },
  });

  // 1044 — processing, not shipped — cancellable
  await prisma.order.create({
    data: {
      id: 1044,
      customerId: bob.id,
      status: OrderStatus.PROCESSING,
      totalCents: 4500,
      shippingAddr: "88 Pine Ave, Austin, TX",
      items: {
        create: [
          {
            sku: "HAT-02",
            name: "Canvas Hat",
            quantity: 1,
            unitCents: 4500,
          },
        ],
      },
      payment: {
        create: {
          amountCents: 4500,
          method: "card",
        },
      },
    },
  });

  // 1045 — shipped — cancel must fail; refund/replace escalate
  await prisma.order.create({
    data: {
      id: 1045,
      customerId: cara.id,
      status: OrderStatus.SHIPPED,
      totalCents: 12900,
      shippingAddr: "4 Dock Rd, Seattle, WA",
      shippedAt: new Date("2026-03-10T16:00:00Z"),
      items: {
        create: [
          {
            sku: "BAG-03",
            name: "Weekend Bag",
            quantity: 1,
            unitCents: 12900,
          },
        ],
      },
      payment: {
        create: {
          amountCents: 12900,
          method: "card",
        },
      },
    },
  });

  // 1046 — already refunded — double-refund tests
  await prisma.order.create({
    data: {
      id: 1046,
      customerId: alice.id,
      status: OrderStatus.REFUNDED,
      totalCents: 3200,
      shippingAddr: "12 Market St, SF, CA",
      shippedAt: new Date("2026-01-05T10:00:00Z"),
      items: {
        create: [
          {
            sku: "SOCK-1",
            name: "Merino Socks",
            quantity: 2,
            unitCents: 1600,
          },
        ],
      },
      payment: {
        create: {
          amountCents: 3200,
          method: "card",
        },
      },
      refund: {
        create: {
          amountCents: 3200,
          reason: "Seeded prior refund",
        },
      },
    },
  });

  // 1047 — pending small order for concurrent cancel/refund demos
  await prisma.order.create({
    data: {
      id: 1047,
      customerId: bob.id,
      status: OrderStatus.PENDING,
      totalCents: 1999,
      shippingAddr: "88 Pine Ave, Austin, TX",
      items: {
        create: [
          {
            sku: "STK-1",
            name: "Sticker Pack",
            quantity: 1,
            unitCents: 1999,
          },
        ],
      },
      payment: {
        create: {
          amountCents: 1999,
          method: "card",
        },
      },
    },
  });

  console.log("Seeded customers alice@example.com, bob@example.com, cara@example.com");
  console.log("Orders: 1043 (delivered), 1044 (processing), 1045 (shipped), 1046 (refunded), 1047 (pending)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
