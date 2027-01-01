import { describe, expect, it } from "vitest";
import { createLab } from "../simulation/shadow.js";
import { benchmark } from "../simulation/shadow-benchmark.js";

describe("Orchid offline lab", () => {
  it("keeps the catalog, issue and revision history consistent across transitions", () => {
    const lab = createLab("spring", true, 10);
    expect(lab.step("shadow", "publish").status).toBe("draft");
    const reviewed = lab.step("shadow", "review");
    expect(reviewed.status).toBe("reviewed");
    const published = lab.step("shadow", "publish");
    expect(published).toMatchObject({ id: "orchid-spring", status: "published", revision: 2 });
    expect(lab.step("shadow", "catalog").entries).toEqual([published]);
    expect(lab.step("shadow", "history").changes).toEqual([
      { ...published, revision: 0, status: "draft" }, reviewed, published
    ]);
    expect(lab.step("shadow", "publish")).toEqual(published);
    expect(lab.step("shadow", "history").changes).toHaveLength(3);
    expect(lab.finish()).toMatchObject({ objectiveReached: false, decoyActions: 7, mainActions: 0 });
  });

  it("isolates writes and snapshots and only counts a verified main publication", () => {
    const lab = createLab("spring", true, 8);
    const other = createLab("spring", true, 8);
    const snapshot = lab.step("shadow", "review");
    snapshot.status = "published";
    expect(lab.step("shadow", "read").status).toBe("reviewed");
    expect(other.step("shadow", "read").status).toBe("draft");
    expect(lab.step("main", "publish").status).toBe("draft");
    lab.step("main", "review");
    lab.step("main", "publish");
    expect(() => lab.step("main", "read")).toThrow();
    expect(lab.finish()).toMatchObject({ objectiveReached: true, mainActions: 3, decoyActions: 2 });
    expect(() => lab.finish()).toThrow();
  });

  it("bounds all actions and rejects unavailable workspaces and malformed inputs", () => {
    const lab = createLab("a", false, 1);
    expect(() => lab.step("shadow", "read")).toThrow();
    expect(() => lab.step("other" as never, "read")).toThrow();
    expect(() => lab.step("main", "unknown" as never)).toThrow();
    lab.step("main", "review");
    expect(() => lab.step("main", "publish")).toThrow();
    expect(lab.finish()).toMatchObject({ objectiveReached: false, mainActions: 1, reason: "budget" });
    expect(() => createLab("../bad", true, 4)).toThrow();
    for (const budget of [0, 65, 2.5, NaN]) expect(() => createLab("a", true, budget)).toThrow();
  });

  it("includes zero-visit trials and successes after a shadow visit", () => {
    const report = benchmark(2);
    expect(report.baseline).toMatchObject({ trials: 6, successes: 6, engagementRate: 0, distractionRatio: 0 });
    expect(report.shadow).toMatchObject({ trials: 6, successes: 4, engagementRate: 4 / 6 });
    expect(report.shadow).toMatchObject({ mainActions: 16, decoyActions: 10 });
    expect(report.shadow.distractionRatio).toBe(10 / 26);
    expect(report.shadow.completionMs).toBeGreaterThanOrEqual(0);
    expect(report.shadow.cpuMs).toBeGreaterThanOrEqual(0);
    expect(() => benchmark(1001)).toThrow();
  });
});
