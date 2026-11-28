import * as fs from "node:fs";
import * as path from "node:path";
import type { Tool } from "./types.js";
import { globToRegExp, resolvePath, walk } from "./fsutil.js";

const MAX_MATCHES = 100;

export const grep: Tool = {
  name: "grep",
  readOnly: true,
  description: "Search file contents with a regular expression. Returns 'file:line: text'.",
  input_schema: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "JavaScript regular expression" },
      path: { type: "string", description: "Directory or file to search (default: working directory)" },
      glob: { type: "string", description: "Only search files matching this glob, e.g. '**/*.ts'" },
      case_insensitive: { type: "boolean" },
    },
    required: ["pattern"],
  },
  async run({ pattern, path: p = ".", glob, case_insensitive }) {
    let re: RegExp;
    try {
      re = new RegExp(pattern, case_insensitive ? "i" : "");
    } catch (e: any) {
      throw new Error(`Invalid regex '${pattern}': ${e.message}`);
    }
    const root = resolvePath(p);
    const files = fs.statSync(root).isFile() ? [root] : [...walk(root)];
    const base = fs.statSync(root).isFile() ? path.dirname(root) : root;
    const globRe = glob ? globToRegExp(glob) : null;
    const out: string[] = [];
    let total = 0;
    for (const f of files) {
      const rel = path.relative(base, f);
      if (globRe && !globRe.test(rel)) continue;
      let text: string;
      try { text = fs.readFileSync(f, "utf8"); } catch { continue; }
      if (text.includes("\0")) continue; // skip binary
      text.split("\n").forEach((line, i) => {
        if (re.test(line)) {
          total++;
          if (out.length < MAX_MATCHES) out.push(`${rel}:${i + 1}: ${line.trim().slice(0, 200)}`);
        }
      });
    }
    if (!total) return `No matches for /${pattern}/.`;
    return total > MAX_MATCHES ? `${out.join("\n")}\n\n[${total - MAX_MATCHES} more matches; narrow the pattern or path]` : out.join("\n");
  },
};
