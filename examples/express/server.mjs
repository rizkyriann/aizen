import { example } from "./app.mjs";

const { app, decoys } = example(process.argv[2]);
const server = app.listen(Number(process.env.PORT ?? 3000), "127.0.0.1", () => {
  console.log(decoys?.status() ?? "Baseline: adapter absent");
  console.log(`Example listening on http://127.0.0.1:${server.address().port}`);
});
