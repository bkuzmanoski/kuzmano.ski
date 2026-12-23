import { errorMessageOf } from "#/lib/errors.ts";

import { logServerEvent } from "./log.ts";
import { readBindings } from "./read-bindings.ts";

import type { RateLimitBindingName } from "./bindings.ts";

/**
 * Whether `rateLimitKey` is still within the budget of `bindingName`, per the Workers rate limit binding. Fails open.
 */
export async function isWithinRateLimit(bindingName: RateLimitBindingName, rateLimitKey: string): Promise<boolean> {
  const bindings = await readBindings("rate_limit_binding_missing", [bindingName]);

  if (!bindings) {
    return true;
  }

  try {
    const { success } = await bindings[bindingName].limit({ key: rateLimitKey });
    return success;
  } catch (error) {
    logServerEvent("rate_limit_failed", { binding: bindingName, message: errorMessageOf(error) });
    return true;
  }
}
