import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = process.platform === "win32" ? join(tmpdir(), "opencode") : tmpdir();
mkdirSync(root, { recursive: true });
const sandbox = mkdtempSync(join(root, "aizen-pack-"));
try {
  const report = execFileSync(process.execPath, [
    process.env.npm_execpath, "pack", "--json", "--ignore-scripts", "--pack-destination", sandbox
  ], { encoding: "utf8" });
  const [artifact] = JSON.parse(report);
  assert.deepEqual(artifact.files.map(f => f.path).sort(), [
    "README.md", "dist/express.d.ts", "dist/express.js", "dist/index.d.ts", "dist/index.js",
    "dist/telemetry.d.ts", "dist/telemetry.js", "package.json"
  ]);
  const target = join(sandbox, "node_modules", "aizen");
  mkdirSync(target, { recursive: true });
  execFileSync("tar", ["-xf", artifact.filename, "-C", "node_modules/aizen", "--strip-components=1"], { cwd: sandbox });
  for (const { path } of artifact.files.filter(file => file.path.startsWith("dist/"))) {
    assert.doesNotMatch(readFileSync(join(target, path), "utf8"), /simulation\/|DecodingChallenge|attempt_limit/);
  }
  // Resolve the real exports in a clean consumer without Express installed.
  const verify = `
    import assert from "node:assert/strict";
    import { createAizen } from "aizen";
    import { expressAdapter } from "aizen/express";
    import { jsonLogger } from "aizen/telemetry";
    assert.equal(typeof jsonLogger, "function");
    await assert.rejects(import("aizen/simulation"));
    const instance = createAizen({
      enabled: true, routing: {mode:"namespace", namespace:"/internal", ownershipReviewed:true}
    });
    assert.equal(instance.status().active, 5);
    assert.equal(typeof expressAdapter(instance), "function");
    assert.equal(instance.dispatch("/api/v1"), undefined);
    assert.equal(JSON.parse(instance.dispatch("/internal")?.body).title, "Project handbook");
    instance.disable();
    assert.equal(instance.dispatch("/internal"), undefined);
  `;
  execFileSync(process.execPath, ["--input-type=module", "-e", verify], { cwd: sandbox });
  console.log(`Verified ${artifact.filename} (${artifact.size} bytes, ${artifact.files.length} files).`);
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
