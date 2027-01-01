import type { Writable } from "node:stream";

export interface SecurityEvent {
  decoding?: import("./sessions/decoding.js").DecodingEvent;
  name: "service_visit";
  timestamp: number;
  correlationId?: string;
  resourceId: string;
  mechanism: "adaptive";
  level: number;
  visits: number;
  distinct: number;
  edges: number;
  repeats: number;
  maxLevel: number;
  labels: readonly ("chain_exploration" | "repetition")[];
}

/** Trusted local callbacks must be nonblocking and honor cancellation. */
export type Sink = (event: Readonly<SecurityEvent>, signal: AbortSignal) => void | Promise<void>;

// The write outlives cancelled delivery. Host destruction can emit an error
// before the callback, while a failed write can emit one after async _destroy.
function guardWriteError(stream: Writable) {
  function cleanup() {
    stream.off("error", cleanup);
    stream.off("close", cleanup);
  }
  stream.once("error", cleanup);
  stream.once("close", cleanup);
  return cleanup;
}

/** Write one JSON line to a host-owned local stream. */
export function jsonLogger(stream: Writable): Sink {
  return (event, signal) => new Promise<void>((resolve, reject) => {
    if (signal.aborted) return resolve();
    if (!stream.writable) return reject(new Error("Stream unavailable"));
    const line = JSON.stringify(event) + "\n";
    let written = false, ready = false;
    function finish(error?: unknown) {
      stream.off("drain", drain);
      stream.off("error", finish);
      stream.off("close", closed);
      signal.removeEventListener("abort", cancel);
      if (error) reject(error);
      else resolve();
    }
    function cancel() { finish(); }
    function closed() { finish(new Error("Stream closed")); }
    function drain() {
      ready = true;
      if (written) finish();
    }
    stream.once("error", finish);
    stream.once("close", closed);
    signal.addEventListener("abort", cancel, { once: true });
    const releaseGuard = guardWriteError(stream);
    try {
      ready = stream.write(line, (error) => {
        if (error) {
          finish(error);
          return;
        }
        if (!stream.destroyed) releaseGuard();
        written = true;
        if (ready) finish();
      });
      if (!ready && !signal.aborted) stream.once("drain", drain);
      else if (written) finish();
    } catch (error) {
      if (!stream.destroyed) releaseGuard();
      finish(error);
    }
  });
}
