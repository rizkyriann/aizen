import type { Observation } from "../detection/behavior.js";
import type { SecurityEvent, Sink } from "../telemetry.js";

type Metrics = Pick<Observation, "level" | "visits" | "distinct" | "edges" | "repeats" | "maxLevel" | "labels" | "decoding">;

export class EventQueue {
  private readonly pending: SecurityEvent[] = [];
  private active: AbortController | undefined;
  private disabled = false;
  dropped = 0;

  constructor(private readonly sink: Sink) {}

  observe = (observation: Metrics, resourceId: string, correlationId?: string) => {
    if (this.disabled) return;
    if (this.pending.length >= 128) {
      this.dropped++;
      return;
    }
    const { level, visits, distinct, edges, repeats, maxLevel, labels } = observation;
    const event: SecurityEvent = {
      name: "service_visit", timestamp: Math.floor(Date.now() / 1000),
      ...(correlationId ? { correlationId } : {}),
      ...(observation.decoding ? { decoding: observation.decoding } : {}),
      resourceId, mechanism: "adaptive", level, visits, distinct, edges, repeats, maxLevel,
      labels: Object.freeze([...labels])
    };
    if (Buffer.byteLength(JSON.stringify(event)) > 1024) {
      this.dropped++;
      return;
    }
    this.pending.push(Object.freeze(event));
    if (!this.active && this.pending.length === 1) {
      setImmediate(() => this.deliver());
    }
  };

  private async deliver() {
    const { sink } = this;
    while (this.pending.length) {
      const event = this.pending.shift()!;
      this.active = new AbortController();
      try {
        await sink(event, this.active.signal);
      } catch {
        this.dropped++;
      }
    }
    this.active = undefined;
  }

  disable() {
    this.disabled = true;
    this.pending.length = 0;
    this.active?.abort();
  }
}
