"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "./api";
import type { AdminMerchantRow } from "./admin";
import type { DocType, Role } from "./types";

// What GET /admin/merchants/:id returns, shared by the merchant page and its form pages.

export type MerchantDoc = {
  id: string;
  type: DocType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  status: "pending" | "approved" | "rejected";
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  createdAt: string;
};

export type MerchantUser = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  status: "active" | "suspended" | "deleted";
  lastLoginAt: string | null;
  createdAt: string;
  invitePending: boolean;
};

export type MerchantPayout = {
  id: string;
  type: "bank" | "mobile_wallet";
  currency: string;
  accountName: string;
  bankName: string | null;
  accountLast4: string;
  walletProvider: string | null;
  isDefault: boolean;
  verifiedAt: string | null;
  verifiedByName: string | null;
};

export type MerchantKey = { id: string; name: string; mode: "test" | "live"; prefix: string; lastUsedAt: string | null; revokedAt: string | null; createdAt: string };

export type MerchantOwnerDetail = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  idType: "national_id" | "passport" | null;
  idNumber: string | null;
  idFileName: string | null;
  createdAt: string;
};

export type MerchantDetail = {
  owner: MerchantOwnerDetail | null;
  merchant: AdminMerchantRow & {
    registrationNo: string | null;
    website: string | null;
    kybNote: string | null;
    kybReviewedAt: string | null;
    tierCode: string;
    tierName: string | null;
    integrations: string[]; // integration options ImaraPay gave it
  };
  requiredDocuments: DocType[];
  users: MerchantUser[];
  apiKeys: MerchantKey[];
  documents: MerchantDoc[];
  payoutAccounts: MerchantPayout[];
};

/** Loads one merchant; `reload` fetches it again after a change. */
export function useMerchant(id: string) {
  const [data, setData] = useState<MerchantDetail | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setData(await adminApi<MerchantDetail>(`/merchants/${id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    adminApi<MerchantDetail>(`/merchants/${id}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [id]);

  return { data, error, reload };
}

/** Which required documents aren't approved yet. */
export function missingApprovals(d: MerchantDetail) {
  const approved = new Set(d.documents.filter((x) => x.status === "approved").map((x) => x.type));
  return d.requiredDocuments.filter((t) => !approved.has(t));
}

export const merchantName = (m: MerchantDetail["merchant"]) => m.tradingName || m.legalName;
