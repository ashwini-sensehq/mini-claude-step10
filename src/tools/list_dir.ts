import * as fs from "node:fs";
import type { Tool } from "./types.js";
import { resolvePath } from "./fsutil.js";

export const listDir: Tool = {
  name: "list_dir",
  readOnly: true,
  description: "List the entries of a directory. Directories end with '/'.",
  input_schema: {
    type: "object",
    properties: { path: { type: "string", description: "Directory path (default: working directory)" } },
  },
  async run({ path: p = "." }) {
    const abs = resolvePath(p);
    if (!fs.existsSync(abs)) throw new Error(`Directory not found: ${p}`);
    if (!fs.statSync(abs).isDirectory()) throw new Error(`${p} is a file. Use read_file instead.`);
    const entries = fs.readdirSync(abs, { withFileTypes: true })
      .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
      .sort();
    return entries.join("\n") || "(empty directory)";
  },
};
