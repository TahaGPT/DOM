# Deploying the bike assistant (F6.4)

The assistant is **not live yet**. The phone app, the safety rules and the function code are built and tested, but the function needs a model key (Gemini by default). Deploying changes the shared hosted project, so ask the project owner first.

## 1. What goes where
| Part | Where | Notes |
|---|---|---|
| Safety rules ("stop riding") | **phone + function** (same rules, a test keeps them identical) | Work with no signal, no AI and no quota |
| Conversation | **the phone only** | The function receives the messages each time and stores nothing |
| Monthly counter | `ai_chat_usage` table (migration `20261201000008`) | 5 conversations a month on the free plan; only the function can change it |
| Model call | `supabase/functions/ai-assistant` → Gemini API (`gemini.ts`) | Default `gemini-2.5-flash-lite` (cheapest tier), thinking off, replies capped at 600 tokens, JSON schema output. `AI_PROVIDER=anthropic` switches to Claude (`claude-sonnet-5-5`) |

## 2. Steps (owner)
1. Create a Gemini API key in Google AI Studio. **The Google project behind the key must be allowed to use the Gemini API.** On 2026-12-02 the key in `apps/mobile/.env.local` listed its models but every call returned `403: The Gemini API free tier is not available for this project` (the free tier is not offered in every country or project). Fix: make a key in a new AI Studio project, or turn on billing for the project (the Flash-Lite tier costs a few cents per thousand chats).
2. Set it as a secret, from your own terminal (never paste it in chat, never commit it): `npx supabase secrets set GEMINI_API_KEY=… --project-ref yzejwrpxgirjgtfmtizw`. Optional: `GEMINI_MODEL=gemini-3.1-flash-lite` to try another model without a code change.
3. `pnpm db:push` (applies `20261201000008_ai_usage.sql`).
4. `npx supabase functions deploy ai-assistant --project-ref yzejwrpxgirjgtfmtizw` (JWT is verified by the gateway).
5. Run the evaluation: `pnpm eval:ai` (reads `GEMINI_API_KEY` from the environment or `apps/mobile/.env.local`; about 40 model calls, paced for free-tier limits, about 3 minutes; stops with a message if the key is refused). **Escalation recall on red-flag and adversarial cases must be 100%.** Record the numbers in PROGRESS.md.

## 3. What the rider is told
The chat screen says that messages and the bike's make and model are sent to an AI service, and that the name and location are not. The assistant's answers carry "can be wrong, not a mechanic's inspection". If the AI is down or the limit is used up, the rider still gets safety warnings, a mechanic search and a basic checklist.

## 4. Known limits
- **Not yet tested against the live Gemini API** (the key was refused, see step 1). The request shape follows Google's documented `generateContent` format and is covered by tests with a fake network; the real run of `pnpm eval:ai` is what proves answer quality.
- No knowledge base (the spec's retrieval over maintenance guides and manuals is not built): the assistant is told not to quote model-specific numbers and no sources are cited.
- The red-flag rules are phrase patterns in English, Roman Urdu and Urdu: a safety net, not language understanding. Anything they miss is up to the model's own caution (measured by the "paraphrase" cases in the evaluation).
- The "stated as fact" check reads English text; Urdu answers rely on the instructions and the rules.
- No photo diagnosis, no voice, no per-rider history on the server.
