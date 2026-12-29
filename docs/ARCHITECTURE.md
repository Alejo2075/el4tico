# Architecture

Next.js (App Router, TypeScript) deployed on AWS Amplify, Basic plan.

## Amplify capabilities used
| Capability | Use |
|---|---|
| SSR and streaming | fast first paint, streamed zone digest |
| ISR with cache tags | serve crisis traffic from cache; purge retracted content at once |
| Postgres and SQL migrations | all data and trust rules |
| Row Level Security | who can read and write what, including editors |
| Data API and client SDK | app reads and writes |
| Sign-in | publish, confirm and moderate |
| Postgres extensions | full-text search, `pg_trgm` and `vector` for duplicate reports |
| Environments | `preview` and `production`, each with its own data |
| Git and pull request deployments | a preview URL for every change |
| Instant rollback and skew protection | safe releases |
| Secrets, logs, metrics, managed firewall | operations |
| Local stack | development without cloud cost |
| `bedrock` and `s3` integrations | digest, personal-data screening, photos |

Not available on the Basic plan: gradual rollouts, custom web ACLs, point-in-time recovery.
Not offered by the service: scheduled jobs and realtime. Report age is computed at read time
and the client polls.

## Data
`reports`, `confirmations`, `check_ins`, `alerts`, `officials`, `official_incidents`,
`sources`, `submissions` (private), `moderation_actions`, `editors`.

## Accounts
Email and password, 10 characters or more. Email verification is off so that nobody has to give
a real address; a database limit of 10 reports per hour per account slows abuse.

## Operations
- The Basic plan pauses a backend after 7 days without use. A daily external request keeps it awake.
- Bedrock and S3 are billed outside the plan. Digests are cached per zone and time window.
