/** Form a Turnstile token was issued for. Each form counts its unverified submissions separately. */
export type TurnstileAction = "contact" | "waitlist";

export const TURNSTILE_TOKEN_HEADER = "x-turnstile-token";

export const turnstileTokenHeaders = (token: string | null): Record<string, string> =>
  token === null ? {} : { [TURNSTILE_TOKEN_HEADER]: token };
