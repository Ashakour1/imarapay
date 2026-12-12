"use client";

import { useState } from "react";
import { download } from "@/lib/api";
import { Button } from "./ui";

/** Downloads a CSV export. Opens in Excel, Google Sheets or Numbers (UTF-8, so names in any script work). */
export function ExportButton({ path, label = "Export CSV", onError }: { path: string; label?: string; onError?: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await download(path);
        } catch (e) {
          onError?.((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
      </svg>
      {label}
    </Button>
  );
}
