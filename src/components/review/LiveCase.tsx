"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Keeps a second reviewer's screen honest if the other session decides first. */
export function LiveCase({
  escalationId,
  status,
}: {
  escalationId: string;
  status: string;
}) {
  const router = useRouter();

  useEffect(() => {
    if (status !== "PENDING") return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/escalations/${escalationId}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (data.escalation?.status && data.escalation.status !== "PENDING") {
          router.refresh();
        }
      } catch {
        // The next tick retries.
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [escalationId, router, status]);

  return null;
}
