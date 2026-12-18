import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { ConsoleShell } from "@/components/shell/ConsoleShell";
import "./globals.css";

const sans = IBM_Plex_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Every screen reads live queue state. A static build would freeze those numbers
// and fail when the database is not reachable from the build machine.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Support operations",
    template: "%s · Support operations",
  },
  description: "Human review console for refunds, cancellations, and replacements",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full`}>
      <body className="min-h-full antialiased">
        <ConsoleShell>{children}</ConsoleShell>
      </body>
    </html>
  );
}
