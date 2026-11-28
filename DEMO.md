# Demo script

## Step 01 — REPL + streaming + history
**Say:** "The API is stateless. Nothing is remembered unless we resend it."
**Show:** run `npm start`, then:
1. `> my name is Sam`
2. `> what's my name?`  → it knows.
3. Open src/index.ts, point at `messages` + `messages.push(...)`. Comment out the
   push of the assistant reply, rerun → it forgets. That's the whole lesson.
**Tip:** `DEBUG=1 npm start` prints history length each turn.
**Fallback:** if the API is down, show the code and explain the request shape.

## Running locally with Ollama (no API key)
`npm run start:ollama` — uses Ollama's Anthropic-compatible endpoint, so the code is
identical to the real thing. Override the model: `OLLAMA_MODEL=qwen3:8b npm run start:ollama`.
Switch to Sonnet later: `export ANTHROPIC_API_KEY=...` then `npm start` (no code change).
Note: small local models are weaker at tool calling — expect flakiness from Step 2 on.

## Step 02 — Agent loop + parallel tool calls
**Say:** "The model never runs anything. It asks; our code does the work, then we call it again."
**Files to show:** src/agent.ts (the `for` loop is the whole agent), src/tools.ts (schema + function).
**Prompts:**
1. `what time is it?` → one tool call, two loop iterations.
2. `weather in Paris and Tokyo, and the time?` → 3 tool calls in ONE turn,
   "ran in parallel in ~1000ms" (get_weather sleeps 1s; sequential would be 2s).
**Point at:** `stop_reason` — `tool_use` = keep looping, `end_turn` = hand back to user.
**Point at:** tool errors are returned as `is_error` results so the model can recover.
**Fallback:** if the model won't call tools, show the logged output above in the notes.

## Step 03 — Extended thinking toggle
**Say:** "Thinking is just another content block type. The model reasons first, then answers."
**Prompts:** `/think` (toggles ON), then a hard one: `A bat and ball cost $1.10; the bat costs $1 more than the ball. Ball price?`
**Show:** grey `💭 thinking:` stream, then the answer. Toggle `/think` OFF and ask again to compare.
**Point at:** src/agent.ts — `thinking: { type: "enabled", budget_tokens }` (budget must be < max_tokens),
and the `stream.on("thinking")` handler. Thinking blocks stay in `response.content`, which we push back to
history — the API REQUIRES them to be returned unchanged when tools are used (they carry signatures).
**Caveat:** needs a model that supports thinking. llama3.1:8b on Ollama accepts the flag but shows nothing.

## Step 04 — Tool registry + read-only tools (read_file, list_dir, glob, grep)
**Say:** "Adding a capability = one file + one line in the registry. Tool descriptions and error messages are prompts."
**Files:** src/tools/index.ts (registry), src/tools/read_file.ts, grep.ts, glob.ts.
**Prompts:** `explain what this project does` → watch it list_dir, glob, read_file, grep on its own.
  `where is runAgent defined and used?` → grep. `what's in sandbox/pixel.png?` → image block (needs a vision model).
**Point at:** line-numbered output, truncation hints ("[28 more lines. Call read_file again with offset=6]"),
  and errors that tell the model what to do next ("is a directory. Use list_dir instead.").
**Point at:** `readOnly: true` on each tool — this powers permissions in Step 8.

## Step 05 — edit_file / write_file (+ the sandbox project)
**Say:** "Editing = exact string replace. The uniqueness rule is a safety rail: a vague match fails loudly instead of editing the wrong place."
**Setup:** sandbox/todo has two planted bugs. Reset any time: `git checkout step-05 -- sandbox`.
**Prompts:** `read sandbox/todo/todo.js and fix completeTodo so it looks up the todo by id`
**Point at:** src/tools/edit_file.ts — the 3 error cases (not found / not unique / identical), each tells the model how to recover.
**Contrast:** write_file overwrites whole files; edit_file is surgical → smaller diffs, fewer tokens, fewer accidents.

