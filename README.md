# Gym log prototype

Interactive low-fidelity prototype for an HCI course project (University of Helsinki, CSM13401, Part 2 — design iterations). It tests one idea: a lifter sees **what they did last time** for the current exercise and **logs a set in seconds from the lock screen**, during the rest that already exists between sets.

The look is deliberately grey and unfinished. Iteration 2 evaluates the role and the flow, not the visual design.

## What the prototype contains

- **Start workout** with a one-time readiness choice (*Normal* / *Low energy*).
- A **simulated lock screen**: screen off → tap to wake → a workout card next to the music controls.
  - `✓ Log 40 × 8` records the set exactly as last time.
  - **Edit** opens steppers for weight and reps, plus optional reps-in-reserve chips.
  - **Switch exercise** offers related exercises; an exercise without history gets a **suggested start** with its source shown. On a low-energy day the estimate is rounded down instead of up.
  - One fake message notification appears on the second wake.
- **End workout** → today's summary → per-exercise **history** with raw sets, "days ago", the low-energy tag and the change against the previous session.

The lock screen is a page that imitates one. It is not integrated with iOS or Android; the study tests understanding and flow.

## Running a study session

Open on the participant's phone:

```
https://pavlovus.github.io/gym-log-prototype/?pid=P3
```

| Parameter | Meaning |
| --- | --- |
| `pid` | Participant code written into every log entry. No names. |
| `scenario` | Data set; only `iter2` exists. |

For full screen, add the page to the Home Screen (Safari: Share → *Add to Home Screen*; Chrome: ⋮ → *Add to Home screen*). The installed app starts without the `pid` parameter, so set the code in the facilitator panel.

**Facilitator panel:** press and hold the clock (lock screen) or the *Start a workout* title for 1.2 s. It can

- jump to the start state of tasks 1, 2, 4 and 5,
- change the participant code,
- copy or download the session log.

**Session log:** every action is recorded with milliseconds since start, source (`user`, `system`, `facilitator`) and the screen before and after. It stays on the device (session storage) until it is copied into the call chat or downloaded.

## Development

```bash
npm ci
npm run dev        # local server
npm test           # Vitest: the study tasks walked through the state machine
npm run lint
npm run build
```

- `src/machine.ts` — the flow as a finite-state machine: `transition(scenario, state, event)` is pure.
- `src/domain.ts` — last-time lookup, suggested start, progress descriptions.
- `src/scenario.ts` — fixed data shared by all participants.
- `src/view.ts` — HTML rendering; `src/main.ts` — event wiring, log export, facilitator panel.

Every push to `main` runs lint, tests and build, then deploys to GitHub Pages. Each prototype version used in the study is tagged (`iter2-v1`, …). The tag appears in the facilitator panel and in every session log.

## License

MIT
