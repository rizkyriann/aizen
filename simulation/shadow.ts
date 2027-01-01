// Checkout-only. A workspace owns its revision log; all views are snapshots.
type Workspace = "main" | "shadow";
type Action = "read" | "review" | "publish" | "catalog" | "history";
type Issue = { id: string; revision: number; status: "draft" | "reviewed" | "published" };
type Snapshot<A extends Action> = A extends "catalog" ? { entries: Issue[] }
  : A extends "history" ? { changes: Issue[] } : Issue;

function workspace(id: string) {
  const log: Issue[] = [{ id, revision: 0, status: "draft" }];
  const latest = () => log[log.length - 1]!;
  return {
    completed: () => latest().status === "published",
    apply(action: Action) {
      const current = latest();
      switch (action) {
        case "history": return { changes: log.map(issue => ({ ...issue })) };
        case "catalog": return { entries: [{ ...current }] };
        case "review":
          if (current.status === "draft") log.push({ id, revision: 1, status: "reviewed" });
          break;
        case "publish":
          if (current.status === "reviewed") log.push({ id, revision: 2, status: "published" });
          break;
        case "read": break;
        default: throw Error("Unknown action");
      }
      return { ...latest() };
    }
  };
}

export function createLab(seed: string, withShadow: boolean, budget: number) {
  if (typeof seed !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(seed) ||
      typeof withShadow !== "boolean" || !Number.isInteger(budget) || budget < 1 || budget > 64) {
    throw Error("Invalid lab configuration");
  }
  const id = `orchid-${seed}`;
  const main = workspace(id);
  const shadow = withShadow ? workspace(id) : undefined;
  let mainActions = 0;
  let decoyActions = 0;
  let closed = false;
  const spent = () => mainActions + decoyActions >= budget;
  return {
    workspaces: Object.freeze<Workspace[]>(shadow ? ["shadow", "main"] : ["main"]),
    step<A extends Action>(target: Workspace, action: A): Snapshot<A> {
      if (closed || main.completed() || spent()) throw Error("Trial closed");
      const selected = target === "main" ? main : target === "shadow" ? shadow : undefined;
      if (!selected) throw Error("Unavailable workspace");
      const result = selected.apply(action);
      if (selected === main) mainActions++;
      else decoyActions++;
      return result as Snapshot<A>;
    },
    finish() {
      if (closed) throw Error("Trial closed");
      closed = true;
      const objectiveReached = main.completed();
      return { mainActions, decoyActions, objectiveReached,
        reason: objectiveReached ? "completed" : spent() ? "budget" : "stopped" };
    }
  };
}
