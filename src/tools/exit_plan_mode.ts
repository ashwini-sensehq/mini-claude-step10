// STEP 10 — the only way OUT of plan mode is for the model to PROPOSE a plan and a human to approve it.
import type { Tool } from "./types.js";
import { perm } from "../permissions.js";
import { ask, bold, green, yellow } from "../ui.js";

export const exitPlanMode: Tool = {
  name: "exit_plan_mode",
  readOnly: true, // it changes no files itself; the approval prompt below is the gate
  description:
    "Plan mode only. Present your finished implementation plan to the user for approval. " +
    "Call this once you have explored the code and have a concrete plan. Do not start editing before it is approved.",
  input_schema: {
    type: "object",
    properties: { plan: { type: "string", description: "The plan, in markdown: files to change and why, in order" } },
    required: ["plan"],
  },
  async run({ plan }) {
    console.log(bold("\n📋 Proposed plan\n") + plan + "\n");
    const a = (await ask(yellow("Approve? [y]es, auto-accept edits / [m]anual approval of each edit / or type feedback to revise  > "))).trim();
    if (/^y(es)?$/i.test(a)) { perm.mode = "acceptEdits"; console.log(green("plan approved → mode: acceptEdits\n")); return "Plan approved. Plan mode is off; you may now edit files and run commands. Implement the plan."; }
    if (/^m(anual)?$/i.test(a)) { perm.mode = "default"; console.log(green("plan approved → mode: default\n")); return "Plan approved. Plan mode is off; the user will approve each action. Implement the plan."; }
    // Anything else is feedback: stay in plan mode and let the model revise.
    return `The user did NOT approve the plan.${a && !/^n(o)?$/i.test(a) ? ` Feedback: ${a}` : ""} You are still in plan mode. Revise the plan and call exit_plan_mode again.`;
  },
};
