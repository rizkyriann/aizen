import { example } from "./app.mjs";

const mode = process.argv[2] ?? "linked";
if (!["baseline", "disabled", "static", "linked", "service-linked", "adaptive"].includes(mode)) {
  throw Error("Choose baseline, disabled, static, linked, service-linked or adaptive");
}
const { app, decoys } = example(mode, process.env);
const server = app.listen(Number(process.env.PORT ?? 3000), "127.0.0.1", () => {
  console.log(decoys?.status() ?? "Baseline: adapter absent");
  console.log(`Example listening on http://127.0.0.1:${server.address().port}`);
});
