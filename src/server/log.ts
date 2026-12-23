/** Structured failure events logged by the Worker. */
export type ServerLogEvent =
  | "client_error"
  | "contact_binding_missing"
  | "contact_delivery_failed"
  | "waitlist_binding_missing"
  | "waitlist_join_failed"
  | "waitlist_lookup_failed"
  | "turnstile_binding_missing"
  | "turnstile_verification_failed"
  | "unverified_submission_refused"
  | "daily_counter_binding_missing"
  | "daily_counter_failed"
  | "rate_limit_binding_missing"
  | "rate_limit_failed"
  | "edge_cache_read_failed"
  | "edge_cache_store_failed"
  | "github_binding_missing"
  | "github_contributions_failed";

export type MissingBindingEvent = Extract<ServerLogEvent, `${string}_binding_missing`>;

export function logServerEvent(event: ServerLogEvent, fields: Record<string, unknown>) {
  console.error({ event, ...fields });
}
