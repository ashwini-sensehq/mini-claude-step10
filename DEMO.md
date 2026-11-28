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
