import * as readline from "node:readline/promises";
import { PassThrough } from "node:stream";
import { toolsByName, getToolDefs } from "../src/tools/index.js";
import { decide, perm } from "../src/permissions.js";
import { setReadline } from "../src/ui.js";

let fail = 0;
const check = (l: string, ok: boolean) => { if (!ok) fail++; console.log(ok ? "ok  " : "FAIL", l); };
const t = (n: string) => toolsByName.get(n)!;

perm.mode = "default";
check("exit_plan_mode hidden outside plan mode", !getToolDefs().some((d) => d.name === "exit_plan_mode"));
perm.mode = "plan";
check("exit_plan_mode visible in plan mode", getToolDefs().some((d) => d.name === "exit_plan_mode"));
check("plan: read_file allowed", decide(t("read_file"), { path: "a" }).action === "allow");
check("plan: grep allowed", decide(t("grep"), { pattern: "a" }).action === "allow");
check("plan: edit_file DENIED", decide(t("edit_file"), { path: "a" }).action === "deny");
check("plan: write_file DENIED", decide(t("write_file"), { path: "a" }).action === "deny");
check("plan: bash DENIED", decide(t("bash"), { command: "npm i" }).action === "deny");
check("plan: allow-listed `git status` still OK", decide(t("bash"), { command: "git status" }).action === "allow");
check("plan: exit_plan_mode allowed", decide(t("exit_plan_mode"), { plan: "x" }).action === "allow");

const input = new PassThrough();
const rl = readline.createInterface({ input, output: new PassThrough() });
setReadline(rl);
const propose = async (reply: string) => {
  const p = t("exit_plan_mode").run({ plan: "1. edit todo.js" }) as Promise<string>;
  await new Promise((r) => setTimeout(r, 50)); input.write(reply + "\n"); return p;
};
let r = await propose("use find() instead");
check("feedback keeps plan mode + is relayed", perm.mode === "plan" && r.includes("did NOT approve") && r.includes("use find()"));
r = await propose("n");
check("'n' keeps plan mode", perm.mode === "plan" && r.includes("did NOT approve"));
r = await propose("y");
check("'y' -> acceptEdits", perm.mode === "acceptEdits" && r.includes("approved"));
perm.mode = "plan"; await propose("m");
check("'m' -> default (manual)", perm.mode === "default");
rl.close();
console.log(fail ? `\n${fail} FAILED` : "\nall passed"); process.exit(fail ? 1 : 0);
