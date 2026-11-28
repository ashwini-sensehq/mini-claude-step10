// STEP 2 — THE AGENT LOOP. This file is the heart of every coding agent.
//
//   while model asks for tools:
//       run the tools  ->  append results  ->  call the model again
//
// Nothing else is magic.
import type Anthropic from "@anthropic-ai/sdk";
import { getToolDefs, toolsByName } from "./tools/index.js";
import { authorize, perm, PLAN_MODE_PROMPT } from "./permissions.js";

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

// STEP 3 — runtime-toggleable settings (flipped by /think in the REPL).
export const settings = { thinking: false, thinkingBudget: 2048 };

export async function runAgent(
  client: Anthropic,
  model: string,
  system: string,
  messages: Anthropic.MessageParam[],
) {
  for (let turn = 1; ; turn++) {
    console.log(dim(`── loop iteration ${turn}: calling model (${messages.length} msgs) ──`));

    const stream = client.messages.stream({
      model,
      max_tokens: 4096, // must be > thinking budget
      // System prompt + tool list are rebuilt EVERY iteration: mode changes (e.g. plan approved) take effect immediately.
      system: perm.mode === "plan" ? system + PLAN_MODE_PROMPT : system,
      // Extended thinking: the model "reasons" in hidden blocks BEFORE answering.
      ...(settings.thinking && {
        thinking: { type: "enabled" as const, budget_tokens: settings.thinkingBudget },
      }),
      tools: getToolDefs(),
      messages,
    });
    // Thinking streams as its own block type, separate from the answer text.
    let thinkingShown = false;
    stream.on("thinking", (delta) => {
      if (!thinkingShown) process.stdout.write(dim("💭 thinking: "));
      thinkingShown = true;
      process.stdout.write(dim(delta));
    });
    stream.on("text", (t) => {
      if (thinkingShown) { process.stdout.write("\n\n"); thinkingShown = false; }
      process.stdout.write(t);
    });
    const response = await stream.finalMessage();
    // NOTE: response.content includes the thinking blocks (with signatures). When
    // tools are used, the API REQUIRES them to be passed back unchanged next turn.
    messages.push({ role: "assistant", content: response.content });

    console.log(dim(`\n   stop_reason = ${response.stop_reason}`));

    // Model is done talking -> hand control back to the user.
    if (response.stop_reason !== "tool_use") return;

    // The model may request SEVERAL tools in one turn. They are independent,
    // so we run them concurrently (this is why Claude Code feels fast).
    const calls = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    // Permission checks happen SEQUENTIALLY (a human can only answer one prompt at a time)...
    const approved = new Map<string, { ok: boolean; reason: string }>();
    for (const call of calls) {
      const tool = toolsByName.get(call.name);
      approved.set(call.id, tool ? await authorize(tool, call.input) : { ok: true, reason: "unknown tool" });
    }
    // ...but the approved calls then RUN in parallel.
    const started = Date.now();
    const results = await Promise.all(
      calls.map(async (call): Promise<Anthropic.ToolResultBlockParam> => {
        console.log(dim(`   → tool_use ${call.name}(${JSON.stringify(call.input)})`));
        const tool = toolsByName.get(call.name);
        if (!tool) {
          return { type: "tool_result", tool_use_id: call.id, content: `Unknown tool: ${call.name}`, is_error: true };
        }
        const verdict = approved.get(call.id)!;
        if (!verdict.ok) {
          // A refusal goes back to the model as a normal result so it can adapt (ask, try another way).
          console.log(dim(`   ✖ ${call.name}: ${verdict.reason}`));
          return { type: "tool_result", tool_use_id: call.id, content: `Permission denied: ${verdict.reason}. Do not retry the same action; ask the user how to proceed.`, is_error: true };
        }
        try {
          const out = await tool.run(call.input);
          const preview = typeof out === "string" ? out.replace(/\s+/g, " ").slice(0, 80) : "[non-text content]";
          console.log(dim(`   ← ${call.name}: ${preview}`));
          return { type: "tool_result", tool_use_id: call.id, content: out };
        } catch (e: any) {
          // Errors go BACK TO THE MODEL so it can recover, not crash the loop.
          console.log(dim(`   ✖ ${call.name} error: ${e.message}`));
          return { type: "tool_result", tool_use_id: call.id, content: `Error: ${e.message}`, is_error: true };
        }
      }),
    );
    if (calls.length > 1) {
      console.log(dim(`   ${calls.length} tools ran in parallel in ${Date.now() - started}ms`));
    }

    // Results go back as a USER message, each tied to its tool_use_id.
    messages.push({ role: "user", content: results });
  }
}
