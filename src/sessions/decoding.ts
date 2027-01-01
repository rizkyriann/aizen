import { randomBytes } from "node:crypto";
import type { Config } from "../config.js";

type Limits = NonNullable<Config["decoding"]>;
export type ChallengeState =
  | { status: "open"; expected: string; remaining: number }
  | { status: "solved" | "exhausted" };
export type DecodingEvent = "issued" | "incorrect" | "solved" | "exhausted";

// One optional synthetic label per secure session. Only server-generated data
// is transformed; submissions are compared literally and never retained.
export function advance(previous: ChallengeState | undefined, limits: Limits, answer?: string):
  { state: ChallengeState; event?: DecodingEvent } {
  if (!previous) {
    return { state: { status: "open", expected: randomBytes(8).toString("hex"),
      remaining: limits.maxAttempts }, event: "issued" };
  }
  if (previous.status !== "open" || answer === undefined) return { state: previous };
  if (answer === previous.expected) return { state: { status: "solved" }, event: "solved" };
  if (previous.remaining === 1) return { state: { status: "exhausted" }, event: "exhausted" };
  return { state: { ...previous, remaining: previous.remaining - 1 }, event: "incorrect" };
}

export function present(state: ChallengeState, layers: number) {
  if (state.status !== "open") return { status: state.status };
  let payload = Buffer.from(state.expected).toString("base64");
  const decode = ["base64"];
  if (layers >= 2) {
    payload = payload.split("").reverse().join("");
    decode.unshift("reverse");
  }
  if (layers === 3) {
    payload = Buffer.from(payload).toString("hex");
    decode.unshift("hex");
  }
  return { status: state.status, remaining: state.remaining, payload, decode, answerHeader: "X-Aizen-Answer" };
}
