import { TURNSTILE_SITE_KEY } from "#/config/site.ts";
import type { TurnstileAction } from "#/lib/turnstile/token.ts";
import { useTurnstile } from "#/lib/turnstile/use-turnstile.ts";

// Cloudflare's test secret keys accept only tokens from its test site keys.
const ACTIVE_TURNSTILE_SITE_KEY = import.meta.env.DEV
  ? (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? TURNSTILE_SITE_KEY)
  : TURNSTILE_SITE_KEY;

export const useSiteTurnstile = (action: TurnstileAction) =>
  useTurnstile({ siteKey: ACTIVE_TURNSTILE_SITE_KEY, action });
