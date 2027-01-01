# Per-session encoding

Keep the optional adaptive directory challenge solvable while varying its recipe between sessions. Default to ten layers when enabled. Keep explicit depths 1–3 deterministic for existing clients; depths 4–10 use random recipes. Attempts remain capped at three.

## Approaches

Randomizing each request would repeat work and change the puzzle during retries. The selected approach generates once per session and retains the payload and decoding steps until closure or expiry. This trades bounded session memory for stable retries.

## Constraints

Use Node.js >=22.12 and no new runtime dependencies. Select with `crypto.randomInt` from Base64, Base64URL, hex, RFC 4648 Base32, reverse, ROT13, ROT47 and ASCII swap case. Separate self-inverse transformations with expanding encodings, avoid adjacent duplicates, and cap the ASCII payload at 1024 bytes. Consecutive randomized challenges in one store must have different recipes; global uniqueness is out of scope.

Keep `decode` in undo order and compare submissions literally. Never expose the expected answer or add payloads to telemetry. Preserve session rollback and expiry. The implementation may choose the sampling algorithm and internal cache representation.
