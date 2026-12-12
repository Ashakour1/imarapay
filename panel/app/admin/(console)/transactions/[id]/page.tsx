"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { can, useAdmin } from "@/lib/admin";
import { ConfirmDialog } from "@/components/admin/confirm";
import { Button } from "@/components/ui";
import type { TransactionDetail } from "@/lib/money";
import { Alert, Spinner } from "@/components/ui";
import { TransactionView } from "@/components/transaction-view";

export default function AdminTransactionPage() {
  const { id } = useParams<{ id: string }>();
  const [t, setT] = useState<TransactionDetail | null>(null);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState("");
  const { me } = useAdmin();
  const finance = can(me.role, "finance");

  useEffect(() => {
    adminApi<TransactionDetail>(`/transactions/${id}`)
      .then(setT)
      .catch((e) => setError(e.message));
  }, [id]);

  if (!t) return error ? <Alert>{error}</Alert> : <Spinner />;
  const reload = async () => setT(await adminApi<TransactionDetail>(`/transactions/${id}`));
  const pending = t.status === "pending" || t.status === "created";

  return (
    <>
      {notice ? (
        <div className="mb-4">
          <Alert tone="green">{notice}</Alert>
        </div>
      ) : null}
      {finance && pending ? (
        <div className="mb-4 flex justify-end">
          <Button variant="danger" onClick={() => setCancelling(true)}>
            Cancel payment
          </Button>
        </div>
      ) : null}
      <TransactionView
        t={t}
        backHref="/admin/transactions"
        backLabel="All transactions"
        merchantHref={`/admin/merchants/${t.merchant.id}`}
        refundNeedsReason
        onRefund={
          finance
            ? async (amount, reason) => {
                const r = await adminApi<{ status: string; failureMessage: string | null }>(`/transactions/${id}/refunds`, { method: "POST", body: { amount, reason } });
                if (r.status === "failed") throw new Error(r.failureMessage ?? "The refund failed");
                setNotice(r.status === "pending_approval" ? "Refund asked for. It's above the limit, so another staff member must approve it in Approvals." : "Refunded.");
                await reload();
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={cancelling}
        title="Cancel this payment?"
        confirmLabel="Cancel payment"
        reasonLabel="Reason (shown to the merchant)"
        onClose={() => setCancelling(false)}
        onConfirm={async ({ reason }) => {
          await adminApi(`/transactions/${id}/cancel`, { method: "POST", body: { reason } });
          setCancelling(false);
          await reload();
        }}
      >
        The customer hasn&apos;t confirmed yet, so no money has moved. The payment is marked failed and can&apos;t be resumed. Payments are never deleted.
      </ConfirmDialog>
    </>
  );
}
