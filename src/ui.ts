// Tiny shared terminal helpers. The REPL owns the one readline interface; anything
// else that needs the user (permission prompts, later plan approval) asks through here.
import type * as readline from "node:readline/promises";

let rl: readline.Interface | null = null;
export const setReadline = (r: readline.Interface) => { rl = r; };

export async function ask(question: string): Promise<string> {
  if (!rl) throw new Error("readline not initialised");
  try { return (await rl.question(question)).trim(); } catch { return ""; } // EOF -> treated as "no"
}

export const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
export const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
export const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`;
export const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
export const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
