import { expect, test } from "vitest";

import { countingRequest } from "./daily-counter.ts";
import { inProcessDailyCounters } from "./dev-env.ts";

test("in-process daily counters keep a separate count for each name", async () => {
  const counters = inProcessDailyCounters();

  const statusOfNextUse = async (name: string) => (await counters.getByName(name).fetch(countingRequest(1))).status;

  await expect(statusOfNextUse("first")).resolves.toBe(204);
  await expect(statusOfNextUse("first")).resolves.toBe(429);
  await expect(statusOfNextUse("second")).resolves.toBe(204);
});

test("in-process daily counters count concurrent uses one at a time", async () => {
  const counter = inProcessDailyCounters().getByName("name");
  const responses = await Promise.all(Array.from({ length: 3 }, () => counter.fetch(countingRequest(2))));

  expect(responses.map(({ status }) => status)).toEqual([204, 204, 429]);
});
