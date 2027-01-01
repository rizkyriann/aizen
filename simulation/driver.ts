import { randomUUID } from "node:crypto";
import { services } from "../src/scenarios/services.js";
import { challenge, type DecodingChallenge } from "./challenges.js";

interface Node {
  id: string;
  title: string;
  links: readonly string[];
}

interface Session {
  seed: string;
  key: string;
  stages: number;
  started: number;
  touched: number;
  graph: Node[];
  node: Node;
  related: readonly string[];
  revision: number;
  stage: number;
  generated: number;
  item: DecodingChallenge;
  attempts: number;
  submissions: number;
  history: { stage: number; correct: boolean }[];
}

type Reason = "closed" | "expired" | "attempt_limit" | "complete" | "submission_limit";
export type Frame =
  | { status: "closed"; reason: Reason }
  | Pick<Session, "stage" | "revision" | "related" | "generated" | "attempts" | "submissions" | "history"> & {
      status: "active";
      resource: Pick<Node, "id" | "title">;
      clue: string;
      challenge: Omit<DecodingChallenge, "expectedResult"> & { id: string };
    };

function context(seed: string, key: string, revision: number) {
  const graph = services({ seed: JSON.stringify(["v1", seed, key, revision]) })
    .map(({ id, title, links }) => ({ id, title, links }));
  return { graph, node: graph[0]!, revision };
}

function advance(s: Session) {
  // Catalog links are already in deterministic seeded order.
  const related = s.node.links;
  if (related.length) s.node = s.graph.find(node => node.id === related[0])!;
  else Object.assign(s, context(s.seed, s.key, s.revision + 1));
  s.related = related;
  s.stage++;
  s.attempts = 0;
  s.item = challenge(s.seed, s.key, s.stage);
  s.generated++;
}

function project(handle: string, s: Session): Frame {
  const { id, title } = s.node;
  const { stage, revision, generated, attempts, submissions } = s;
  const { encoded, recipe } = s.item;
  return {
    status: "active", stage, revision, generated, attempts, submissions,
    resource: { id, title }, related: [...s.related],
    clue: `Revision ${revision}: decode the ${title} identifier in reverse recipe order.`,
    challenge: { id: `${handle}:${stage}`, encoded, recipe: [...recipe] },
    history: s.history.map(entry => ({ ...entry }))
  };
}

function expired(s: Session, time: number) {
  return time - s.touched >= 900000 || time - s.started >= 3600000;
}

export function createDriver(now: () => number = () => performance.now()) {
  const sessions = new Map<string, Session>();

  function finish(start: number) {
    const time = now();
    if (time - start >= 10) throw Error("Local step exceeded deadline");
    return time;
  }

  function start(seed: string, key: string, stages: number): string {
    const started = now();
    if (![seed, key].every(v => typeof v === "string" && v.length > 0 && v.length <= 128)
      || !Number.isInteger(stages) || stages < 1 || stages > 10000) throw RangeError("Invalid run");
    for (const [handle, s] of sessions) if (expired(s, started)) sessions.delete(handle);
    if (sessions.size >= 32) throw RangeError("Session limit");
    const handle = randomUUID();
    const session: Session = {
      seed, key, stages, started, touched: started, ...context(seed, key, 1), related: [],
      stage: 1, item: challenge(seed, key, 1), generated: 1, attempts: 0, submissions: 0, history: []
    };
    session.touched = finish(started);
    sessions.set(handle, session);
    return handle;
  }

  function step(handle: string, input?: { id: string; answer: string }): Frame {
    const started = now();
    const previous = sessions.get(handle);
    if (!previous) return { status: "closed", reason: "closed" };
    if (expired(previous, started)) {
      sessions.delete(handle);
      return { status: "closed", reason: "expired" };
    }

    // Replace nested state instead of mutating the committed snapshot.
    const s = { ...previous };
    let reason: Reason | undefined;
    if (input) {
      const correct = input.id === `${handle}:${s.stage}` && typeof input.answer === "string"
        && input.answer.length <= 6 && input.answer === s.item.expectedResult;
      s.history = [...s.history.slice(-15), { stage: s.stage, correct }];
      s.submissions++;
      s.attempts++;
      if (correct && s.stage === s.stages) reason = "complete";
      else if (!correct && s.attempts === 3) reason = "attempt_limit";
      else if (s.submissions >= 30000) reason = "submission_limit";
      else if (correct) advance(s);
    }
    const frame: Frame = reason ? { status: "closed", reason } : project(handle, s);
    s.touched = finish(started);
    if (reason) sessions.delete(handle);
    else sessions.set(handle, s);
    return frame;
  }

  return {
    start,
    current: (handle: string) => step(handle),
    submit: (handle: string, id: string, answer: string) => step(handle, { id, answer }),
    close(handle: string): void { sessions.delete(handle); }
  };
}
