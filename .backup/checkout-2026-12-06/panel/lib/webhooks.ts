export type Endpoint = {
  id: string;
  mode: "test" | "live";
  url: string;
  description: string | null;
  events: string[];
  enabled: boolean;
  created_at: string;
  updated_at: string;
  sent_7d?: number;
  failed_7d?: number;
  retrying?: number;
  secret?: string;
};

export type Delivery = {
  id: string;
  status: "pending" | "succeeded" | "failed";
  attempts: number;
  next_attempt_at: string;
  last_status_code: number | null;
  last_response: string | null;
  last_error: string | null;
  last_duration_ms: number | null;
  delivered_at: string | null;
  created_at: string;
  event_id: string;
  event_type: string;
  event_data: unknown;
};

export const EVENT_LABELS: Record<string, string> = {
  "transaction.succeeded": "A payment succeeded",
  "transaction.failed": "A payment failed",
  "transaction.expired": "A payment expired",
  "refund.succeeded": "A refund was made",
  ping: "Test event",
};
