import type { Exercise, Readiness, Scenario, Session, SetEntry } from "./types";

export function findExercise(scenario: Scenario, id: string): Exercise {
  const exercise = scenario.exercises.find((e) => e.id === id);
  if (!exercise) throw new Error(`Unknown exercise: ${id}`);
  return exercise;
}

export function lastSession(exercise: Exercise): Session | undefined {
  return exercise.history.at(-1);
}

/**
 * The value "✓ Log …" offers for set N: the same set of the last session, falling back to its
 * last set when today has more sets than last time.
 */
export function lastTimeForSet(exercise: Exercise, setIndex: number): SetEntry | undefined {
  const session = lastSession(exercise);
  if (!session) return undefined;
  return session.sets[setIndex] ?? session.sets.at(-1);
}

export interface Suggestion {
  readonly weight: number;
  readonly reps: number;
  readonly source: Exercise;
  readonly sourceSet: SetEntry;
  readonly sourceSession: Session;
  /** True when a low-energy day pushed the estimate down instead of up. */
  readonly heldBack: boolean;
}

/**
 * Starting weight for an exercise without history (R5), derived from the user's own data on a
 * related exercise. On a low-energy day the estimate is rounded down, otherwise to the nearest
 * step (ties up) — "suggestions won't go up today" (R7).
 */
export function suggestStart(scenario: Scenario, targetId: string, readiness: Readiness): Suggestion | undefined {
  const rule = scenario.suggestionRules.find((r) => r.targetId === targetId);
  if (!rule) return undefined;
  const source = findExercise(scenario, rule.sourceId);
  const session = lastSession(source);
  if (!session || session.sets.length === 0) return undefined;

  const sourceSet = session.sets.reduce((best, s) => (s.weight > best.weight ? s : best));
  const raw = sourceSet.weight * rule.factor;
  const steps = raw / rule.roundTo;
  const rounded = readiness === "low" ? Math.floor(steps) : Math.round(steps);
  const weight = Math.max(rule.roundTo, rounded * rule.roundTo);

  return {
    weight,
    reps: rule.reps,
    source,
    sourceSet,
    sourceSession: session,
    heldBack: readiness === "low" && Math.round(steps) > Math.floor(steps),
  };
}

/** Human-readable change of a session against the previous one, per set (R6). */
export function describeChange(previous: readonly SetEntry[], current: readonly SetEntry[]): string {
  let weightDelta = 0;
  let repDelta = 0;
  const pairs = Math.min(previous.length, current.length);
  for (let i = 0; i < pairs; i++) {
    const p = previous[i]!;
    const c = current[i]!;
    if (c.weight !== p.weight) weightDelta += c.weight - p.weight;
    else repDelta += c.reps - p.reps;
  }
  const setDelta = current.length - previous.length;

  const parts: string[] = [];
  if (weightDelta !== 0) parts.push(`${signed(weightDelta)} kg`);
  if (repDelta !== 0) parts.push(`${signed(repDelta)} ${Math.abs(repDelta) === 1 ? "rep" : "reps"}`);
  if (setDelta !== 0) parts.push(`${signed(setDelta)} ${Math.abs(setDelta) === 1 ? "set" : "sets"}`);
  return parts.length === 0 ? "same as before" : parts.join(", ");
}

/** Change of one set against last time's same set, shown while editing. */
export function describeSetChange(last: SetEntry | undefined, draft: SetEntry): string {
  if (!last) return "new exercise";
  if (draft.weight !== last.weight) {
    const kg = `${signed(draft.weight - last.weight)} kg`;
    return draft.reps === last.reps ? kg : `${kg}, ${draft.reps} reps`;
  }
  const d = draft.reps - last.reps;
  if (d === 0) return "same as last time";
  return `${signed(d)} ${Math.abs(d) === 1 ? "rep" : "reps"}`;
}

export function formatSet(s: SetEntry): string {
  return `${formatKg(s.weight)} × ${s.reps}`;
}

export function formatKg(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(1).replace(/\.0$/, "");
}

export function daysAgoText(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function signed(n: number): string {
  const v = Number.isInteger(n) ? String(Math.abs(n)) : formatKg(Math.abs(n));
  return n > 0 ? `+${v}` : `−${v}`;
}
