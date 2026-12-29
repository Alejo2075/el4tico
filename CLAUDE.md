# EL4TICO

Community reporting and safety information for Cuba, built for bad connections.
**Mira. Publica. Confirma.** Built for the AWS "Amplify Your Ideas" hackathon; deadline
15 January 2027, 23:59 PT.

Read before working:
- `docs/PRODUCT.md`: users, features, scope
- `docs/ARCHITECTURE.md`: stack and data
- `docs/SAFETY.md`: rules that override feature requests
- `docs/PLAN.md`: milestones and submission checklist

## Stack
- Next.js (App Router), React, TypeScript strict, Node.js 24+
- AWS Amplify Gen 3: `amplify.jsonc`, `aws amplifygen3`, Postgres, sign-in, Data API
- Amazon Bedrock and Amazon S3 through Amplify integrations

Use Gen 3 only. No Gen 2 (`ampx`, `define*`), CDK, SAM or console-made application resources.
Load the `aws-amplify` skill before Amplify work and check current docs before using any API.

## Commands
```sh
aws amplifygen3 local run                                   # backend and dev server
aws amplifygen3 local migration create --description "..."  # new schema change
aws amplifygen3 local migration apply
aws amplifygen3 local db lint                               # audit access policies
npm run lint && npm run typecheck && npm test && npm run build
npm run check:db                                            # access rules, local backend running
```

## Database
- Every schema change is a new file in `migrations/`. Never edit an applied one.
- Every new table gets grants, row level security and policies in the same migration.
- Never use `USING (true)` on private data or disable RLS to fix an error.
- Trust states, coordinate rounding and report expiry live in SQL, not only in the client.

## Code
- This Next.js version may differ from what you know: check `node_modules/next/dist/docs/`.
- Server Components by default; client components only for interaction.
- Integration variables and admin clients stay on the server.
- Every view handles loading, empty, error and offline.
- UI text goes through the i18n files, Spanish and English. Code and docs are in English.
- Keep it small: no dependency or abstraction without a present need.

## Low bandwidth
- Text before images. No video, no autoplay, no remote fonts.
- Paginate every list. Load the map only when the Mapa tab opens.
- A new client-side dependency needs a stated size cost.

## Design
Dark editorial: black background, light text, one accent color, flat dividers. Dark only.
No gradients, glassmorphism or oversized rounded cards. Mobile first and accessible.

## Safety
`docs/SAFETY.md` applies to code, seed data and demos. In particular:
- Never store or log exact coordinates.
- No feature that shows armed forces' positions or movements.
- Nothing about a named person becomes public without a source and editor approval.
- Demo data is invented, labeled as sample, and names no real person.

## Git
- `main` is production. Work on `feat/*`, `fix/*` or `docs/*`; merge through pull requests.
- Conventional commits, one logical change each.
- Never commit `.secrets/`, `.env*` or keys.

## Deployments
The repository is connected to Amplify. A pull request deploys to `preview` with its own database
branch; a push to `main` deploys to production. The Basic plan allows 10 backend branches, so
delete the branch of a merged pull request (ask first: it deletes that branch's data).

## Autonomy
Do without asking: commit, push feature branches, open pull requests, deploy to `preview`.

Ask first: merging to `main` or deploying to `production`, making the repository public,
creating billable AWS resources, or destroying data (`local reset`, `--allow-destroy`).

## Done means
Lint, typecheck, tests and build pass; the change was tried in the running app; docs are
updated if behavior changed.

## Hackathon evidence
When a skill or tool from the Agent Toolkit for AWS is used to build something, add a line
to `docs/AI_TOOLING.md`: date, skill, what it produced.
