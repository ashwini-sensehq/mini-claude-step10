// STEP 8 — PERMISSIONS. The model proposes; the harness decides.
//
//   deny rule?  -> DENY            (always wins)
//   allow rule? -> ALLOW
//   read-only?  -> ALLOW
//   mode says so (acceptEdits / bypass)? -> ALLOW
//   otherwise   -> ASK the human   (allow once / always / deny)
import type { Tool } from "./tools/index.js";
import { ask, bold, yellow } from "./ui.js";

export type Mode = "default" | "acceptEdits" | "plan" | "bypass";

export const perm = {
  mode: "default" as Mode,
  // Rule syntax:  toolname            -> every call of that tool
  //               toolname(pattern)   -> calls whose main argument matches
  //   patterns:   "git diff:*" = prefix match; otherwise `*` is a wildcard.
  allow: ["bash(git status:*)", "bash(git diff:*)", "bash(git log:*)", "bash(ls:*)", "bash(pwd)"] as string[],
  deny: [] as string[],
};

const EDIT_TOOLS = new Set(["edit_file", "write_file"]);

/** The one argument a rule pattern is matched against. */
export const PLAN_MODE_PROMPT =
  "\n\n# PLAN MODE ACTIVE\nYou are in plan mode: you may read, search and fetch, but you CANNOT edit files or run commands. " +
  "Explore as needed, then call exit_plan_mode with a concrete, ordered plan (files to change and why). Do not attempt edits.";

export function primaryArg(toolName: string, input: any): string {
  switch (toolName) {
    case "bash": return String(input?.command ?? "");
    case "web_fetch": return String(input?.url ?? "");
    case "web_search": return String(input?.query ?? "");
    default: return String(input?.path ?? JSON.stringify(input ?? {}));
  }
}

function patternMatches(pattern: string, arg: string): boolean {
  if (pattern.endsWith(":*")) {
    const prefix = pattern.slice(0, -2);
    return arg === prefix || arg.startsWith(prefix + " ");
  }
  const re = new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
  return re.test(arg);
}

function parseRule(rule: string): { tool: string; pattern: string | null } | null {
  const m = /^(\w+)(?:\((.*)\))?$/.exec(rule.trim());
  return m ? { tool: m[1], pattern: m[2] ?? null } : null;
}

// Shell-aware matching. Without this, an allow rule `bash(npm test:*)` would happily
// run `npm test && rm -rf ~`. So: split compound commands, and allow only if EVERY part matches.
const splitCommands = (cmd: string) => cmd.split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean);
const hasShellTricks = (cmd: string) => /\$\(|`|>|<|\$\{/.test(cmd);

function matches(rule: string, toolName: string, input: any, kind: "allow" | "deny"): boolean {
  const r = parseRule(rule);
  if (!r || r.tool !== toolName) return false;
  if (r.pattern === null) return true;
  const arg = primaryArg(toolName, input);
  if (toolName !== "bash") return patternMatches(r.pattern, arg);
  const parts = splitCommands(arg);
  // deny: ANY sub-command matching is enough. allow: ALL must match, and no redirects/substitution.
  if (kind === "deny") return parts.some((p) => patternMatches(r.pattern!, p));
  return !hasShellTricks(arg) && parts.length > 0 && parts.every((p) => patternMatches(r.pattern!, p));
}

// STEP 9 — HARD DENYLIST. Checked before everything else, even in bypass mode.
// This is a speed bump against obvious disasters, NOT a security boundary (strings are easy to
// obfuscate). The real boundary is the OS sandbox (`/sandbox os on`).
const DANGEROUS: [RegExp, string][] = [
  [/\brm\s+(-\w*\s+)*-\w*[rR]\w*\s+(-\w+\s+)*(\/|~|\$HOME|\*)(\s|$)/, "recursive delete of /, ~ or *"],
  [/\bsudo\b/, "sudo"],
  [/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z)?sh\b/, "piping a download into a shell"],
  [/\bmkfs\b|\bdd\s+if=|>\s*\/dev\/(sd|disk|nvme)/, "disk-level write"],
  [/:\(\)\s*\{/, "fork bomb"],
  [/\bgit\s+push\b[^;&|]*(--force\b|\s-f\b)/, "force push"],
  [/\bchmod\s+(-\w+\s+)*[0-7]*777\s+\//, "chmod 777 on /"],
];
export function dangerousCommand(cmd: string): string | null {
  for (const [re, why] of DANGEROUS) if (re.test(cmd)) return why;
  return null;
}

export type Decision = { action: "allow" | "deny" | "ask"; reason: string };

/** Pure decision logic (no I/O), so it's easy to unit-test and to explain. */
export function decide(tool: Tool, input: any): Decision {
  if (tool.name === "bash") {
    const why = dangerousCommand(String(input?.command ?? ""));
    if (why) return { action: "deny", reason: `blocked by safety denylist (${why})` };
  }
  if (perm.deny.some((r) => matches(r, tool.name, input, "deny"))) return { action: "deny", reason: "matched a deny rule" };
  if (perm.mode === "bypass") return { action: "allow", reason: "bypass mode" };
  if (perm.allow.some((r) => matches(r, tool.name, input, "allow"))) return { action: "allow", reason: "matched an allow rule" };
  // Plan mode: look, but don't touch. (Network tools still go through the normal ask flow.)
  if (perm.mode === "plan" && ["edit_file", "write_file", "bash"].includes(tool.name))
    return { action: "deny", reason: "plan mode is read-only. Finish exploring, then call exit_plan_mode with your plan" };
  if (tool.readOnly) return { action: "allow", reason: "read-only tool" };
  if (perm.mode === "acceptEdits" && EDIT_TOOLS.has(tool.name)) return { action: "allow", reason: "acceptEdits mode" };
  return { action: "ask", reason: "needs approval" };
}

function describe(tool: Tool, input: any): string {
  if (tool.name === "bash") return `run command:  ${bold(input.command)}`;
  if (tool.name === "edit_file") return `edit ${bold(input.path)}\n     - ${String(input.old_string).split("\n")[0]}\n     + ${String(input.new_string).split("\n")[0]}`;
  if (tool.name === "write_file") return `write ${bold(input.path)} (${String(input.content).length} chars)`;
  return `${tool.name} ${JSON.stringify(input)}`;
}

/** Returns true if the call may proceed. Asks the human when the decision is "ask". */
export async function authorize(tool: Tool, input: any): Promise<{ ok: boolean; reason: string }> {
  const d = decide(tool, input);
  if (d.action === "allow") return { ok: true, reason: d.reason };
  if (d.action === "deny") return { ok: false, reason: `Denied: ${d.reason}` };

  console.log(yellow(`\n⚠  Permission needed: ${describe(tool, input)}`));
  const a = (await ask(yellow("   Allow? [y]es / [a]lways this tool / [n]o  > "))).toLowerCase();
  if (a === "a" || a === "always") {
    perm.allow.push(tool.name); // session-scoped rule
    return { ok: true, reason: "user allowed (always)" };
  }
  if (a === "y" || a === "yes") return { ok: true, reason: "user allowed" };
  return { ok: false, reason: "the user denied this action" };
}
