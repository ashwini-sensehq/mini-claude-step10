import * as fs from "node:fs";
import * as path from "node:path";

export const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", ".next", "__pycache__"]);

/** Resolve a model-supplied path against the working directory. */
export function resolvePath(p: string): string {
  return path.resolve(process.cwd(), p);
}

/** Recursively list files under `root`, skipping junk directories. */
export function* walk(root: string): Generator<string> {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!IGNORED_DIRS.has(e.name)) yield* walk(path.join(root, e.name));
    } else if (e.isFile()) {
      yield path.join(root, e.name);
    }
  }
}

/** Convert a glob (**, *, ?, {a,b}) into a RegExp. Node 18 has no fs.glob. */
export function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") { i++; re += "(?:.*/)?"; } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "{") re += "(?:";
    else if (c === "}") re += ")";
    else if (c === ",") re += "|";
    else re += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}
