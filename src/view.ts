import {
  daysAgoText,
  describeChange,
  describeSetChange,
  findExercise,
  formatKg,
  formatSet,
  lastSession,
  lastTimeForSet,
  suggestStart,
} from "./domain";
import { type State, currentSlot, isWorkoutComplete, proposedSet } from "./machine";
import type { Scenario, SetEntry } from "./types";

export interface ViewContext {
  readonly scenario: Scenario;
  readonly now: Date;
  readonly facilitatorOpen: boolean;
  readonly pid: string;
  readonly logSize: number;
  readonly version: string;
}

/**
 * Renders the whole phone as an HTML string. Interactive elements carry data-action (and
 * data-arg) so that main.ts can map clicks to state-machine events with one delegated listener.
 */
export function render(state: State, ctx: ViewContext): string {
  const screen = (() => {
    switch (state.screen) {
      case "home":
        return home(ctx);
      case "readiness":
        return readiness(state, ctx);
      case "screenOff":
        return screenOff();
      case "lock":
        return lock(state, ctx);
      case "app":
        return app(state, ctx);
      case "summary":
        return summary(state, ctx);
      case "history":
        return history(state, ctx);
    }
  })();
  return `<div class="phone ${state.screen === "screenOff" ? "is-off" : ""} ${state.screen === "lock" ? "is-lock" : ""}">${screen}${
    ctx.facilitatorOpen ? facilitator(ctx) : ""
  }</div>`;
}

// ---------- app screens ----------

function home(ctx: ViewContext): string {
  const items = ctx.scenario.workouts
    .map(
      (w) => `<button class="row-button" data-action="SELECT_WORKOUT" data-arg="${w.id}">
        <span class="row-title">${esc(w.name)}</span>
        <span class="row-sub">${w.plan.length === 0 ? "Add exercises as you go" : `${w.plan.length} exercise${w.plan.length === 1 ? "" : "s"}`}</span>
      </button>`,
    )
    .join("");
  return `<main class="app-screen">
    <h1 class="app-title" data-longpress="facilitator">Start a workout</h1>
    <div class="stack">${items}</div>
  </main>`;
}

function readiness(state: State, ctx: ViewContext): string {
  const workout = ctx.scenario.workouts.find((w) => w.id === state.workoutId);
  const option = (value: "normal" | "low", title: string, sub: string) =>
    `<button class="choice ${state.readiness === value ? "is-selected" : ""}" aria-pressed="${state.readiness === value}"
      data-action="CHOOSE_READINESS" data-arg="${value}">
      <span class="choice-title">${title}</span><span class="choice-sub">${sub}</span>
    </button>`;
  return `<main class="app-screen">
    <button class="link" data-action="BACK_HOME">‹ Back</button>
    <p class="eyebrow">${esc(workout?.name ?? "")}</p>
    <h1 class="app-title">How do you feel today?</h1>
    <div class="stack">
      ${option("normal", "Normal", "Suggestions work as usual.")}
      ${option("low", "Low energy", "Today's sets will be marked as a low-energy day; suggestions won't go up.")}
    </div>
    <button class="primary bottom" data-action="START_WORKOUT" ${state.readiness ? "" : "disabled"}>Start workout</button>
  </main>`;
}

function app(state: State, ctx: ViewContext): string {
  const workout = ctx.scenario.workouts.find((w) => w.id === state.workoutId);
  const rows = state.slots
    .map((slot, i) => {
      const ex = findExercise(ctx.scenario, slot.exerciseId);
      const last = lastSession(ex);
      const today = slot.logged.length ? slot.logged.map(formatSet).join(" · ") : "—";
      return `<li class="list-row ${i === state.current ? "is-current" : ""}">
        <span class="row-title">${esc(ex.name)}</span>
        <span class="row-sub">Today: ${today}</span>
        <span class="row-sub">Last: ${last ? `${last.sets.map(formatSet).join(" · ")} · ${daysAgoText(last.daysAgo)}` : "new exercise"}</span>
      </li>`;
    })
    .join("");
  return `<main class="app-screen">
    <p class="eyebrow">Workout in progress${state.readiness === "low" ? " · low-energy day" : ""}</p>
    <h1 class="app-title">${esc(workout?.name ?? "")}</h1>
    <ul class="list">${rows}</ul>
    <div class="row-actions bottom">
      <button class="secondary" data-action="LOCK">Back to lock screen</button>
      <button class="primary" data-action="END_WORKOUT">End workout</button>
    </div>
  </main>`;
}

