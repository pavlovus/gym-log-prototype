import type { Event, State } from "./machine";

export interface LogMeta {
  readonly pid: string;
  readonly scenario: string;
  readonly version: string;
  readonly userAgent: string;
}

export interface LogEntry {
  /** Milliseconds since the session log started. */
  readonly t: number;
  readonly at: string;
  readonly source: "user" | "system" | "facilitator";
  readonly event: Event["type"];
  readonly payload?: Omit<Event, "type">;
  readonly from: string;
  readonly to: string;
}

export interface SessionLogData {
  readonly meta: LogMeta;
  readonly startedAt: string;
  readonly entries: readonly LogEntry[];
}

/**
 * Event log of one study session. It is a backup for the screen share in online think-aloud
 * sessions: no names, only the participant code, and it never leaves the device unless the
 * participant copies it into the call chat.
 */
export class SessionLog {
  private entries: LogEntry[] = [];
  private readonly start: number;
  private readonly startedAt: string;

  constructor(
    private meta: LogMeta,
    private readonly now: () => number = () => Date.now(),
    restored?: SessionLogData,
  ) {
    this.start = restored ? Date.parse(restored.startedAt) : this.now();
    this.startedAt = restored?.startedAt ?? new Date(this.start).toISOString();
    if (restored) this.entries = [...restored.entries];
  }

  record(source: LogEntry["source"], event: Event, before: State, after: State): void {
    const { type, ...payload } = event;
    const t = this.now();
    this.entries.push({
      t: t - this.start,
      at: new Date(t).toISOString(),
      source,
      event: type,
      ...(Object.keys(payload).length > 0 ? { payload } : {}),
      from: describe(before),
      to: describe(after),
    });
  }

  setParticipant(pid: string): void {
    this.meta = { ...this.meta, pid };
  }

  clear(): void {
    this.entries = [];
  }

  get size(): number {
    return this.entries.length;
  }

  toJSON(): SessionLogData {
    return { meta: this.meta, startedAt: this.startedAt, entries: this.entries };
  }
}

function describe(s: State): string {
  return s.sheet ? `${s.screen}/${s.sheet}` : s.screen;
}
