import { findExercise, lastTimeForSet, suggestStart } from "./domain";
import type { Readiness, Scenario, SetEntry } from "./types";

/**
 * The prototype is a finite-state machine: every user action is an Event, and `transition` is a
 * pure function from (state, event) to the next state. This keeps the study flow deterministic
 * and lets the tests walk the same tasks the participants do.
 */

export type Screen = "home" | "readiness" | "screenOff" | "lock" | "app" | "summary" | "history";
export type Sheet = "edit" | "switch" | null;

export interface SlotState {
  readonly exerciseId: string;
  readonly plannedSets: number;
  readonly logged: readonly SetEntry[];
}

export interface State {
  readonly screen: Screen;
  readonly sheet: Sheet;
  readonly workoutId: string | null;
  readonly readiness: Readiness | null;
  /** Today's exercises in order; switching replaces the current slot's exercise. */
  readonly slots: readonly SlotState[];
  readonly current: number;
  readonly draft: SetEntry | null;
  readonly toast: string | null;
  readonly wakeCount: number;
  readonly notification: boolean;
  readonly historyExerciseId: string | null;
}

export type FacilitatorJump = "start" | "task2" | "task4" | "task5";

export type Event =
  | { type: "SELECT_WORKOUT"; workoutId: string }
  | { type: "BACK_HOME" }
  | { type: "CHOOSE_READINESS"; readiness: Readiness }
  | { type: "START_WORKOUT" }
  | { type: "WAKE" }
  | { type: "SCREEN_OFF" }
  | { type: "LOG_AS_SHOWN" }
  | { type: "OPEN_EDIT" }
  | { type: "ADJUST"; field: "weight" | "reps"; delta: 1 | -1 }
  | { type: "SET_RIR"; rir: number | null }
  | { type: "SAVE_EDIT" }
  | { type: "OPEN_SWITCH" }
  | { type: "SWITCH_TO"; exerciseId: string }
  | { type: "CLOSE_SHEET" }
  | { type: "UNDO" }
  | { type: "DISMISS_TOAST" }
  | { type: "DISMISS_NOTIFICATION" }
  | { type: "TAP_NOTIFICATION" }
  | { type: "UNLOCK" }
  | { type: "LOCK" }
  | { type: "END_WORKOUT" }
  | { type: "OPEN_HISTORY"; exerciseId: string }
  | { type: "CLOSE_HISTORY" }
  | { type: "FACILITATOR_JUMP"; to: FacilitatorJump };

export const initialState: State = {
  screen: "home",
  sheet: null,
  workoutId: null,
  readiness: null,
  slots: [],
  current: 0,
  draft: null,
  toast: null,
  wakeCount: 0,
  notification: false,
  historyExerciseId: null,
};

// ---------- selectors ----------

export function currentSlot(state: State): SlotState | undefined {
  return state.slots[state.current];
}

/** What "✓ Log …" would record for the current set: last time, or the suggestion if there is no history. */
export function proposedSet(scenario: Scenario, state: State): SetEntry | undefined {
  const slot = currentSlot(state);
  if (!slot) return undefined;
  const exercise = findExercise(scenario, slot.exerciseId);
  const fromHistory = lastTimeForSet(exercise, slot.logged.length);
  if (fromHistory) return { weight: fromHistory.weight, reps: fromHistory.reps };
  // Without history: today's previous set, else the suggested start.
  const previousToday = slot.logged.at(-1);
  if (previousToday) return { weight: previousToday.weight, reps: previousToday.reps };
  const suggestion = suggestStart(scenario, slot.exerciseId, state.readiness ?? "normal");
  return suggestion ? { weight: suggestion.weight, reps: suggestion.reps } : undefined;
}

export function isWorkoutComplete(state: State): boolean {
  return state.slots.length > 0 && state.current >= state.slots.length;
}

// ---------- transition ----------

