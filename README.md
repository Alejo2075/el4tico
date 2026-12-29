# EL4TICO

Community reporting and safety information for Cuba, built for bad connections.

**Mira. Publica. Confirma.** — See it. Post it. Confirm it.

EL4TICO helps people answer: what is happening, where, and how sure are we? It covers
blackouts and shortages, damage and urgent needs during the military strikes that began
on 28 December 2026, protests, detentions and rights abuses.

Stack: Next.js on AWS Amplify (hosting, Postgres, sign-in) with Amazon Bedrock and Amazon S3.

Status: in development. Features: one-tap and written reports, confirmations and trust
states, a light map, offline drafts, private "I am safe" links, official notices, an
officials registry with sources, profiles, replies and daily missions.

## Deployments

- A pull request builds a preview with its own database; the link appears on the pull request.
- Merging to `main` deploys to production.

## Run it locally

Needs Node.js 22.12+, a current AWS CLI (with `aws amplifygen3`) and Docker.

```sh
npm install
aws amplifygen3 local run
```

The local backend and the app start together; open the URL it prints.
Checks: `npm run lint && npm run typecheck && npm test && npm run build`.
With the local backend running, `npm run check:db` checks the database access rules.

- [Product](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Safety rules](docs/SAFETY.md)
- [Plan](docs/PLAN.md)
