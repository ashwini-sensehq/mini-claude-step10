import { spawn } from "node:child_process";
import type { Tool } from "./types.js";

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_CHARS = 20_000;

/** Keep the head and tail of long output — the start has context, the end has the error. */
function truncate(s: string): string {
  if (s.length <= MAX_OUTPUT_CHARS) return s;
  const half = MAX_OUTPUT_CHARS / 2;
  return `${s.slice(0, half)}\n\n[... ${s.length - MAX_OUTPUT_CHARS} chars truncated ...]\n\n${s.slice(-half)}`;
}

export const bash: Tool = {
  name: "bash",
  readOnly: false,
  description:
    "Run a shell command in the working directory and return combined stdout+stderr and the exit code. " +
    "Use for running tests, git, builds, etc. Don't use it for reading/searching files — use the dedicated tools. " +
    `Commands time out after ${DEFAULT_TIMEOUT_MS / 1000}s by default.`,
  input_schema: {
    type: "object",
    properties: {
      command: { type: "string" },
      timeout_ms: { type: "number", description: `Optional timeout, max ${MAX_TIMEOUT_MS}` },
    },
    required: ["command"],
  },
  run({ command, timeout_ms = DEFAULT_TIMEOUT_MS }) {
    const timeout = Math.min(timeout_ms, MAX_TIMEOUT_MS);
    return new Promise((resolve) => {
      const child = spawn("bash", ["-c", command], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      let timedOut = false;
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (out += d));
      const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeout);
      child.on("close", (code) => {
        clearTimeout(timer);
        const note = timedOut ? `\n[killed: exceeded ${timeout / 1000}s timeout]` : "";
        // A non-zero exit is NOT a harness error — it's information (e.g. a failing test).
        resolve(`${truncate(out).trimEnd()}${note}\n[exit code: ${code ?? "none"}]`);
      });
      child.on("error", (e) => { clearTimeout(timer); resolve(`Failed to start: ${e.message}\n[exit code: 127]`); });
    });
  },
};
