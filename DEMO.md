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
