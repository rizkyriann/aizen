import { randomBytes } from "node:crypto";
import type { Config } from "../config.js";
import { encode } from "./encoding.js";

type Limits = NonNullable<Config["decoding"]>;
export type ChallengeState =
  | { status: "open"; expected: string; remaining: number; encoded: ReturnType<typeof encode> }
  | { status: "solved" | "exhausted" };
export type DecodingEvent = "issued" | "incorrect" | "solved" | "exhausted";

// One optional synthetic label per secure session. Only server-generated data
// is transformed; submissions are compared literally and never retained.
export function advance(previous: ChallengeState | undefined, limits: Limits, answer?: string, lastDecode?: readonly string[]):
  { state: ChallengeState; event?: DecodingEvent } {
  if (!previous) {
    const expected = randomBytes(8).toString("hex");
    return { state: { status: "open", expected, encoded: encode(expected, limits.maxLayers, lastDecode),
      remaining: limits.maxAttempts }, event: "issued" };
  }
  if (previous.status !== "open" || answer === undefined) return { state: previous };
  if (answer === previous.expected) return { state: { status: "solved" }, event: "solved" };
  if (previous.remaining === 1) return { state: { status: "exhausted" }, event: "exhausted" };
  return { state: { ...previous, remaining: previous.remaining - 1 }, event: "incorrect" };
}

export function present(state: ChallengeState) {
  if (state.status !== "open") return { status: state.status };
  return { status: state.status, remaining: state.remaining, ...state.encoded, answerHeader: "X-Aizen-Answer" };
}
