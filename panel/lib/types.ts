export type Role = "owner" | "admin" | "developer" | "viewer";
export type BusinessType = "sole_trader" | "company" | "ngo";
export type KybStatus = "not_started" | "submitted" | "approved" | "rejected";

export type Merchant = {
  id: string;
  legal_name: string;
  trading_name: string | null;
  country: string;
  business_type: BusinessType;
  registration_no: string | null;
  website: string | null;
  status: "pending" | "active" | "suspended" | "closed";
  kyb_status: KybStatus;
  kyb_note: string | null;
  tier: "starter" | "business" | "enterprise";
  created_at: string;
};

/** GET /panel/me — from the new server (camelCase). */
export type Me = {
  user: { id: string; fullName: string; email: string; role: Role; emailVerified: boolean };
  merchant: {
    id: string;
    legalName: string;
    tradingName: string | null;
    country: string;
    businessType: BusinessType;
    registrationNo: string | null;
    website: string | null;
    tierName: string;
    status: Merchant["status"];
    kybStatus: KybStatus;
    kybNote: string | null;
    integrations: string[]; // integration options ImaraPay gave it
    createdAt: string;
  };
  /** Admin › Settings › Notices: a message for every business, and maintenance (changes paused). */
  notices: { announcement: string | null; tone: "info" | "warning"; maintenance: boolean; maintenanceMessage: string | null };
  counts: { users: number; documents: number; activeKeys: number; payoutAccounts: number };
};

export type ApiKey = {
  id: string;
  name: string;
  mode: "test" | "live";
  prefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  secret?: string; // only right after creating it
};

export type DocType = "registration_cert" | "director_id" | "proof_of_address" | "tax_cert";

export type KybDocument = {
  id: string;
  type: DocType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: "pending" | "approved" | "rejected";
  reviewNote: string | null;
  createdAt: string;
};

export type PayoutAccount = {
  id: string;
  type: "bank" | "mobile_wallet";
  currency: string;
  accountName: string;
  bankName: string | null;
  accountLast4: string;
  walletProvider: string | null;
  verifiedAt: string | null;
  isDefault: boolean;
  createdAt: string;
};
