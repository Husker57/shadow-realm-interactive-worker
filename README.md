# Shadow Realm Interactive Worker

Cloudflare Worker implementing the interactive narrative system for Shadow Realm (Tales of Desire characters: Elaina, Victor, Damian, Lenai).

## Features
- Persistent state model (choices, relationships, living characters)
- Multi-character scene generation
- Choice handling that updates state
- Autonomous advancement endpoint
- Ending detection from state
- Compatible with existing talk-API deployment pattern (GitHub → Worker)

## Deployment
1. Create a new GitHub repository.
2. Copy the contents of this folder into the repo.
3. Connect the repo to a Cloudflare Worker (same method as shadow-talk-api, gamblers-talk-api, etc.).
4. Add a KV namespace binding named `STATE`.
5. (Optional) Add an AI binding named `AI` for live generation. Without it the Worker returns structured fallback scenes for testing.

## Endpoints
- `POST /start` — Begin a new story instance. Body: `{ "subscriberId": "optional" }`
- `POST /turn` — Submit a choice. Body: `{ "subscriberId": "...", "choiceId": "1A" }`
- `GET /state?subscriberId=...` — Retrieve current state
- `POST /autonomous` — Advance living characters while subscriber is away. Body: `{ "subscriberId": "..." }`

## Trade Secret Notice
Prompt templates, state-update rules, and orchestration logic are confidential. Limit repository access.

## Next Practical Steps Already Included
- State model fully implemented
- Prompt construction that reads state
- Choice-to-state deltas
- Autonomous layer stub
- Ending candidate detection

Extend `applyChoice` and the prompt as you add more branches.
