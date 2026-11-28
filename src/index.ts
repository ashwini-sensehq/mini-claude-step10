// STEP 1 — REPL + one streaming API call + message history.
// Point to make: the API is STATELESS. We "remember" only because we resend history.
import Anthropic from "@anthropic-ai/sdk";
import * as readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const MODEL = process.env.MINI_CLAUDE_MODEL ?? "claude-sonnet-5-5";
const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

// The ENTIRE conversation. Every turn we send all of it again.
const messages: Anthropic.MessageParam[] = [];

async function main() {
  const rl = readline.createInterface({ input, output });
  console.log(`mini-claude (${MODEL}) — type /exit to quit\n`);

  while (true) {
    let line: string;
    try {
      line = (await rl.question("> ")).trim();
    } catch {
      break; // stdin closed (Ctrl-D / piped input ended)
    }
    if (!line) continue;
    if (line === "/exit") break;

    messages.push({ role: "user", content: line });

    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: 2048,
      system: "You are mini-claude, a concise assistant.",
      messages, // <-- full history, every time
    });

    stream.on("text", (t) => process.stdout.write(t));
    const final = await stream.finalMessage();
    process.stdout.write("\n\n");

    messages.push({ role: "assistant", content: final.content });
    if (process.env.DEBUG) console.error(`[history: ${messages.length} msgs]`);
  }
  rl.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
