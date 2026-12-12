/** Where the business dashboard and the API live. Set in .env.local / your host's environment. */
export const PANEL_URL = process.env.NEXT_PUBLIC_PANEL_URL ?? "http://localhost:3000";
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL ?? "http://localhost:3002";

export const SIGN_UP_URL = `${PANEL_URL}/register`;
export const SIGN_IN_URL = `${PANEL_URL}/login`;

/** Sign-up link with fields pre-filled on the dashboard's registration form. */
export function signUpUrl(prefill: { email?: string; business?: string; country?: string } = {}) {
  const params = new URLSearchParams();
  if (prefill.email) params.set("email", prefill.email);
  if (prefill.business) params.set("business", prefill.business);
  if (prefill.country) params.set("country", prefill.country);
  const qs = params.toString();
  return qs ? `${SIGN_UP_URL}?${qs}` : SIGN_UP_URL;
}