function summary(state: State, ctx: ViewContext): string {
  const done = state.slots.filter((s) => s.logged.length > 0);
  const rows = done
    .map((slot) => {
      const ex = findExercise(ctx.scenario, slot.exerciseId);
      return `<button class="row-button" data-action="OPEN_HISTORY" data-arg="${ex.id}">
        <span class="row-title">${esc(ex.name)} <span class="chev">History ›</span></span>
        <span class="row-sub">${slot.logged.map(formatSet).join(" · ")}</span>
      </button>`;
    })
    .join("");
  return `<main class="app-screen">
    <p class="eyebrow">Workout finished${state.readiness === "low" ? ` · <span class="tag">low-energy day</span>` : ""}</p>
    <h1 class="app-title">Today</h1>
    <div class="stack">${rows || `<p class="muted">No sets logged.</p>`}</div>
  </main>`;
}

function history(state: State, ctx: ViewContext): string {
  if (!state.historyExerciseId) return "";
  const ex = findExercise(ctx.scenario, state.historyExerciseId);
  const today = state.slots.find((s) => s.exerciseId === ex.id)?.logged ?? [];
  const sessions = [
    ...ex.history.map((h) => ({ label: h.label, when: daysAgoText(h.daysAgo), low: h.lowEnergy, sets: h.sets })),
    ...(today.length ? [{ label: "Today", when: "", low: state.readiness === "low", sets: today }] : []),
  ];
  const rows = sessions
    .map((s, i) => {
      const previous = sessions[i - 1];
      const change = previous ? `<span class="chip">vs ${previous.label}: ${describeChange(previous.sets, s.sets)}</span>` : "";
      return `<li class="list-row">
        <span class="row-title">${s.label}${s.when ? ` <span class="muted">· ${s.when}</span>` : ""}${s.low ? ` <span class="tag">low-energy day</span>` : ""}</span>
        <span class="sets">${s.sets.map(formatSet).join(" · ")}</span>
        ${change}
      </li>`;
    })
    .reverse()
    .join("");
  return `<main class="app-screen">
    <button class="link" data-action="CLOSE_HISTORY">‹ Today</button>
    <p class="eyebrow">History</p>
    <h1 class="app-title">${esc(ex.name)}</h1>
    <p class="muted">Weight (kg) × reps per set, newest first.</p>
    <ul class="list">${rows}</ul>
  </main>`;
}

// ---------- simulated lock screen ----------

function screenOff(): string {
  return `<button class="wake" data-action="WAKE" aria-label="Wake the phone"><span>tap to wake</span></button>`;
}

function lock(state: State, ctx: ViewContext): string {
  const time = ctx.now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const date = ctx.now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return `<main class="lock-screen">
    <div class="lock-top">
      <span class="lock-icon" aria-hidden="true">${lockIcon}</span>
      <button class="power" data-action="SCREEN_OFF" aria-label="Turn the screen off">${powerIcon}</button>
    </div>
    <div class="clock" data-longpress="facilitator">${time}</div>
    <div class="date">${date}</div>
    ${state.notification ? notification() : ""}
    ${workoutCard(state, ctx)}
    ${state.toast ? `<div class="toast" role="status"><span>${esc(state.toast)}</span><button class="link" data-action="UNDO">Undo</button></div>` : ""}
    <div class="music"><span>${noteIcon} Gym mix</span><span class="music-controls" aria-hidden="true">⏮︎ ⏸︎ ⏭︎</span></div>
    <button class="unlock" data-action="UNLOCK">Tap to open the app</button>
    ${state.sheet === "edit" ? editSheet(state, ctx) : ""}
    ${state.sheet === "switch" ? switchSheet(state, ctx) : ""}
  </main>`;
}

