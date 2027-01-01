import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = process.platform === "win32" ? join(tmpdir(), "opencode") : tmpdir();
mkdirSync(root, { recursive: true });
const sandbox = mkdtempSync(join(root, "aizen-pack-"));
try {
  // A publish dry run propagates to child processes. Only the local pack
  // command needs to write an actual archive inside this temporary directory.
  const report = execFileSync(process.execPath, [
    process.env.npm_execpath, "pack", "--dry-run=false", "--json", "--ignore-scripts", "--pack-destination", sandbox
  ], { encoding: "utf8" });
  const [artifact] = JSON.parse(report);
  assert.equal(artifact.name, "@rizkyriann/aizen");
  assert.deepEqual(artifact.files.map(f => f.path).sort(), [
    "LICENSE", "README.md", "dist/express.d.ts", "dist/express.js", "dist/index.d.ts", "dist/index.js",
    "dist/telemetry.d.ts", "dist/telemetry.js", "package.json"
  ]);
  const target = join(sandbox, "node_modules", artifact.name);
  mkdirSync(target, { recursive: true });
  execFileSync("tar", ["-xf", artifact.filename, "-C", target, "--strip-components=1"], { cwd: sandbox });
  const pkg = JSON.parse(readFileSync(join(target, "package.json"), "utf8"));
  assert.equal(pkg.license, "MIT");
  assert.ok(!pkg.private);
  assert.equal(pkg.publishConfig.access, "public");
  assert.equal(pkg.publishConfig.tag, "alpha");
  for (const { path } of artifact.files.filter(file => file.path.startsWith("dist/"))) {
    assert.doesNotMatch(readFileSync(join(target, path), "utf8"), /simulation\/|DecodingChallenge|attempt_limit|seeded-scripted-diagnostic|Unavailable workspace/);
  }
  // Resolve the real exports in a clean consumer without Express installed.
  const verify = `
    import assert from "node:assert/strict";
    import { createAizen } from "@rizkyriann/aizen";
    import { expressAdapter } from "@rizkyriann/aizen/express";
    import { jsonLogger } from "@rizkyriann/aizen/telemetry";
    assert.equal(typeof jsonLogger, "function");
    await assert.rejects(import("@rizkyriann/aizen/simulation"), {code:"ERR_PACKAGE_PATH_NOT_EXPORTED"});
    await assert.rejects(import("@rizkyriann/aizen/shadow"), {code:"ERR_PACKAGE_PATH_NOT_EXPORTED"});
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
