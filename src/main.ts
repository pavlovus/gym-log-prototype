import "./style.css";
import { SessionLog, type SessionLogData } from "./log";
import { type Event, type FacilitatorJump, type State, initialState, transition } from "./machine";
import { iteration2 } from "./scenario";
import type { Readiness } from "./types";
import { render } from "./view";

const scenarios = { iter2: iteration2 } as const;

const params = new URLSearchParams(location.search);
const scenario = scenarios[(params.get("scenario") ?? "iter2") as keyof typeof scenarios] ?? iteration2;
const PID_KEY = "gymlog.pid";
const LOG_KEY = `gymlog.log.${scenario.id}`;

let pid = params.get("pid") ?? sessionStorage.getItem(PID_KEY) ?? "unset";
sessionStorage.setItem(PID_KEY, pid);

const log = new SessionLog(
  { pid, scenario: scenario.id, version: __APP_VERSION__, userAgent: navigator.userAgent },
  Date.now,
  readStoredLog(),
);

let state: State = initialState;
let facilitatorOpen = false;
let toastTimer: number | undefined;

const root = document.querySelector<HTMLDivElement>("#app")!;

function dispatch(event: Event, source: "user" | "system" | "facilitator" = "user"): void {
  const before = state;
  state = transition(scenario, state, event);
  log.record(source, event, before, state);
  persistLog();
  if (state.toast && state.toast !== before.toast) scheduleToastDismiss();
  draw();
}

function draw(): void {
  root.innerHTML = render(state, {
    scenario,
    now: new Date(),
    facilitatorOpen,
    pid,
    logSize: log.size,
    version: __APP_VERSION__,
  });
}

function scheduleToastDismiss(): void {
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dispatch({ type: "DISMISS_TOAST" }, "system"), 5000);
}

// ---------- input: one delegated listener maps data-action to events ----------

root.addEventListener("click", (e) => {
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }
  const target = (e.target as HTMLElement).closest<HTMLElement>("[data-action]");
  if (!target || target.hasAttribute("disabled")) return;
  const action = target.dataset.action!;
  const arg = target.dataset.arg;

  switch (action) {
    case "COPY_LOG":
      void copyLog();
      return;
    case "DOWNLOAD_LOG":
      downloadLog();
      return;
    case "CLOSE_FACILITATOR":
      facilitatorOpen = false;
      draw();
      return;
    case "FACILITATOR_JUMP":
      facilitatorOpen = false;
      dispatch({ type: "FACILITATOR_JUMP", to: arg as FacilitatorJump }, "facilitator");
      return;
  }

  const event = toEvent(action, arg, target.dataset.field);
  if (event) dispatch(event);
});

function toEvent(action: string, arg: string | undefined, field: string | undefined): Event | null {
  switch (action) {
    case "SELECT_WORKOUT":
      return { type: action, workoutId: arg! };
    case "CHOOSE_READINESS":
      return { type: action, readiness: arg as Readiness };
    case "ADJUST":
      return { type: action, field: field as "weight" | "reps", delta: arg === "1" ? 1 : -1 };
    case "SET_RIR":
      return { type: action, rir: arg === "null" ? null : Number(arg) };
    case "SWITCH_TO":
      return { type: action, exerciseId: arg! };
    case "OPEN_HISTORY":
      return { type: action, exerciseId: arg! };
    case "BACK_HOME":
    case "START_WORKOUT":
    case "WAKE":
    case "SCREEN_OFF":
    case "LOG_AS_SHOWN":
    case "OPEN_EDIT":
    case "SAVE_EDIT":
    case "OPEN_SWITCH":
    case "CLOSE_SHEET":
    case "UNDO":
    case "DISMISS_NOTIFICATION":
    case "TAP_NOTIFICATION":
    case "UNLOCK":
    case "LOCK":
    case "END_WORKOUT":
    case "CLOSE_HISTORY":
      return { type: action };
    default:
      return null;
  }
}

root.addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.dataset.input === "pid") {
    pid = input.value.trim() || "unset";
    sessionStorage.setItem(PID_KEY, pid);
    log.setParticipant(pid);
    persistLog();
  }
});

// Hidden facilitator panel: press and hold the clock (lock screen) or the home title for 1.2 s.
let pressTimer: number | undefined;
let suppressNextClick = false;
root.addEventListener("pointerdown", (e) => {
  if (!(e.target as HTMLElement).closest("[data-longpress]")) return;
  pressTimer = window.setTimeout(() => {
    facilitatorOpen = true;
    suppressNextClick = true;
    draw();
  }, 1200);
});
for (const type of ["pointerup", "pointerleave", "pointercancel"] as const) {
  root.addEventListener(type, () => {
    window.clearTimeout(pressTimer);
    // The click that ends a long press may never arrive (the panel replaced the element), so the
    // suppression must not outlive this gesture or it would swallow the next real tap.
    if (suppressNextClick) window.setTimeout(() => (suppressNextClick = false), 0);
  });
}

// Keep the lock-screen clock current.
window.setInterval(() => {
  if (state.screen === "lock" && !facilitatorOpen) draw();
}, 15_000);

// ---------- log export ----------

function persistLog(): void {
  try {
    sessionStorage.setItem(LOG_KEY, JSON.stringify(log.toJSON()));
  } catch {
    // Storage can be unavailable (private mode); the in-memory log still works.
  }
}

function readStoredLog(): SessionLogData | undefined {
  try {
    const raw = sessionStorage.getItem(LOG_KEY);
    return raw ? (JSON.parse(raw) as SessionLogData) : undefined;
  } catch {
    return undefined;
  }
}

async function copyLog(): Promise<void> {
  const text = JSON.stringify(log.toJSON());
  try {
    await navigator.clipboard.writeText(text);
    alertInPanel("Log copied — paste it into the call chat.");
  } catch {
    downloadLog();
  }
}

function downloadLog(): void {
  const blob = new Blob([JSON.stringify(log.toJSON(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `gymlog-${scenario.id}-${pid}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function alertInPanel(message: string): void {
  const panel = root.querySelector(".facilitator");
  if (!panel) return;
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = message;
  panel.append(note);
}

draw();
