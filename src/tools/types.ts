// A Tool = JSON schema (what the model sees) + a function (what WE run).
// The model never executes anything. It only *asks*; the harness does the work.
import type Anthropic from "@anthropic-ai/sdk";

// A tool may return plain text, or content blocks (e.g. an image).
export type ToolOutput = string | Anthropic.ToolResultBlockParam["content"];

export interface Tool {
  name: string;
  description: string;
  input_schema: Anthropic.Tool["input_schema"];
  /** Read-only tools can be auto-approved by the permission system (Step 8). */
  readOnly: boolean;
  run(input: any): Promise<ToolOutput>;
}
