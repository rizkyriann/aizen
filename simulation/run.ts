import { createDriver } from "./driver.js";

const driver = createDriver();
const handle = driver.start("orchid", "sample", 2);
const first = driver.current(handle);
if (first.status === "active") {
  console.log(first.resource, first.clue);
  const second = driver.submit(handle, first.challenge.id, "S1");
  if (second.status === "active") {
    console.log(second.resource, second.clue);
    console.log(driver.submit(handle, second.challenge.id, "S2"));
  }
}
driver.close(handle);
