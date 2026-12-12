"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { adminApi, staffClient } from "./api";
import type { Tone } from "@/components/ui";

export type StaffRole = "super_admin" | "compliance" | "finance" | "support";
/** GET /admin/me — from the new server (camelCase). */
export type StaffMe = { id: string; fullName: string; email: string; role: StaffRole };
/** A staff account in the Staff list. */
export type StaffRow = { id: string; fullName: string; email: string; role: StaffRole; lastLoginAt: string | null; status: "active" | "suspended"; createdAt: string };

/** GET /admin/stats — from the new server (camelCase). */
export type AdminStats = {
  awaitingReview: number;
  active: number;
  pending: number;
  suspended: number;
  newThisWeek: number;
  total: number;
  unverifiedPayouts: number;
  oldestSubmission: string | null;
  newMessages: number;
  payoutsWaiting: number;
  approvalsWaiting: number;
  byCountry: { country: string; n: number }[];
};

/** GET /admin/merchants rows — from the new server (camelCase). */
export type AdminMerchantRow = {
  id: string;
  legalName: string;
  tradingName: string | null;
  country: string;
  businessType: "sole_trader" | "company" | "ngo";
  status: "pending" | "active" | "suspended" | "closed";
  kybStatus: "not_started" | "submitted" | "approved" | "rejected";
  createdAt: string;
  updatedAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  documents: number;
};

/** One audit log line — from the new server (camelCase). actorType "user" = ImaraPay staff. */
export type AuditRow = {
  id: number;
  actorType: "merchant_user" | "user" | "api_key" | "system";
  actorName: string | null;
  action: string;
  merchantId: string | null;
  merchantName: string | null;
  target: string | null;
  details: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
};

export const STAFF_ROLES: Record<StaffRole, { label: string; hint: string }> = {
  super_admin: { label: "Super admin", hint: "Everything, including staff accounts" },
  compliance: { label: "Compliance", hint: "Review documents, approve or suspend businesses" },
  finance: { label: "Finance", hint: "Verify payout accounts" },
  support: { label: "Support", hint: "Read-only access to every business" },
};

export const KYB: Record<AdminMerchantRow["kybStatus"], { text: string; tone: Tone }> = {
  not_started: { text: "Not submitted", tone: "gray" },
  submitted: { text: "Awaiting review", tone: "amber" },
  approved: { text: "Verified", tone: "green" },
  rejected: { text: "Rejected", tone: "red" },
};

export const MERCHANT_STATUS: Record<AdminMerchantRow["status"], { text: string; tone: Tone }> = {
  pending: { text: "Pending", tone: "gray" },
  active: { text: "Active", tone: "green" },
  suspended: { text: "Suspended", tone: "red" },
  closed: { text: "Closed", tone: "gray" },
};

