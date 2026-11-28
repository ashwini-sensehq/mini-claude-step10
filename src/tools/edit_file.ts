import * as fs from "node:fs";
import type { Tool } from "./types.js";
import { resolvePath } from "./fsutil.js";

export const editFile: Tool = {
  name: "edit_file",
  readOnly: false,
  description:
    "Edit a file by replacing an exact string. `old_string` must match the file exactly (including whitespace) " +
    "and be UNIQUE in the file — include enough surrounding context to make it unique, or set replace_all. " +
    "Prefer this over write_file for changing existing files.",
  input_schema: {
    type: "object",
    properties: {
      path: { type: "string" },
      old_string: { type: "string", description: "Exact text to replace" },
      new_string: { type: "string", description: "Replacement text" },
      replace_all: { type: "boolean", description: "Replace every occurrence (default false)" },
    },
    required: ["path", "old_string", "new_string"],
  },
  async run({ path: p, old_string, new_string, replace_all = false }) {
    const abs = resolvePath(p);
    if (!fs.existsSync(abs)) throw new Error(`File not found: ${p}. To create a new file use write_file.`);
    if (old_string === new_string) throw new Error("old_string and new_string are identical; nothing to change.");
    const text = fs.readFileSync(abs, "utf8");
    const count = text.split(old_string).length - 1;
    if (count === 0) throw new Error(`old_string not found in ${p}. Re-read the file and copy the text exactly.`);
    // Uniqueness is the safety rail: a vague match could silently edit the wrong place.
    if (count > 1 && !replace_all)
      throw new Error(`old_string matches ${count} places in ${p}. Add more surrounding context to make it unique, or set replace_all=true.`);
    const updated = replace_all ? text.split(old_string).join(new_string) : text.replace(old_string, () => new_string);
    fs.writeFileSync(abs, updated);
    return `Edited ${p}: replaced ${replace_all ? count : 1} occurrence(s).`;
  },
};
