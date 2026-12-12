"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { AuthFrame } from "@/components/auth-frame";
import { Alert, Spinner } from "@/components/ui";

// The link in the "Confirm your email" message lands here.
function VerifyEmail() {
  const token = useSearchParams().get("token") ?? "";
  const [result, setResult] = useState<"ok" | string | null>(token ? null : "This link is missing its code. Open the newest email from ImaraPay.");
  const sent = useRef(false); // a link works once, so send it once (React may run effects twice in development)

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    api("/auth/verify-email", { method: "POST", body: { token } })
      .then(() => setResult("ok"))
      .catch((e) => setResult((e as Error).message));
  }, [token]);

  const ok = result === "ok";
  return (
    <AuthFrame
      title={result === null ? "Confirming your email…" : ok ? "Email confirmed" : "We couldn't confirm it"}
      subtitle={ok ? "Thanks. You can now submit your business for verification." : "Email confirmation"}
      footer={
        <Link href="/overview" className="font-medium text-navy-700 hover:text-navy-900">
          Go to your dashboard
        </Link>
      }
    >
      {result === null ? <Spinner /> : ok ? <Alert tone="green">Your email address is confirmed.</Alert> : <Alert tone="amber">{result} You can send a new link from the banner in your dashboard.</Alert>}
    </AuthFrame>
  );
}

export default function Page() {
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
