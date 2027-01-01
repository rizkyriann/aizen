import { expect, it } from "vitest";
import { createDriver, type Frame } from "../simulation/driver.js";
import { challenge, encode } from "../simulation/challenges.js";

function active(frame: Frame) {
  if (frame.status !== "active") throw Error(frame.reason);
  return frame;
}

it("encodes fixed ASCII fixtures, including every compound recipe", () => {
  const vectors = {
    base64: "UzE=", base32: "KMYQ====", hex: "5331", binary: "01010011 00110001",
    percent: "%53%31", rot13: "F1", caesar: "V1", decimal: "83 49",
    unicode: "\\u0053\\u0031", reverse: "1S", substitute: "H8"
  };
  for (const [name, result] of Object.entries(vectors)) {
    expect(encode("S1", [name as keyof typeof vectors])).toBe(result);
  }
  expect(encode("S1", ["reverse", "hex"])).toBe("3153");
  expect(encode("S1", ["rot13", "reverse", "percent"])).toBe("%31%46");
  expect(() => encode("S10000", ["binary", "binary", "binary"])).toThrow();
});

it("separates replay data from handles and isolates foreign and stale submissions", () => {
  const d = createDriver(() => 0);
  const a = d.start("test", "key", 6);
  const b = d.start("test", "key", 6);
  expect(a).not.toBe(b);
  const first = active(d.current(a));
  const other = active(d.current(b));
  expect(first.challenge).not.toHaveProperty("expectedResult");
  expect(first.challenge.id).not.toBe(other.challenge.id);
  expect({ ...first, challenge: { ...first.challenge, id: other.challenge.id } }).toEqual(other);
  expect(d.submit(a, other.challenge.id, "S1")).toMatchObject({ stage: 1, attempts: 1 });
  expect(d.current(b)).toEqual(other);
  const next = active(d.submit(a, first.challenge.id, "S1"));
  expect(next.related).toContain(next.resource.id);
  expect(d.submit(a, first.challenge.id, "S2")).toMatchObject({ stage: 2, attempts: 1 });
  expect(d.submit(a, other.challenge.id, "S2")).toMatchObject({ stage: 2, attempts: 2 });
  expect(d.current(b)).toEqual(other);
  expect(d.submit(a, next.challenge.id, "S2")).toMatchObject({ stage: 3, attempts: 0 });
  expect(d.submit(b, other.challenge.id, "S1")).toMatchObject({ resource: next.resource });
});

it("closes on third literal mismatch and cannot resume", () => {
  const d = createDriver(() => 0);
  const h = d.start("test", "key", 2);
  const { id } = active(d.current(h)).challenge;
  d.submit(h, id, "S1 ");
  d.submit(h, id, "S".repeat(4097));
  expect(d.submit(h, id, "s1")).toEqual({ status: "closed", reason: "attempt_limit" });
  expect(d.submit(h, id, "S1").status).toBe("closed");
});

it.each([100, 1000, 10000])("generates lazily and rolls revisions for %i stages", stages => {
  const d = createDriver(() => 0);
  const h = d.start("test", "key", stages);
  let frame = active(d.current(h));
  const generatedAtStart = frame.generated;
  expect(generatedAtStart).toBe(1);
  let previous = "";
  for (let stage = 1; stage <= stages; stage++) {
    const { challenge: item, history } = frame;
    expect(history.length).toBeLessThanOrEqual(16);
    expect(item.recipe.join()).not.toBe(previous);
    previous = item.recipe.join();
    expect(item.encoded.length).toBeLessThanOrEqual(4096);
    if (stage === 5) expect(frame.revision).toBe(2);
    if (stages === 10000) {
      d.submit(h, item.id, "");
      d.submit(h, item.id, "");
    }
    const result = d.submit(h, item.id, challenge("test", "key", stage).expectedResult);
    if (stage === stages) expect(result).toEqual({ status: "closed", reason: "complete" });
    else frame = active(result);
  }
  expect(frame.history).toHaveLength(16);
  expect(frame.submissions).toBe((stages - 1) * (stages === 10000 ? 3 : 1));
}, 15000);

it("limits admission, releases closed slots and expires idle and absolute sessions", () => {
  let time = 0;
  const d = createDriver(() => time);
  const start = () => d.start("test", "key", 2);
  for (const count of [0, 1.5, 10001]) expect(() => d.start("test", "key", count)).toThrow();
  const handles = Array.from({ length: 32 }, start);
  expect(start).toThrow();
  d.close(handles[0]!);
  expect(d.current(handles[0]!).status).toBe("closed");
  const h = start();
  for (time = 600000; time < 3600000; time += 600000) expect(d.current(h).status).toBe("active");
  expect(d.current(h).status).toBe("closed");
  const idle = start();
  time += 900000;
  expect(d.current(idle).status).toBe("closed");
});

it("rolls back a step that exceeds ten milliseconds", () => {
  let time = 0;
  let increment = 0;
  const d = createDriver(() => time += increment);
  const h = d.start("test", "key", 2);
  const before = active(d.current(h));
  increment = 11;
  expect(() => d.submit(h, before.challenge.id, "S1")).toThrow(/deadline/);
  increment = 0;
  expect(d.current(h)).toEqual(before);
});
