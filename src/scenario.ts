import type { Scenario } from "./types";

/**
 * Fixed data for the Iteration 2 think-aloud tasks. Every participant starts from the same
 * history so that task outcomes (e.g. the progress judgements in task 5) are comparable.
 *
 * Incline press history is chosen so that the three judgements differ:
 * 24 Nov vs 18 Nov = progress, 29 Nov vs 24 Nov = not progress, today vs 29 Nov = progress
 * (if the participant logs 40×8 then 40×9 as instructed in tasks 2–3).
 */
export const iteration2: Scenario = {
  id: "iter2",
  exercises: [
    {
      id: "incline-press",
      name: "Incline barbell press",
      muscle: "chest",
      step: 2.5,
      perSide: false,
      history: [
        { label: "18 Nov", daysAgo: 16, lowEnergy: false, sets: [{ weight: 40, reps: 8 }, { weight: 40, reps: 7 }] },
        { label: "24 Nov", daysAgo: 10, lowEnergy: false, sets: [{ weight: 40, reps: 9 }, { weight: 40, reps: 8 }] },
        { label: "29 Nov", daysAgo: 5, lowEnergy: true, sets: [{ weight: 40, reps: 8 }, { weight: 40, reps: 8 }] },
      ],
    },
    {
      id: "incline-db-fly",
      name: "Incline DB fly",
      muscle: "chest",
      step: 1,
      perSide: false,
      history: [
        {
          label: "29 Nov",
          daysAgo: 5,
          lowEnergy: true,
          sets: [{ weight: 12, reps: 10 }, { weight: 12, reps: 10 }, { weight: 12, reps: 9 }],
        },
      ],
    },
    {
      id: "cable-lateral-raise",
      name: "Cable lateral raise",
      muscle: "shoulders",
      step: 2.5,
      perSide: true,
      history: [{ label: "22 Nov", daysAgo: 12, lowEnergy: false, sets: [{ weight: 7.5, reps: 12 }, { weight: 7.5, reps: 11 }] }],
    },
    {
      id: "triceps-pushdown",
      name: "Triceps pushdown",
      muscle: "triceps",
      step: 2.5,
      perSide: false,
      history: [{ label: "29 Nov", daysAgo: 5, lowEnergy: true, sets: [{ weight: 25, reps: 12 }, { weight: 25, reps: 10 }] }],
    },
    {
      id: "pec-deck-fly",
      name: "Pec deck fly",
      muscle: "chest",
      step: 5,
      perSide: false,
      history: [{ label: "25 Nov", daysAgo: 9, lowEnergy: false, sets: [{ weight: 45, reps: 12 }, { weight: 45, reps: 11 }] }],
    },
    {
      id: "db-bench-press",
      name: "Dumbbell bench press",
      muscle: "chest",
      step: 2,
      perSide: false,
      history: [{ label: "10 Nov", daysAgo: 24, lowEnergy: false, sets: [{ weight: 24, reps: 10 }, { weight: 24, reps: 9 }] }],
    },
    { id: "cable-fly", name: "Cable fly", muscle: "chest", step: 2.5, perSide: true, history: [] },
    { id: "seated-row", name: "Seated cable row", muscle: "back", step: 5, perSide: false, history: [] },
    { id: "squat", name: "Back squat", muscle: "legs", step: 2.5, perSide: false, history: [] },
  ],
  workouts: [
    {
      id: "chest-triceps",
      name: "Chest & triceps",
      plan: [
        { exerciseId: "incline-press", sets: 2 },
        { exerciseId: "incline-db-fly", sets: 3 },
        { exerciseId: "cable-lateral-raise", sets: 2 },
        { exerciseId: "triceps-pushdown", sets: 2 },
      ],
    },
    { id: "back-biceps", name: "Back & biceps", plan: [{ exerciseId: "seated-row", sets: 3 }] },
    { id: "legs", name: "Legs", plan: [{ exerciseId: "squat", sets: 3 }] },
    { id: "empty", name: "Empty workout", plan: [] },
  ],
  suggestionRules: [{ targetId: "cable-fly", sourceId: "pec-deck-fly", factor: 0.25, reps: 12, roundTo: 2.5 }],
  switchOptions: ["pec-deck-fly", "cable-fly", "db-bench-press"],
};
