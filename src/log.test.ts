import { describe, expect, it } from "vitest";
import { SessionLog } from "./log";
import { initialState, transition } from "./machine";
import { iteration2 as scenario } from "./scenario";

describe("SessionLog", () => {
  const meta = { pid: "P3", scenario: "iter2", version: "test", userAgent: "vitest" };

  it("records time since start, source, payload and screen change", () => {
    let clock = 1_000;
    const log = new SessionLog(meta, () => clock);
    const event = { type: "SELECT_WORKOUT", workoutId: "chest-triceps" } as const;
    clock = 1_250;
    log.record("user", event, initialState, transition(scenario, initialState, event));

    const [entry] = log.toJSON().entries;
    expect(entry).toMatchObject({
      t: 250,
      source: "user",
      event: "SELECT_WORKOUT",
      payload: { workoutId: "chest-triceps" },
      from: "home",
      to: "readiness",
    });
  });

  it("omits an empty payload and keeps only the participant code as identity", () => {
    const log = new SessionLog(meta, () => 0);
    log.record("system", { type: "DISMISS_TOAST" }, initialState, initialState);
    const data = log.toJSON();
    expect(data.entries[0]).not.toHaveProperty("payload");
    expect(Object.keys(data.meta).sort()).toEqual(["pid", "scenario", "userAgent", "version"]);
  });

  it("restores entries after a reload", () => {
    const log = new SessionLog(meta, () => 0);
    log.record("user", { type: "WAKE" }, initialState, initialState);
    const restored = new SessionLog(meta, () => 0, log.toJSON());
    expect(restored.size).toBe(1);
  });
});
