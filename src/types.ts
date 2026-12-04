export type Readiness = "normal" | "low";

export type MuscleGroup = "chest" | "shoulders" | "triceps" | "back" | "biceps" | "legs";

export interface SetEntry {
  readonly weight: number;
  readonly reps: number;
  /** Reps in reserve; optional by design (R9). */
  readonly rir?: number;
}

export interface Session {
  /** Display label, e.g. "29 Nov". */
  readonly label: string;
  readonly daysAgo: number;
  readonly lowEnergy: boolean;
  readonly sets: readonly SetEntry[];
}

export interface Exercise {
  readonly id: string;
  readonly name: string;
  readonly muscle: MuscleGroup;
  /** Weight increment of one stepper tap, in kg. */
  readonly step: number;
  readonly perSide: boolean;
  /** Oldest first. Empty for an exercise the user has never done. */
  readonly history: readonly Session[];
}

export interface Workout {
  readonly id: string;
  readonly name: string;
  readonly plan: readonly { readonly exerciseId: string; readonly sets: number }[];
}

/** How a starting weight is derived for an exercise without history (R5). */
export interface SuggestionRule {
  readonly targetId: string;
  readonly sourceId: string;
  /** Target weight = best weight of the source's last session × factor. */
  readonly factor: number;
  readonly reps: number;
  readonly roundTo: number;
}

export interface Scenario {
  readonly id: string;
  readonly exercises: readonly Exercise[];
  readonly workouts: readonly Workout[];
  readonly suggestionRules: readonly SuggestionRule[];
  /** Exercises offered in "Switch exercise", in display order. */
  readonly switchOptions: readonly string[];
}
