// STEP 2 — Tool = JSON schema (what the model sees) + a function (what WE run).
// The model never executes anything. It only *asks*; the harness does the work.
import type Anthropic from "@anthropic-ai/sdk";

export interface Tool {
  name: string;
  description: string;
  input_schema: Anthropic.Tool["input_schema"];
  run(input: any): Promise<string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const tools: Tool[] = [
  {
    name: "get_time",
    description: "Get the current date and time in ISO format.",
    input_schema: { type: "object", properties: {} },
    async run() {
      return new Date().toISOString();
    },
  },
  {
    // Deliberately slow, so parallel execution is visible in the demo.
    name: "get_weather",
    description: "Get the current weather for a city (fake data, takes ~1s).",
    input_schema: {
      type: "object",
      properties: { city: { type: "string", description: "City name" } },
      required: ["city"],
    },
    async run({ city }: { city: string }) {
      await sleep(1000);
      return `${city}: 22°C, partly cloudy`;
    },
  },
];

export const toolDefs: Anthropic.Tool[] = tools.map(({ name, description, input_schema }) => ({
  name,
  description,
  input_schema,
}));

export const toolsByName = new Map(tools.map((t) => [t.name, t]));
