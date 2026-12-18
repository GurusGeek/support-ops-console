"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Intake" },
  { href: "/queue", label: "Queue" },
  { href: "/escalations", label: "Review" },
  { href: "/orders", label: "Orders" },
];

export function Sidebar({
  pendingReviews,
  openCases,
}: {
  pendingReviews: number;
  openCases: number;
}) {
  const pathname = usePathname();

  return (
    <aside className="border-b border-white/10 bg-sidebar text-stone-100 md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:overflow-y-auto md:border-b-0">
      <div className="flex items-center justify-between gap-4 px-4 py-3 md:block md:border-b md:border-white/10 md:px-5 md:py-5">
        <Link href="/" className="block rounded-sm">
          <span className="block text-sm font-semibold tracking-tight md:text-base">
            Support operations
          </span>
          <span className="hidden text-xs text-stone-300 md:mt-1 md:block">
            Review before money moves
          </span>
        </Link>
        <p className="text-xs text-stone-300 md:hidden">
          <span className="font-semibold text-white">{pendingReviews}</span> to review
        </p>
      </div>

      <nav
        aria-label="Primary"
        className="flex gap-1 overflow-x-auto px-3 py-2 md:flex-1 md:flex-col md:overflow-visible md:px-3 md:py-4"
      >
        {LINKS.map((link) => {
          const active =
            link.href === "/"
              ? pathname === "/"
              : pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded-md px-3 py-2 text-sm font-medium ${
                active ? "bg-white/15 text-white" : "text-stone-200 hover:bg-white/10"
              }`}
            >
              {link.label}
              {link.href === "/escalations" && pendingReviews > 0 ? (
                <span className="ml-2 rounded bg-white/15 px-1.5 py-0.5 text-xs tabular-nums">
                  {pendingReviews}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <dl className="hidden gap-3 border-t border-white/10 px-5 py-4 text-sm md:grid">
        <div>
          <dt className="text-stone-300">Waiting for review</dt>
          <dd className="text-lg font-semibold tabular-nums text-white">{pendingReviews}</dd>
        </div>
        <div>
          <dt className="text-stone-300">Cases on file</dt>
          <dd className="text-lg font-semibold tabular-nums text-white">{openCases}</dd>
        </div>
      </dl>
    </aside>
  );
}
