// REPL. (Step 1: history + streaming. Step 2: the model call moved into agent.ts.)
import Anthropic from "@anthropic-ai/sdk";
import * as readline from "node:readline/promises";
import { runAgent, settings } from "./agent.js";
import { perm, type Mode } from "./permissions.js";
import { setReadline } from "./ui.js";
import { sandbox } from "./tools/fsutil.js";
import { stdin as input, stdout as output } from "node:process";

const MODEL = process.env.MINI_CLAUDE_MODEL ?? "claude-sonnet-5-5";
const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

// The ENTIRE conversation. Every turn we send all of it again.
const SYSTEM = `You are mini-claude, a concise coding assistant working in ${process.cwd()}. Use your tools to explore files rather than guessing. Call independent tools in the same turn.`;
const messages: Anthropic.MessageParam[] = [];

async function main() {
  const rl = readline.createInterface({ input, output });
  setReadline(rl);
  console.log(`mini-claude (${MODEL}) — type /exit to quit\n`);

  while (true) {
    let line: string;
    try {
      line = (await rl.question(perm.mode === "default" ? "> " : `[${perm.mode}] > `)).trim();
    } catch {
      break; // stdin closed (Ctrl-D / piped input ended)
    }
    if (!line) continue;
    if (line === "/exit") break;
    if (line.startsWith("/mode")) {
      const m = line.split(/\s+/)[1] as Mode;
      if (!["default", "acceptEdits", "bypass", "plan"].includes(m)) console.log(`usage: /mode default|acceptEdits|plan|bypass  (now: ${perm.mode})\n`);
      else { perm.mode = m; console.log(`permission mode: ${m}\n`); }
      continue;
    }
    if (line.startsWith("/sandbox")) {
      const [, what, state] = line.split(/\s+/);
      if (what === "os" && (state === "on" || state === "off")) sandbox.os = state === "on";
      else if (what === "paths" && (state === "on" || state === "off")) sandbox.enabled = state === "on";
      else console.log("usage: /sandbox os on|off   /sandbox paths on|off");
      console.log(`sandbox: paths=${sandbox.enabled ? "on" : "off"} os=${sandbox.os ? "on" : "off"}\n`);
      continue;
    }
    if (line === "/plan") {
      perm.mode = "plan";
      console.log("plan mode ON — the agent can read but not edit. It will propose a plan for your approval.\n");
      continue;
    }
    if (line === "/think") {
      settings.thinking = !settings.thinking;
      console.log(`extended thinking: ${settings.thinking ? "ON" : "OFF"}\n`);
      continue;
    }

    messages.push({ role: "user", content: line });

    await runAgent(client, MODEL, SYSTEM, messages);
    process.stdout.write("\n");

    if (process.env.DEBUG) console.error(`[history: ${messages.length} msgs]`);
  }
  rl.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
