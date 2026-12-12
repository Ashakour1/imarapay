export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    /** Which fields were wrong, like { "owner.email": ["Enter a valid email"] }. */
    public fields: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; form?: FormData };

/** The readable CSRF cookie set by the API at sign-in. Sent back as a header on every change (double submit). */
function csrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)imp_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Reads the error message from any of the API's error shapes:
 *   { message }                         thrown by a controller
 *   { error: "Invalid input", fields }  Zod validation (shows the first field's message)
 *   { error: { message } }              older endpoints
 */
function errorMessage(data: unknown): string {
  const d = (data ?? {}) as { message?: unknown; error?: unknown; fields?: Record<string, string[] | undefined> };
  const firstField = d.fields ? Object.values(d.fields).find((m) => m?.length)?.[0] : undefined;
  const nested = typeof d.error === "object" && d.error ? (d.error as { message?: unknown }).message : undefined;
  const msg = firstField ?? (typeof d.message === "string" ? d.message : undefined) ?? nested ?? (typeof d.error === "string" ? d.error : undefined);
  return typeof msg === "string" && msg ? msg : "Something went wrong.";
}

/**
 * One client per audience: merchants (/panel) and platform staff (/admin).
 * Sessions live in httpOnly cookies that page scripts can't read, so nothing is kept in localStorage.
 */
function createClient(prefix: string, signedOutEvent: string) {
  async function raw(path: string, { method = "GET", body, form }: Options = {}): Promise<Response> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    const csrf = csrfToken();
    if (method !== "GET" && csrf) headers["x-csrf-token"] = csrf;
    let res: Response;
    try {
      res = await fetch(`${API_URL}${prefix}${path}`, {
        method,
        headers,
        credentials: "include",
        body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      });
    } catch {
      throw new ApiError(0, "network", "Can't reach ImaraPay. Check your connection and try again.");
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && !path.startsWith("/auth/") && path !== "/me") window.dispatchEvent(new Event(signedOutEvent));
      throw new ApiError(res.status, data?.error?.code ?? "error", errorMessage(data), data?.fields ?? {});
    }
    return res;
  }

  async function call<T>(path: string, opts: Options = {}): Promise<T> {
    const res = await raw(path, opts);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  /** Downloads a file (CSV exports) with the session cookie and saves it under the server's file name. */
  async function download(path: string, fallbackName = "export.csv") {
    const res = await raw(path);
    const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function signOut() {
    await call("/auth/logout", { method: "POST" }).catch(() => {});
  }

  return { call, raw, download, signOut, signedOutEvent };
}

export const merchantClient = createClient("/panel", "imarapay:signed-out");
export const staffClient = createClient("/admin", "imarapay:staff-signed-out");

// Merchant panel shorthands (used across the merchant pages).
export const api = merchantClient.call;
export const download = merchantClient.download;
export const SIGNED_OUT_EVENT = merchantClient.signedOutEvent;

export const adminApi = staffClient.call;
export const adminDownload = staffClient.download;