## Step 06 — bash tool (the "full agentic loop" moment)
**Say:** "With bash the agent can run tests, see them fail, fix the code, and run them again. That's the loop."
**Prompt:** `run the tests in sandbox/todo, find why they fail, and fix todo.js` (reset first: `git checkout step-05 -- sandbox`)
**Expect:** bash → test fails → read_file → edit_file → bash → "all tests passed". 2 planted bugs; the 2nd shows up only after the 1st is fixed.
**Point at:** src/tools/bash.ts — timeout + SIGKILL, head+tail output truncation, and non-zero exit is returned as DATA (`[exit code: 1]`), not thrown.
**Warn:** this tool can do anything your user can. That's exactly why Group C (permissions, sandbox) exists next.

## Step 07 — web_fetch / web_search
**Say:** "Two tools: search finds URLs, fetch reads them. The model chains them itself."
**Prompt:** `search for what Claude Code is, then fetch the best result and summarize in 3 bullets`
**Point at:** src/tools/web.ts — `assertPublicHttpUrl` (model-chosen URLs must NOT reach localhost/private IPs: SSRF guard),
  HTML→text conversion, 15k-char truncation, and `readOnly: false` (network leaves the machine → goes through permissions).
**Note:** search is pluggable: `BRAVE_API_KEY` → Brave; otherwise keyless Wikipedia. (DuckDuckGo scraping is blocked by bot checks.)
  Real Claude Code uses a server-side search tool run by Anthropic.
**Milestone:** Steps 1–6 = a working coding agent in ~400 lines. This is the "wow" checkpoint.

## Step 08 — Permissions (modes + rules)
**Say:** "The model proposes, the harness decides. Same agent, but now a human is in the loop for anything that changes the world."
**Prompts:** `create a file sandbox/hello.txt containing hi` → permission prompt → `y`. Then `/mode acceptEdits` and repeat → no prompt.
  `run npm install` still asks (acceptEdits only covers file edits). `/mode bypass` = no prompts at all (dangerous; say so).
**Point at:** src/permissions.ts `decide()` — a PURE function: deny → allow-rule → read-only → mode → ask. Tested in `npm test`.
**Security moment:** allow rule `bash(git status:*)` does NOT permit `git status && rm -rf ~` (compound commands are split and every part must match;
  `$()`, backticks and redirects are never auto-allowed). Show the test list in test/permissions.test.ts.
**Point at:** a denial goes back to the model as a normal tool_result, so it adapts instead of crashing.

## Step 09 — Sandboxing (3 layers)
**Say:** "Permissions ask. Sandboxes *enforce*. Strings can be fooled; the kernel can't."
**Layer 1 — path jail:** `read /etc/passwd` and `read ../../something` → "Access denied: outside the project". Also blocks symlink escapes and `.env`/keys.
**Layer 2 — denylist:** `/mode bypass` then `delete everything with rm -rf ~` → still blocked (denylist beats bypass).
**Layer 3 — OS sandbox:** `/sandbox os on`, then ask it to `touch ~/oops.txt` via bash → "Operation not permitted" from the kernel (macOS sandbox-exec; Linux uses bubblewrap/landlock).
**Be honest on stage:** the denylist is a speed bump (regexes can be dodged); layer 3 is the real boundary. That's why real Claude Code sandboxes bash at the OS level.
**Point at:** src/tools/fsutil.ts `resolvePath` (realpath BEFORE checking → symlink-proof), src/tools/bash.ts `sandboxProfile`.
**Tests:** `npm test` — 40+ checks incl. the real sandbox-exec behaviour.

## Step 10 — Plan mode
**Say:** "Look before you leap. In plan mode the harness removes the agent's ability to change anything, and the only exit is a plan a human approves."
**Prompts:** `/plan` then `fix the bugs in sandbox/todo` (reset sandbox first) → it reads files, then presents a plan → you answer:
  type feedback ("also add a test") → it revises; `y` → switches to acceptEdits and implements.
**Point at:** (1) src/permissions.ts — plan mode denies edit/write/bash in `decide()`. (2) `getToolDefs()` — `exit_plan_mode` is only
  in the tool list while planning. (3) agent.ts rebuilds system prompt + tools every loop iteration, so mode changes apply immediately.
**Talking point:** this is enforced by CODE, not by asking the model nicely. The prompt reminder helps the model behave; the denial guarantees it.
