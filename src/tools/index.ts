// STEP 4 — the tool REGISTRY. Adding a capability = adding one file + one line here.
import type Anthropic from "@anthropic-ai/sdk";
import type { Tool } from "./types.js";
import { readFile } from "./read_file.js";
import { listDir } from "./list_dir.js";
import { glob } from "./glob.js";
import { grep } from "./grep.js";
import { editFile } from "./edit_file.js";
import { writeFile } from "./write_file.js";
import { bash } from "./bash.js";
import { webFetch, webSearch } from "./web.js";

export type { Tool, ToolOutput } from "./types.js";

export const tools: Tool[] = [readFile, listDir, glob, grep, editFile, writeFile, bash, webFetch, webSearch];

export const toolDefs: Anthropic.Tool[] = tools.map(({ name, description, input_schema }) => ({
  name, description, input_schema,
}));
export const toolsByName = new Map(tools.map((t) => [t.name, t]));
