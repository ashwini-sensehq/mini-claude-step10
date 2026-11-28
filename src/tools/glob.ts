import * as fs from "node:fs";
import * as path from "node:path";
import type { Tool } from "./types.js";
import { globToRegExp, resolvePath, walk } from "./fsutil.js";

const MAX_RESULTS = 200;

export const glob: Tool = {
  name: "glob",
  readOnly: true,
  description: "Find files by name pattern, e.g. 'src/**/*.ts' or '*.{json,md}'. Newest files first.",
  input_schema: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Glob pattern, matched against paths relative to `path`" },
      path: { type: "string", description: "Directory to search (default: working directory)" },
    },
    required: ["pattern"],
  },
  async run({ pattern, path: p = "." }) {
    const root = resolvePath(p);
    const re = globToRegExp(pattern);
    const hits = [...walk(root)]
      .map((f) => path.relative(root, f))
      .filter((rel) => re.test(rel))
      .map((rel) => ({ rel, mtime: fs.statSync(path.join(root, rel)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    if (!hits.length) return `No files match '${pattern}' under ${p}.`;
    const shown = hits.slice(0, MAX_RESULTS).map((h) => h.rel).join("\n");
    return hits.length > MAX_RESULTS ? `${shown}\n\n[${hits.length - MAX_RESULTS} more results; narrow the pattern]` : shown;
  },
};
