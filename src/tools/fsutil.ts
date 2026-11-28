import * as fs from "node:fs";
import * as path from "node:path";

export const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", ".next", "__pycache__"]);

// STEP 9 — SANDBOX STATE. File tools may only touch files under these roots.
export const sandbox = {
  enabled: true,
  roots: [process.cwd()],
  /** Also wrap `bash` in an OS-level sandbox (macOS sandbox-exec): writes outside the project fail. */
  os: false,
};

/** Files that commonly hold secrets: never readable/writable by the agent, even inside the project. */
const SENSITIVE = [/(^|\/)\.env(\..*)?$/, /\.pem$/, /\.key$/, /(^|\/)id_(rsa|ed25519|ecdsa)(\.pub)?$/, /(^|\/)\.ssh\//, /(^|\/)\.aws\/credentials$/, /(^|\/)\.npmrc$/];
export const isSensitive = (abs: string) => SENSITIVE.some((re) => re.test(abs));

/** realpath that also works for files that don't exist yet: resolve the deepest existing ancestor. */
function realpathLoose(abs: string): string {
  const rest: string[] = [];
  let cur = abs;
  while (!fs.existsSync(cur) && path.dirname(cur) !== cur) {
    rest.unshift(path.basename(cur));
    cur = path.dirname(cur);
  }
  return path.join(fs.realpathSync(cur), ...rest);
}

const within = (child: string, root: string) => child === root || child.startsWith(root + path.sep);

/**
 * Resolve a model-supplied path and enforce the sandbox.
 * Resolving SYMLINKS first matters: `project/link -> /etc` must not be a way out.
 */
export function resolvePath(p: string): string {
  const abs = path.resolve(process.cwd(), p);
  if (!sandbox.enabled) return abs;
  const real = realpathLoose(abs);
  const roots = sandbox.roots.map((r) => fs.realpathSync(r));
  if (!roots.some((r) => within(real, r)))
    throw new Error(`Access denied: ${p} is outside the project directory (${roots[0]}). You may only use paths inside it.`);
  if (isSensitive(real))
    throw new Error(`Access denied: ${p} looks like a secrets file (.env, keys, credentials). Ask the user instead.`);
  return abs;
}

/** Recursively list files under `root`, skipping junk directories and secrets. */
export function* walk(root: string): Generator<string> {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(root, e.name);
    if (e.isDirectory()) {
      if (!IGNORED_DIRS.has(e.name)) yield* walk(full);
    } else if (e.isFile() && !(sandbox.enabled && isSensitive(full))) {
      yield full;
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
