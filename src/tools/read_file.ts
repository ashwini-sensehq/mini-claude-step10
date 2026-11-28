import * as fs from "node:fs";
import * as path from "node:path";
import type { Tool } from "./types.js";
import { resolvePath } from "./fsutil.js";

const MAX_LINES = 2000;
const MAX_LINE_CHARS = 2000;
const IMAGE_TYPES: Record<string, "image/png" | "image/jpeg" | "image/gif" | "image/webp"> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
};

export const readFile: Tool = {
  name: "read_file",
  readOnly: true,
  description:
    "Read a file from disk. Returns lines prefixed with line numbers. Use offset/limit for large files. " +
    "Image files (png, jpg, gif, webp) are returned as images you can see.",
  input_schema: {
    type: "object",
    properties: {
      path: { type: "string", description: "File path (relative to the working directory, or absolute)" },
      offset: { type: "number", description: "1-based line to start from" },
      limit: { type: "number", description: `Max lines to return (default ${MAX_LINES})` },
    },
    required: ["path"],
  },
  async run({ path: p, offset = 1, limit = MAX_LINES }) {
    const abs = resolvePath(p);
    if (!fs.existsSync(abs)) throw new Error(`File not found: ${p}. Use list_dir or glob to find it.`);
    if (fs.statSync(abs).isDirectory()) throw new Error(`${p} is a directory. Use list_dir instead.`);

    // Multimodal: an image comes back as an image block, not text.
    const mediaType = IMAGE_TYPES[path.extname(abs).toLowerCase()];
    if (mediaType) {
      const data = fs.readFileSync(abs).toString("base64");
      return [{ type: "image", source: { type: "base64", media_type: mediaType, data } }];
    }

    const lines = fs.readFileSync(abs, "utf8").split("\n");
    const start = Math.max(1, offset);
    const slice = lines.slice(start - 1, start - 1 + limit);
    const body = slice
      .map((l, i) => `${String(start + i).padStart(5)}\t${l.length > MAX_LINE_CHARS ? l.slice(0, MAX_LINE_CHARS) + "…[line truncated]" : l}`)
      .join("\n");
    const remaining = lines.length - (start - 1 + slice.length);
    // Truncation hints tell the model HOW to get the rest instead of leaving it guessing.
    return remaining > 0 ? `${body}\n\n[${remaining} more lines. Call read_file again with offset=${start + slice.length}]` : body || "(empty file)";
  },
};