export function transition(scenario: Scenario, state: State, event: Event): State {
  switch (event.type) {
    case "SELECT_WORKOUT":
      if (state.screen !== "home") return state;
      return { ...state, screen: "readiness", workoutId: event.workoutId, readiness: null };

    case "BACK_HOME":
      return state.screen === "readiness" ? { ...state, screen: "home", workoutId: null, readiness: null } : state;

    case "CHOOSE_READINESS":
      return state.screen === "readiness" ? { ...state, readiness: event.readiness } : state;

    case "START_WORKOUT": {
      if (state.screen !== "readiness" || !state.workoutId || !state.readiness) return state;
      const workout = scenario.workouts.find((w) => w.id === state.workoutId);
      if (!workout) return state;
      return {
        ...state,
        screen: "screenOff",
        slots: workout.plan.map((p) => ({ exerciseId: p.exerciseId, plannedSets: p.sets, logged: [] })),
        current: 0,
      };
    }

    case "WAKE": {
      if (state.screen !== "screenOff") return state;
      const wakeCount = state.wakeCount + 1;
      // One message notification on the second wake, to observe whether it distracts (Iteration 1, P2·92).
      return { ...state, screen: "lock", wakeCount, notification: state.notification || wakeCount === 2 };
    }

    case "SCREEN_OFF":
      return state.screen === "lock" ? { ...state, screen: "screenOff", sheet: null, draft: null, toast: null } : state;

    case "LOG_AS_SHOWN": {
      if (state.screen !== "lock" || state.sheet !== null) return state;
      const set = proposedSet(scenario, state);
      return set ? logSet(scenario, state, set) : state;
    }

    case "OPEN_EDIT": {
      if (state.screen !== "lock" || state.sheet !== null) return state;
      const set = proposedSet(scenario, state);
      return set ? { ...state, sheet: "edit", draft: set, toast: null } : state;
    }

    case "ADJUST": {
      if (state.sheet !== "edit" || !state.draft) return state;
      const slot = currentSlot(state);
      if (!slot) return state;
      const step = event.field === "weight" ? findExercise(scenario, slot.exerciseId).step : 1;
      const value = Math.max(0, state.draft[event.field] + event.delta * step);
      return { ...state, draft: { ...state.draft, [event.field]: value } };
    }

    case "SET_RIR": {
      if (state.sheet !== "edit" || !state.draft) return state;
      const { weight, reps } = state.draft;
      return { ...state, draft: event.rir === null ? { weight, reps } : { weight, reps, rir: event.rir } };
    }

    case "SAVE_EDIT":
      if (state.sheet !== "edit" || !state.draft) return state;
      return logSet(scenario, { ...state, sheet: null, draft: null }, state.draft);

    case "OPEN_SWITCH":
      return state.screen === "lock" && state.sheet === null && currentSlot(state)
        ? { ...state, sheet: "switch", toast: null }
        : state;

    case "SWITCH_TO": {
      const slot = currentSlot(state);
      if (state.sheet !== "switch" || !slot) return state;
      const slots = state.slots.map((s, i) =>
        i === state.current ? { exerciseId: event.exerciseId, plannedSets: s.plannedSets, logged: [] } : s,
      );
      return { ...state, sheet: null, slots };
    }

    case "CLOSE_SHEET":
      return { ...state, sheet: null, draft: null };

    case "UNDO":
      return undoLast(state);

    case "DISMISS_TOAST":
      return { ...state, toast: null };

    case "DISMISS_NOTIFICATION":
    case "TAP_NOTIFICATION":
      return { ...state, notification: false };

    case "UNLOCK":
      return state.screen === "lock" && state.sheet === null ? { ...state, screen: "app", toast: null } : state;

    case "LOCK":
      return state.screen === "app" ? { ...state, screen: "lock" } : state;

    case "END_WORKOUT":
      return state.screen === "lock" || state.screen === "app"
        ? { ...state, screen: "summary", sheet: null, draft: null, toast: null, notification: false }
        : state;

    case "OPEN_HISTORY":
      return state.screen === "summary" ? { ...state, screen: "history", historyExerciseId: event.exerciseId } : state;

    case "CLOSE_HISTORY":
      return state.screen === "history" ? { ...state, screen: "summary", historyExerciseId: null } : state;

    case "FACILITATOR_JUMP":
      return jump(scenario, event.to);
  }
}

function logSet(scenario: Scenario, state: State, set: SetEntry): State {
  const slot = currentSlot(state);
  if (!slot) return state;
  const logged = [...slot.logged, set];
  const slots = state.slots.map((s, i) => (i === state.current ? { ...s, logged } : s));
  const done = logged.length >= slot.plannedSets;
  const name = findExercise(scenario, slot.exerciseId).name;
  return {
    ...state,
    slots,
    current: done ? state.current + 1 : state.current,
    toast: `Saved ${name} · ${set.weight} × ${set.reps}`,
  };
}

function undoLast(state: State): State {
  // The last logged set is either in the current slot or, if that slot just completed, in the previous one.
  for (const index of [state.current, state.current - 1]) {
    const slot = state.slots[index];
    if (slot && slot.logged.length > 0) {
      const slots = state.slots.map((s, i) => (i === index ? { ...s, logged: s.logged.slice(0, -1) } : s));
      return { ...state, slots, current: index, toast: "Last set removed" };
    }
  }
  return { ...state, toast: null };
}

/** Lets the facilitator put the prototype into the start state of any task without replaying earlier ones. */
function jump(scenario: Scenario, to: FacilitatorJump): State {
  if (to === "start") return initialState;
  let s = transition(scenario, initialState, { type: "SELECT_WORKOUT", workoutId: "chest-triceps" });
  s = transition(scenario, s, { type: "CHOOSE_READINESS", readiness: "low" });
  s = transition(scenario, s, { type: "START_WORKOUT" });
  if (to === "task2") return s;
  s = transition(scenario, s, { type: "WAKE" });
  s = transition(scenario, s, { type: "LOG_AS_SHOWN" });
  s = transition(scenario, s, { type: "OPEN_EDIT" });
  s = transition(scenario, s, { type: "ADJUST", field: "reps", delta: 1 });
  s = transition(scenario, s, { type: "SAVE_EDIT" });
  s = { ...s, screen: "screenOff", toast: null };
  if (to === "task4") return s;
  s = transition(scenario, s, { type: "WAKE" });
  s = transition(scenario, s, { type: "OPEN_SWITCH" });
  s = transition(scenario, s, { type: "SWITCH_TO", exerciseId: "cable-fly" });
  s = transition(scenario, s, { type: "LOG_AS_SHOWN" });
  return { ...s, screen: "screenOff", toast: null, notification: false };
}
