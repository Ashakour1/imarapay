/** Where the business dashboard, the API, and the docs live.
 *  A production build uses the public sites. Local dev stays on localhost.
 *  Set NEXT_PUBLIC_PANEL_URL, NEXT_PUBLIC_API_URL, or NEXT_PUBLIC_DOCS_URL to override. */
const live = process.env.NODE_ENV === "production";
export const PANEL_URL = process.env.NEXT_PUBLIC_PANEL_URL ?? (live ? "https://app.getimarapay.com" : "http://localhost:3000");
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? (live ? "https://api.getimarapay.com" : "http://localhost:4000");
export const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL ?? (live ? "https://docs.getimarapay.com" : "http://localhost:3002");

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
