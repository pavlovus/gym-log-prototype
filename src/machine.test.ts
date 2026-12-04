import { describe, expect, it } from "vitest";
import { describeChange, describeSetChange, suggestStart } from "./domain";
import { type Event, type State, currentSlot, initialState, proposedSet, transition } from "./machine";
import { iteration2 as scenario } from "./scenario";

const run = (events: Event[], from: State = initialState): State =>
  events.reduce((s, e) => transition(scenario, s, e), from);

const startLow: Event[] = [
  { type: "SELECT_WORKOUT", workoutId: "chest-triceps" },
  { type: "CHOOSE_READINESS", readiness: "low" },
  { type: "START_WORKOUT" },
];

describe("task 1: start a workout", () => {
  it("cannot start before readiness is chosen", () => {
    const s = run([{ type: "SELECT_WORKOUT", workoutId: "chest-triceps" }, { type: "START_WORKOUT" }]);
    expect(s.screen).toBe("readiness");
  });

  it("starting puts the phone in the screen-off state with today's plan", () => {
    const s = run(startLow);
    expect(s.screen).toBe("screenOff");
    expect(s.readiness).toBe("low");
    expect(s.slots.map((x) => x.exerciseId)).toEqual([
      "incline-press",
      "incline-db-fly",
      "cable-lateral-raise",
      "triceps-pushdown",
    ]);
  });
});

describe("tasks 2–3: log from the lock screen", () => {
  it("offers last time's value for the same set", () => {
    const s = run([...startLow, { type: "WAKE" }]);
    expect(proposedSet(scenario, s)).toEqual({ weight: 40, reps: 8 });
  });

  it("logs as shown, then a changed set, and moves to the next exercise", () => {
    const s = run([
      ...startLow,
      { type: "WAKE" },
      { type: "LOG_AS_SHOWN" },
      { type: "OPEN_EDIT" },
      { type: "ADJUST", field: "reps", delta: 1 },
      { type: "SAVE_EDIT" },
    ]);
    expect(s.slots[0]?.logged).toEqual([
      { weight: 40, reps: 8 },
      { weight: 40, reps: 9 },
    ]);
    expect(currentSlot(s)?.exerciseId).toBe("incline-db-fly");
  });

  it("weight steps follow the exercise and never go below zero", () => {
    const s = run([...startLow, { type: "WAKE" }, { type: "OPEN_EDIT" }, { type: "ADJUST", field: "weight", delta: 1 }]);
    expect(s.draft?.weight).toBe(42.5);
    const low = run(Array(30).fill({ type: "ADJUST", field: "reps", delta: -1 }), s);
    expect(low.draft?.reps).toBe(0);
  });

  it("reps in reserve are optional and can be cleared", () => {
    const s = run([...startLow, { type: "WAKE" }, { type: "OPEN_EDIT" }, { type: "SET_RIR", rir: 1 }]);
    expect(s.draft?.rir).toBe(1);
    expect(run([{ type: "SET_RIR", rir: null }], s).draft).toEqual({ weight: 40, reps: 8 });
  });

  it("undo removes the last set, also right after an exercise was completed", () => {
    const s = run([...startLow, { type: "WAKE" }, { type: "LOG_AS_SHOWN" }, { type: "LOG_AS_SHOWN" }, { type: "UNDO" }]);
    expect(s.current).toBe(0);
    expect(s.slots[0]?.logged).toHaveLength(1);
  });
});

describe("task 4: switch to an exercise without history", () => {
  const atFly = run([...startLow, { type: "FACILITATOR_JUMP", to: "task4" }]);

  it("the facilitator jump lands on the fly with the press logged", () => {
    expect(atFly.screen).toBe("screenOff");
    expect(currentSlot(atFly)?.exerciseId).toBe("incline-db-fly");
    expect(atFly.slots[0]?.logged).toHaveLength(2);
  });

  it("switching keeps the planned sets and proposes the held-back suggestion on a low-energy day", () => {
    const s = run([{ type: "WAKE" }, { type: "OPEN_SWITCH" }, { type: "SWITCH_TO", exerciseId: "cable-fly" }], atFly);
    expect(currentSlot(s)).toMatchObject({ exerciseId: "cable-fly", plannedSets: 3, logged: [] });
    expect(proposedSet(scenario, s)).toEqual({ weight: 10, reps: 12 });
  });

  it("after the first set of a new exercise, the next set proposes today's previous set", () => {
    const s = run(
      [{ type: "WAKE" }, { type: "OPEN_SWITCH" }, { type: "SWITCH_TO", exerciseId: "cable-fly" }, { type: "LOG_AS_SHOWN" }],
      atFly,
    );
    expect(proposedSet(scenario, s)).toEqual({ weight: 10, reps: 12 });
  });

  it("the second wake shows one message notification", () => {
    expect(run([{ type: "WAKE" }], atFly).notification).toBe(true);
  });
});

describe("task 5: end and review", () => {
  it("ending from the lock screen opens the summary, then history", () => {
    const s = run([
      { type: "FACILITATOR_JUMP", to: "task5" },
      { type: "WAKE" },
      { type: "END_WORKOUT" },
      { type: "OPEN_HISTORY", exerciseId: "incline-press" },
    ]);
    expect(s.screen).toBe("history");
    expect(s.historyExerciseId).toBe("incline-press");
  });
});

describe("guards", () => {
  it("ignores lock-screen actions while a sheet is open", () => {
    const s = run([...startLow, { type: "WAKE" }, { type: "OPEN_SWITCH" }]);
    expect(run([{ type: "LOG_AS_SHOWN" }], s)).toBe(s);
    expect(run([{ type: "UNLOCK" }], s)).toBe(s);
  });
});

describe("suggested start (R5, R7)", () => {
  it("rounds up on a normal day and down on a low-energy day", () => {
    expect(suggestStart(scenario, "cable-fly", "normal")).toMatchObject({ weight: 12.5, reps: 12, heldBack: false });
    expect(suggestStart(scenario, "cable-fly", "low")).toMatchObject({ weight: 10, reps: 12, heldBack: true });
  });

  it("names its source exercise", () => {
    expect(suggestStart(scenario, "cable-fly", "low")?.source.name).toBe("Pec deck fly");
  });

  it("returns nothing when no rule exists", () => {
    expect(suggestStart(scenario, "squat", "normal")).toBeUndefined();
  });
});

describe("progress descriptions (R6)", () => {
  const press = scenario.exercises.find((e) => e.id === "incline-press")!.history;

  it("matches the expected task 5 answers", () => {
    expect(describeChange(press[0]!.sets, press[1]!.sets)).toBe("+2 reps");
    expect(describeChange(press[1]!.sets, press[2]!.sets)).toBe("−1 rep");
    expect(describeChange(press[2]!.sets, [{ weight: 40, reps: 8 }, { weight: 40, reps: 9 }])).toBe("+1 rep");
  });

  it("reports weight and set changes", () => {
    expect(describeChange([{ weight: 40, reps: 8 }], [{ weight: 42.5, reps: 8 }, { weight: 40, reps: 6 }])).toBe(
      "+2.5 kg, +1 set",
    );
    expect(describeSetChange({ weight: 40, reps: 8 }, { weight: 40, reps: 8 })).toBe("same as last time");
    expect(describeSetChange(undefined, { weight: 10, reps: 12 })).toBe("new exercise");
  });
});
