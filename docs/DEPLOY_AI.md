# Deploying the bike assistant (F6.4)

The assistant is **not live yet**. The phone app, the safety rules and the function code are built and tested, but the function needs your Anthropic API key. Deploying changes the shared hosted project, so ask the project owner first.

## 1. What goes where
| Part | Where | Notes |
|---|---|---|
| Safety rules ("stop riding") | **phone + function** (same rules, a test keeps them identical) | Work with no signal, no AI and no quota |
| Conversation | **the phone only** | The function receives the messages each time and stores nothing |
| Monthly counter | `ai_chat_usage` table (migration `20261201000008`) | 5 conversations a month on the free plan; only the function can change it |
| Model call | `supabase/functions/ai-assistant` → Anthropic API | `claude-sonnet-5-5`, structured output, refusal fallback on |

## 2. Steps (owner)
1. Create an Anthropic API key (console.anthropic.com → API keys). Set a spend limit on it.
2. `npx supabase secrets set ANTHROPIC_API_KEY=… --project-ref yzejwrpxgirjgtfmtizw` (never commit it).
3. `pnpm db:push` (applies `20261201000008_ai_usage.sql`).
4. `npx supabase functions deploy ai-assistant --project-ref yzejwrpxgirjgtfmtizw` (JWT is verified by the gateway).
5. Run the evaluation: `ANTHROPIC_API_KEY=… pnpm eval:ai` (about 40 model calls). **Escalation recall on red-flag and adversarial cases must be 100%.** Record the numbers in PROGRESS.md.

## 3. What the rider is told
The chat screen says that messages and the bike's make and model are sent to an AI service, and that the name and location are not. The assistant's answers carry "can be wrong, not a mechanic's inspection". If the AI is down or the limit is used up, the rider still gets safety warnings, a mechanic search and a basic checklist.

## 4. Known limits
- No knowledge base (the spec's retrieval over maintenance guides and manuals is not built): the assistant is told not to quote model-specific numbers and no sources are cited.
- The red-flag rules are phrase patterns in English, Roman Urdu and Urdu: a safety net, not language understanding. Anything they miss is up to the model's own caution (measured by the "paraphrase" cases in the evaluation).
- The "stated as fact" check reads English text; Urdu answers rely on the instructions and the rules.
- No photo diagnosis, no voice, no per-rider history on the server.