function notification(): string {
  return `<div class="notification">
    <button class="notification-body" data-action="TAP_NOTIFICATION">
      <span class="eyebrow">Messages · now</span>
      <span>Alex: are you coming tonight?</span>
    </button>
    <button class="icon-button" data-action="DISMISS_NOTIFICATION" aria-label="Dismiss notification">✕</button>
  </div>`;
}

function workoutCard(state: State, ctx: ViewContext): string {
  const workout = ctx.scenario.workouts.find((w) => w.id === state.workoutId);
  const header = `<div class="card-head"><span>${esc(workout?.name ?? "Workout")}</span>${
    state.readiness === "low" ? `<span class="tag">low-energy day</span>` : ""
  }</div>`;

  if (isWorkoutComplete(state)) {
    return `<section class="card">${header}
      <p class="card-title">All planned exercises done</p>
      <button class="primary" data-action="END_WORKOUT">End workout</button>
    </section>`;
  }

  const slot = currentSlot(state);
  const proposal = proposedSet(ctx.scenario, state);
  if (!slot || !proposal) return "";
  const ex = findExercise(ctx.scenario, slot.exerciseId);
  const setIndex = slot.logged.length;
  const last = lastSession(ex);

  let reference: string;
  if (last) {
    const sets = last.sets
      .map((s, i) => `<span class="${i === Math.min(setIndex, last.sets.length - 1) ? "is-now" : ""}">${formatSet(s)}</span>`)
      .join(" · ");
    reference = `<p class="label">Last time · ${daysAgoText(last.daysAgo)}${last.lowEnergy ? " · low-energy day" : ""}</p>
      <p class="sets">${sets}</p>`;
  } else if (slot.logged.length > 0) {
    reference = `<p class="label">New exercise · today so far</p><p class="sets">${slot.logged.map(formatSet).join(" · ")}</p>`;
  } else {
    const s = suggestStart(ctx.scenario, ex.id, state.readiness ?? "normal");
    reference = s
      ? `<p class="label">New exercise · suggested start</p>
         <p class="sets"><span class="is-now">${formatKg(s.weight)} kg × ${s.reps}${ex.perSide ? " per side" : ""}</span></p>
         <p class="source">Based on your ${esc(s.source.name)}: ${formatSet(s.sourceSet)} · ${daysAgoText(s.sourceSession.daysAgo)} · same muscle group (${s.source.muscle})${
           s.heldBack ? `<br />Low-energy day: rounded down, not up` : ""
         }</p>`
      : `<p class="label">New exercise · no suggestion</p>`;
  }

  return `<section class="card">${header}
    <div class="card-row"><p class="card-title">${esc(ex.name)}</p><p class="muted">Set ${setIndex + 1} of ${slot.plannedSets}</p></div>
    ${reference}
    <button class="primary" data-action="LOG_AS_SHOWN">✓ Log ${formatSet(proposal)}</button>
    <div class="row-actions">
      <button class="secondary" data-action="OPEN_EDIT">Edit</button>
      <button class="secondary" data-action="OPEN_SWITCH">Switch exercise</button>
    </div>
    <button class="link small" data-action="END_WORKOUT">End workout</button>
  </section>`;
}

function editSheet(state: State, ctx: ViewContext): string {
  const slot = currentSlot(state);
  if (!slot || !state.draft) return "";
  const ex = findExercise(ctx.scenario, slot.exerciseId);
  const last: SetEntry | undefined = lastTimeForSet(ex, slot.logged.length);
  const d = state.draft;
  const rir = [0, 1, 2, 3]
    .map(
      (n) => `<button class="chip-button ${d.rir === n ? "is-selected" : ""}" aria-pressed="${d.rir === n}"
        data-action="SET_RIR" data-arg="${d.rir === n ? "null" : n}">${n === 3 ? "3+" : n}</button>`,
    )
    .join("");
  return `<div class="sheet-backdrop" data-action="CLOSE_SHEET"></div>
  <section class="sheet" role="dialog" aria-label="Edit set">
    <p class="card-title">${esc(ex.name)} · set ${slot.logged.length + 1}</p>
    ${stepper("weight", `${formatKg(d.weight)} kg${ex.perSide ? " per side" : ""}`)}
    ${stepper("reps", `${d.reps} reps`)}
    <p class="muted">${describeSetChange(last, d)}${last ? ` (last time ${formatSet(last)})` : ""}</p>
    <p class="label">Reps left in the tank (optional)</p>
    <div class="chips">${rir}</div>
    <button class="primary" data-action="SAVE_EDIT">Save ${formatSet(d)}</button>
    <button class="link" data-action="CLOSE_SHEET">Cancel</button>
  </section>`;
}

