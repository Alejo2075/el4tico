# Architecture

Next.js (App Router, TypeScript) deployed on AWS Amplify, Basic plan.

## Amplify capabilities used
| Capability | Use |
|---|---|
| SSR | every page, including the map, which is an SVG drawn on the server |
| Cache tags | serve traffic spikes from cache; purge changed content at once |
| Postgres and SQL migrations | all data, trust states, rounding, limits and points |
| Row Level Security and column grants | who can read and write what, including editors |
| Data API and client SDK | app reads and writes |
| Sign-in with email verification | publish, confirm and moderate |
| `service_role` from server code | screening and account deletion |
| `bedrock` integration | screens written text before it is published |
| Environments and pull request deployments | a preview with its own database for every change |
| Local stack | development and access-rule tests without cloud cost |

Not available on the Basic plan: gradual rollouts, custom web ACLs, point-in-time recovery.
Not offered by the service: scheduled jobs and realtime. Report age is computed at read time.

## Data
`reports`, `replies`, `reactions`, `profiles`, `follows`, `notifications`, `xp_ledger`,
`check_ins`, `alerts`, `officials`, `submissions` (private), `editors`. The feed is read
through the `report_feed` view, which derives the trust state.

## Publishing
1. A one-tap service notice (electricity, water and so on, no text) is published at once.
2. Anything with text is stored as `pending`.
3. The server screens it with Amazon Bedrock (Nova Micro). Only a clear "nothing sensitive"
   publishes it. Rights and strike damage reports are screened too, to flag them, but
   they are never published without the editor.
4. If the model is unavailable, the post stays pending until an editor decides.

## Photos
One optional photo per report, never on rights reports. The browser redraws it (at most 960 px),
the server strips any remaining JPEG metadata, allows 5 uploads per hour and stores it in a
private S3 bucket, one per environment. A report with a photo always waits for the editor.
`/media/<id>.jpg` serves only photos of published reports, and the app loads one on request.

## Accounts
Email and password, 10 characters or more, with email verification, which also stops the
sign-up form from revealing whether an address has an account. Limits per account: 10 reports
and 20 replies per hour, 5 private submissions per day. Deleting an account deletes
everything it posted.

Editors are rows in `public.editors`, added by the project owner:
`insert into public.editors (user_id) select id from auth."user" where email = '...';`

## Operations
- The Basic plan pauses a backend after 7 days without use. `.github/workflows/keep-alive.yml`
  requests a page every day; set the repository variable `SITE_URL` to the production URL.
- Bedrock and S3 are billed outside the plan.
- A new AWS account can have a Bedrock quota of zero. Ask AWS Support to restore the default
  quota for the screening model; until then every written post waits for the editor.

## Board
`debates`, `debate_members`, `debate_links` and `debate_messages`
(`migrations/*_board_debates.sql`). Membership changes only through database functions, which
check the host and the limits. There is no scheduler or live connection on this plan: the database
refuses writes to a closed debate, old ones are deleted when a new one is opened, and an open room
asks for new messages every 30 seconds while visible.
