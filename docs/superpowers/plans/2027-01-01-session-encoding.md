# Per-session Encoding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate one reversible ten-layer challenge per eligible session by default.

**Architecture:** Cache the encoded representation in open challenge state. Remember the last committed randomized recipe per store to prevent consecutive duplicates.

**Tech Stack:** Node.js >=22.12, TypeScript, Vitest.

**Spec:** [Session encoding](../specs/2027-01-01-session-encoding-design.md)

## Global Constraints

No new runtime dependencies. Maximum 1024 ASCII payload bytes, ten layers and three attempts. Preserve opt-in, secure continuity and telemetry redaction.

## Review Focus

- Explicit depths 1–3 retain their wire format.
- An incorrect answer changes only the attempt count.
- Repeated random choices cannot cause unbounded retries.
- Expired sessions receive fresh challenges.
- Timed-out requests do not commit recipe changes.

---

### Task 1: Generate and cache randomized challenges

**Files:** Modify `src/config.ts`, `src/sessions/decoding.ts`, `src/sessions/store.ts`, `tests/decoding.test.ts`, `README.md` and `docs/package-api.md`. Create `src/sessions/encoding.ts`.

**Interfaces:** `encode(expected: string, layers: number, previous?: readonly string[]): { payload: string; decode: string[] }`; `present(state: ChallengeState)` returns public fields only.

- [ ] Extend `tests/decoding.test.ts` with an independent decoder. Check `expect(challenge.decode).toHaveLength(10)`, `expect(Buffer.byteLength(challenge.payload)).toBeLessThanOrEqual(1024)` and successful submission. Exercise depths 1–10, reject 0 and 11, retain legacy vectors, and check retry stability, expiry and rollback. Force repeated choices and verify distinct consecutive recipes.
- [ ] Run `npm test -- tests/decoding.test.ts`; expect the default depth assertion to report three.
- [ ] Implement `encode` with bounded candidate selection. Alternate expanding and length-preserving operations, excluding the previous recipe's first operation on issuance. Use unpadded Base32 and Base64URL.
- [ ] Set `limit(input.maxLayers, 10)` and cache `encode` output at issuance in `advance`. Commit the previous recipe alongside the session after timeout checks. Keep answers private.
- [ ] Update both documentation examples and list decoding rules, compatibility and uniqueness scope. Preserve pre-existing README edits.
- [ ] Run `npm test`, `npm run typecheck` and `npm run build`; expect all to pass.
- [ ] Review the diff and commit only the feature changes.
