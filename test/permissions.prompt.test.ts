// Drives the interactive y / a / n prompt with simulated keystrokes.
import * as readline from "node:readline/promises";
import { PassThrough } from "node:stream";
import { toolsByName } from "../src/tools/index.js";
import { authorize, perm } from "../src/permissions.js";
import { setReadline } from "../src/ui.js";

const input = new PassThrough();
const rl = readline.createInterface({ input, output: new PassThrough() });
setReadline(rl);
const bash = toolsByName.get("bash")!;
const answer = async (a: string, cmd: string) => {
  const p = authorize(bash, { command: cmd });
  await new Promise((r) => setTimeout(r, 50));
  input.write(a + "\n");
  return (await p).ok;
};
const results = [
  ["y allows once", await answer("y", "npm install") === true],
  ["n denies", await answer("n", "npm install") === false],
  ["always allows + remembers", await answer("a", "make build") === true && perm.allow.includes("bash")],
];
const next = await authorize(bash, { command: "anything" }); // no prompt now
results.push(["after 'always', no prompt", next.ok === true]);
for (const [l, ok] of results) console.log(ok ? "ok  " : "FAIL", l);
rl.close();
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
