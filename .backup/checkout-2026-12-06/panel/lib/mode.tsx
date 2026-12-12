"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Mode = "test" | "live";
const KEY = "imarapay_mode";
const ModeContext = createContext<{ mode: Mode; setMode: (m: Mode) => void } | null>(null);

function initialMode(): Mode {
  try {
    return localStorage.getItem(KEY) === "live" ? "live" : "test";
  } catch {
    return "test";
  }
}

/** Which data the dashboard shows: sandbox (test) or real (live). Remembered per browser. */
export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(initialMode);
  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    try {
      localStorage.setItem(KEY, m);
    } catch {}
  }, []);
  return <ModeContext.Provider value={{ mode, setMode }}>{children}</ModeContext.Provider>;
}

export function useMode() {
  const v = useContext(ModeContext);
  if (!v) throw new Error("useMode must be used inside ModeProvider");
  return v;
}
