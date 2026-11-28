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
