import { prisma } from "@/lib/db/prisma";
import { Sidebar } from "./Sidebar";

export async function ConsoleShell({ children }: { children: React.ReactNode }) {
  const [pendingReviews, openCases] = await Promise.all([
    prisma.escalation.count({ where: { status: "PENDING" } }),
    prisma.supportRequest.count(),
  ]);

  return (
    <div className="md:flex md:min-h-dvh">
      <Sidebar pendingReviews={pendingReviews} openCases={openCases} />
      <div className="relative min-w-0 flex-1">
        <a href="#content" className="skip-link">
          Skip to content
        </a>
        <main id="content" className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
