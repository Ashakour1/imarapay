"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Alert, Button, Field, Input, Modal } from "@/components/ui";

/**
 * Confirmation for destructive or money-moving actions.
 * `typeToConfirm` makes the user type a word (e.g. the merchant's name); `reasonLabel` asks for a reason.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = true,
  typeToConfirm,
  reasonLabel,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  typeToConfirm?: string;
  reasonLabel?: string;
  onClose: () => void;
  onConfirm: (input: { reason: string; typed: string }) => Promise<void>;
}) {
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = (!typeToConfirm || typed.trim().toLowerCase() === typeToConfirm.toLowerCase()) && (!reasonLabel || reason.trim().length >= 3);

  function close() {
    setTyped("");
    setReason("");
    setError("");
    onClose();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm({ reason: reason.trim(), typed: typed.trim() });
      setTyped("");
      setReason("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={title} onClose={close}>
      <form onSubmit={submit} className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <div className="text-sm text-ink-600">{children}</div>
        {reasonLabel ? <Field label={reasonLabel}>{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={200} />}</Field> : null}
        {typeToConfirm ? (
          <Field label={`Type “${typeToConfirm}” to confirm`}>{(id) => <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}</Field>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant={danger ? "danger" : "primary"} loading={busy} disabled={!ready}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Small "⋯ Edit / Delete" style row actions. */
export function RowActions({ children }: { children: ReactNode }) {
  return <span className="flex shrink-0 items-center gap-1">{children}</span>;
}
