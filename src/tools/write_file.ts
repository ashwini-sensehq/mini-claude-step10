import * as fs from "node:fs";
import * as path from "node:path";
import type { Tool } from "./types.js";
import { resolvePath } from "./fsutil.js";

export const writeFile: Tool = {
  name: "write_file",
  readOnly: false,
  description: "Create a new file, or completely overwrite an existing one. For small changes to existing files use edit_file.",
  input_schema: {
    type: "object",
    properties: { path: { type: "string" }, content: { type: "string", description: "Full file contents" } },
    required: ["path", "content"],
  },
  async run({ path: p, content }) {
    const abs = resolvePath(p);
    const existed = fs.existsSync(abs);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
    return `${existed ? "Overwrote" : "Created"} ${p} (${content.split("\n").length} lines).`;
  },
};
