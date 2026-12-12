"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { TransactionDetail } from "@/lib/money";
import { Alert, Spinner } from "@/components/ui";
import { TransactionView } from "@/components/transaction-view";

export default function TransactionPage() {
  const { id } = useParams<{ id: string }>();
  const [t, setT] = useState<TransactionDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<TransactionDetail>(`/transactions/${id}`)
      .then(setT)
      .catch((e) => setError(e.message));
  }, [id]);

  // Watch a pending payment until the customer confirms or it ends.
  const pending = t?.status === "pending";
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => {
      api<TransactionDetail>(`/transactions/${id}`).then(setT).catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [pending, id]);

  if (!t) return error ? <Alert>{error}</Alert> : <Spinner />;

  return (
    <TransactionView
      t={t}
      backHref="/transactions"
      backLabel="Transactions"
      // No onRefund yet: refunds aren't built, so the Refund button stays hidden.
    />
  );
}
