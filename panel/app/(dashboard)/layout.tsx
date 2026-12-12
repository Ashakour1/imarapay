"use client";

import { SessionProvider } from "@/lib/session";
import { ModeProvider } from "@/lib/mode";
import { Shell } from "@/components/shell";
import { Spinner } from "@/components/ui";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider fallback={<Spinner />}>
      <ModeProvider>
        <Shell>{children}</Shell>
      </ModeProvider>
    </SessionProvider>
  );
}
