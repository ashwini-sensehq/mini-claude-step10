// STEP 2 — THE AGENT LOOP. This file is the heart of every coding agent.
//
//   while model asks for tools:
//       run the tools  ->  append results  ->  call the model again
//
// Nothing else is magic.
import type Anthropic from "@anthropic-ai/sdk";
import { toolDefs, toolsByName } from "./tools.js";

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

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
      max_tokens: 4096,
      system,
      tools: toolDefs,
      messages,
    });
    stream.on("text", (t) => process.stdout.write(t));
    const response = await stream.finalMessage();
    messages.push({ role: "assistant", content: response.content });

    console.log(dim(`\n   stop_reason = ${response.stop_reason}`));

    // Model is done talking -> hand control back to the user.
    if (response.stop_reason !== "tool_use") return;

    // The model may request SEVERAL tools in one turn. They are independent,
    // so we run them concurrently (this is why Claude Code feels fast).
    const calls = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    const started = Date.now();
    const results = await Promise.all(
      calls.map(async (call): Promise<Anthropic.ToolResultBlockParam> => {
        console.log(dim(`   → tool_use ${call.name}(${JSON.stringify(call.input)})`));
        const tool = toolsByName.get(call.name);
        if (!tool) {
          return { type: "tool_result", tool_use_id: call.id, content: `Unknown tool: ${call.name}`, is_error: true };
        }
        try {
          const out = await tool.run(call.input);
          console.log(dim(`   ← ${call.name}: ${out.slice(0, 80)}`));
          return { type: "tool_result", tool_use_id: call.id, content: out };
        } catch (e: any) {
          // Errors go BACK TO THE MODEL so it can recover, not crash the loop.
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