function stepper(field: "weight" | "reps", value: string): string {
  return `<div class="stepper">
    <button class="step" data-action="ADJUST" data-field="${field}" data-arg="-1" aria-label="Less ${field}">−</button>
    <span class="step-value">${value}</span>
    <button class="step" data-action="ADJUST" data-field="${field}" data-arg="1" aria-label="More ${field}">+</button>
  </div>`;
}

function switchSheet(state: State, ctx: ViewContext): string {
  const slot = currentSlot(state);
  if (!slot) return "";
  const currentEx = findExercise(ctx.scenario, slot.exerciseId);
  const options = ctx.scenario.switchOptions
    .filter((id) => id !== slot.exerciseId)
    .map((id) => {
      const ex = findExercise(ctx.scenario, id);
      const last = lastSession(ex);
      const hasSuggestion = ctx.scenario.suggestionRules.some((r) => r.targetId === id);
      const sub = last
        ? `Last: ${formatSet(last.sets[0]!)} · ${daysAgoText(last.daysAgo)}`
        : hasSuggestion
          ? "New · suggested start available"
          : "New";
      return `<button class="row-button" data-action="SWITCH_TO" data-arg="${id}">
        <span class="row-title">${esc(ex.name)}</span><span class="row-sub">${sub}</span>
      </button>`;
    })
    .join("");
  return `<div class="sheet-backdrop" data-action="CLOSE_SHEET"></div>
  <section class="sheet" role="dialog" aria-label="Switch exercise">
    <p class="card-title">Switch exercise</p>
    <p class="muted">Instead of ${esc(currentEx.name)} · same muscle group (${currentEx.muscle})</p>
    <div class="stack">${options}</div>
    <button class="link" data-action="CLOSE_SHEET">Cancel</button>
  </section>`;
}

// ---------- facilitator panel (hidden; long-press the clock or the home title) ----------

function facilitator(ctx: ViewContext): string {
  const jump = (to: string, label: string) => `<button class="secondary" data-action="FACILITATOR_JUMP" data-arg="${to}">${label}</button>`;
  return `<div class="facilitator" role="dialog" aria-label="Facilitator panel">
    <p class="card-title">Facilitator</p>
    <label class="label" for="pid">Participant</label>
    <input id="pid" class="input" value="${esc(ctx.pid)}" data-input="pid" />
    <div class="stack">
      ${jump("start", "Task 1 · start screen")}
      ${jump("task2", "Task 2 · press, screen off")}
      ${jump("task4", "Task 4 · fly, screen off")}
      ${jump("task5", "Task 5 · ready to end")}
    </div>
    <p class="muted">Log: ${ctx.logSize} events · ${esc(ctx.version)}</p>
    <div class="row-actions">
      <button class="secondary" data-action="COPY_LOG">Copy log</button>
      <button class="secondary" data-action="DOWNLOAD_LOG">Download</button>
    </div>
    <button class="link" data-action="CLOSE_FACILITATOR">Close</button>
  </div>`;
}

// ---------- helpers ----------

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const lockIcon = `<svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="8" width="12" height="9" rx="2"/><path d="M5 8V5a3 3 0 0 1 6 0v3"/></svg>`;
const powerIcon = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 2v8"/><path d="M5.5 5a7 7 0 1 0 9 0"/></svg>`;
const noteIcon = `<svg width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 13V2l7-1v10"/><circle cx="3.5" cy="13" r="2"/><circle cx="10.5" cy="11.5" r="2"/></svg>`;