const ACTIONS: Record<string, string> = {
  "merchant.registered": "signed up",
  "merchant.approved": "approved the business",
  "merchant.rejected": "rejected the business",
  "merchant.suspended": "suspended the business",
  "merchant.reactivated": "reactivated the business",
  "kyb.submitted": "submitted documents for review",
  "owner_id.uploaded": "uploaded the owner's ID",
  "owner_id.viewed": "viewed the owner's ID",
  "kyb_document.uploaded": "uploaded a document",
  "kyb_document.viewed": "viewed a document",
  "kyb_document.approved": "approved a document",
  "kyb_document.rejected": "rejected a document",
  "api_key.created": "created an API key",
  "api_key.revoked": "revoked an API key",
  "payout_account.verified": "verified a payout account",
  "payout_account.unverified": "removed payout verification",
  "staff.created": "added a staff member",
  "staff.disabled": "disabled a staff member",
  "staff.enabled": "re-enabled a staff member",
  "staff.signed_in": "signed in",
  "merchant.created": "added the business",
  "merchant.updated": "edited the business details",
  "merchant.deleted": "deleted the business",
  "merchant.closed": "closed the business",
  "merchant_user.added": "added a user",
  "merchant_user.updated": "edited a user",
  "merchant_user.deleted": "deleted a user",
  "merchant_user.disabled": "disabled a user",
  "merchant_user.enabled": "enabled a user",
  "merchant_user.signed_out": "signed a user out everywhere",
  "merchant_user.invite_sent": "sent an invitation",
  "merchant_user.reset_sent": "sent a password reset link",
  "auth.password_reset": "reset their password",
  "auth.invite_accepted": "accepted their invitation",
  "payout_account.added": "added a payout account",
  "payout_account.deleted": "deleted a payout account",
  "staff.updated": "edited a staff member",
  "staff.deleted": "deleted a staff member",
  "settings.updated": "changed system settings",
  "settings.test_email": "sent a test email",
  "gateway.created": "added a gateway",
  "gateway.edited": "edited a gateway",
  "gateway.updated": "changed gateway settings",
  "gateway.deleted": "deleted a gateway",
  "gateway.commission_added": "set a new operator commission",
  "gateway.commission_deleted": "deleted a scheduled commission",
  "gateway.credentials_updated": "updated operator credentials",
  "pricing.created": "added a price",
  "pricing.updated": "changed a price",
  "pricing.deleted": "deleted a price",
  "refund.created": "refunded a payment",
  "refund.requested": "asked to refund a payment",
  "refund.approved": "approved a refund",
  "refund.rejected": "rejected a refund",
  "adjustment.applied": "changed a business's balance",
  "adjustment.requested": "asked to change a business's balance",
  "adjustment.approved": "approved a balance change",
  "adjustment.rejected": "rejected a balance change",
  "blocklist.added": "blocked a phone, email or IP",
  "blocklist.removed": "unblocked a phone, email or IP",
  "webhook.created": "added a webhook endpoint",
  "webhook.updated": "changed a webhook endpoint",
  "webhook.deleted": "deleted a webhook endpoint",
  "webhook.secret_rolled": "rolled a webhook secret",
  "payment_link.created": "created a payment link",
  "payment_link.deactivated": "deactivated a payment link",
  "profile.updated": "updated their profile",
  "profile.password_changed": "changed their password",
  "profile.email_changed": "changed their email",
  "payout.requested": "asked for a payout",
  "payout.paid": "marked a payout paid",
  "payout.rejected": "rejected a payout",
  "transaction.cancelled": "cancelled a payment",
  "contact.updated": "updated a website message",
  "contact.deleted": "deleted a website message",
};

export const describeAction = (a: string) => ACTIONS[a] ?? a.replaceAll("_", " ").replace(".", ": ");

export function can(role: StaffRole, area: "compliance" | "finance" | "staff") {
  if (role === "super_admin") return true;
  return area === "staff" ? false : role === area;
}

type AdminValue = { me: StaffMe; stats: AdminStats | null; refreshStats: () => Promise<void>; signOut: () => void };
const AdminContext = createContext<AdminValue | null>(null);

export function AdminProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<StaffMe | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);

  const refreshStats = useCallback(async () => {
    setStats(await adminApi<AdminStats>("/stats"));
  }, []);

  useEffect(() => {
    adminApi<StaffMe>("/me")
      .then(setMe)
      .catch(() => router.replace("/admin/login"));
    adminApi<AdminStats>("/stats")
      .then(setStats)
      .catch(() => {});
    const onOut = () => router.replace("/admin/login");
    window.addEventListener(staffClient.signedOutEvent, onOut);
    return () => window.removeEventListener(staffClient.signedOutEvent, onOut);
  }, [router]);

  const signOut = useCallback(() => {
    staffClient.signOut().finally(() => router.replace("/admin/login"));
  }, [router]);

  if (!me) return <>{fallback}</>;
  return <AdminContext.Provider value={{ me, stats, refreshStats, signOut }}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminValue {
  const v = useContext(AdminContext);
  if (!v) throw new Error("useAdmin must be used inside AdminProvider");
  return v;
}

/** One price on the Pricing page — from the new server (camelCase). */
export type FeeRule = {
  id: string;
  merchantId: string | null;
  merchantName: string | null;
  method: string;
  methodName: string | null;
  currency: string | null;
  percentBps: number;
  fixedAmount: number;
  minFee: number;
  maxFee: number | null;
  note: string | null;
  commissionBps: number | null; // what the operator takes
  updatedAt: string;
};
