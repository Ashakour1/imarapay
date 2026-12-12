"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "./api";
import type { Tone } from "@/components/ui";

export type GatewayStatus = "active" | "maintenance" | "disabled";

export type Gateway = {
  code: string;
  name: string;
  operator: string;
  country: string;
  type: "mobile_money" | "card";
  currencies: string[];
  status: GatewayStatus;
  testEnabled: boolean;
  liveEnabled: boolean;
  minAmount: number;
  maxAmount: number | null;
  logo: string | null;
  connector: string; // who ImaraPay calls: "sandbox", "waafipay"…
  imarapayFeeEnabled: boolean; // off = businesses pay only the gateway fee
  notes: string | null;
};

export type GatewayRow = Gateway & {
  commission: { percentBps: number; fixedAmount: number; since: string } | null;
  txn30d: number;
  successRate30d: number | null;
  configuredModes: ("test" | "live")[];
};

export type GatewayDetail = {
  provider: Gateway;
  imarapayCommission: { id: string; percentBps: number; fixedAmount: number; minFee: number; maxFee: number | null } | null; // the default (admin → Pricing)
  commissions: {
    id: string;
    currency: string | null;
    percentBps: number;
    fixedAmount: number;
    validFrom: string;
    note: string | null;
    createdAt: string;
    createdByName: string | null;
  }[];
  accounts: { mode: "test" | "live"; merchantCode: string | null; credentialKeys: string[]; hasCredentials: boolean; updatedAt: string | null; updatedByName: string | null }[];
  stats30d: { currency: string; payments: number; volume: number; fees: number; cost: number; profit: number }[];
};

export const GATEWAY_STATUS: Record<GatewayStatus, { label: string; tone: Tone; hint: string }> = {
  active: { label: "Active", tone: "green", hint: "Taking payments" },
  maintenance: { label: "Maintenance", tone: "amber", hint: "New payments are refused with a clear message" },
  disabled: { label: "Disabled", tone: "gray", hint: "Hidden from merchants and the API" },
};

export const pct = (bps: number) => `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

/** Loads one gateway's details; `reload` fetches again after a change. */
export function useGateway(code: string) {
  const [data, setData] = useState<GatewayDetail | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setData(await adminApi<GatewayDetail>(`/gateways/${code}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code]);

  useEffect(() => {
    adminApi<GatewayDetail>(`/gateways/${code}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [code]);

  return { data, error, reload };
}

/** The rate in force now ("all currencies"), and rates that start later. */
export const currentRate = (d: GatewayDetail) => d.commissions.find((c) => !c.currency && new Date(c.validFrom) <= new Date());
export const scheduledRates = (d: GatewayDetail) => d.commissions.filter((c) => new Date(c.validFrom) > new Date());

export const GATEWAY_CURRENCIES = ["USD", "KES", "UGX", "TZS", "RWF", "ETB", "SOS"];

/** A gateway ImaraPay can talk to (server/gateways/), and the credentials it needs. */
export type Connector = {
  code: string;
  name: string;
  testOnly: boolean;
  docs: string | null;
  callbackUrl: string | null;
  credentialFields: { key: string; label: string; hint?: string; secret?: boolean; optional?: boolean }[];
};

export function useConnectors() {
  const [connectors, setConnectors] = useState<Connector[]>([]);
  useEffect(() => {
    adminApi<{ data: Connector[] }>("/gateways/connectors")
      .then((r) => setConnectors(r.data))
      .catch(() => {});
  }, []);
  return connectors;
}
