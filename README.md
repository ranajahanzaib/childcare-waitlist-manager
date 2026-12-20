# Waitlist, Managed

A childcare coordination workspace for tracking applications, reviewing placement offers and planning care. The development workspace contains entirely fictional households and providers.

![Household overview with placement decisions, weekly coverage and recent activity](docs/screenshots/overview.png)

## Explore the workspace

The household overview brings upcoming decisions and coverage gaps together. The following views show how families compare offers, plan coverage and manage private care circles.

| Offer comparison                                                                                      | Coverage calendar                                                                              |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [![Decision workspace](docs/screenshots/offer-comparison.png)](docs/screenshots/offer-comparison.png) | [![Coverage calendar](docs/screenshots/care-calendar.png)](docs/screenshots/care-calendar.png) |

The [care circles view](docs/screenshots/care-circles.png) shows private coordination. Screenshots show the locally seeded development workspace.

## Local development

Install Node.js 22 and pnpm. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm db:setup
pnpm dev
```

Open http://localhost:3000. Without a database URL, development uses a persistent embedded PostgreSQL database in `.data/pglite`. Run migrations and seed before starting the server. Embedded storage supports one process at a time: stop the server before running database scripts.

Demo accounts: `parent@waitlist.local`, `provider@waitlist.local`, `admin@waitlist.local`. Password: `Demo-Workspace-2026!`. Sign in at /login for the provider or admin portal. The development dashboard signs into the fictional parent account when no session exists. Set `DEMO_ENABLED=false` to disable the dashboard fallback.

### PostgreSQL

```sh
docker compose up -d
cp .env.example .env.local
pnpm migrate
pnpm seed
pnpm dev
```

For scripts, export DATABASE_URL in your shell or load the environment file using your shell's environment loader. Next.js loads .env.local automatically. Stop the embedded database process before switching modes. Seed is for isolated development databases only.

## Commands

- `pnpm generate`: generate SQL migrations after schema changes.
- `pnpm migrate`: apply committed migrations.
- `pnpm seed`: insert idempotent fictional demo records.
- `pnpm notify`: enqueue and deliver due offer reminders.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`: quality checks.
- `pnpm exec playwright install chromium` then `pnpm e2e`: browser checks against the seeded workspace.
- `pnpm build`, `pnpm start`: production build and server.

## Architecture

Next.js App Router renders the workspace from server queries. Better Auth manages password sessions; server actions validate inputs and scope mutations to the session's household or provider staff membership. Drizzle owns the PostgreSQL schema and migrations. The client handles views, dialogs and navigation. API authentication endpoints live under /api/auth. Mutation entry points are in `src/lib/actions.ts` and `src/lib/portal.ts`.

```mermaid
erDiagram
 USER ||--o{ SESSION : has
 USER ||--o{ HOUSEHOLD_MEMBER : joins
 HOUSEHOLD ||--o{ HOUSEHOLD_MEMBER : contains
 HOUSEHOLD ||--o{ CHILD : includes
 CHILD ||--o{ APPLICATION : has
 PROVIDER ||--o{ APPLICATION : receives
 APPLICATION ||--o{ OFFER : receives
 HOUSEHOLD ||--o{ LEDGER : owns
 HOUSEHOLD ||--o{ CIRCLE : owns
 CIRCLE ||--o{ CIRCLE_MEMBER : has
 CIRCLE ||--o{ SWAP : contains
 SWAP ||--o{ PROPOSAL : receives
 SWAP ||--o{ MESSAGE : contains
 PROVIDER ||--o{ PROVIDER_STAFF : employs
 USER ||--o{ PROVIDER_STAFF : belongs
```

## Deployment and security

Provision PostgreSQL, set DATABASE_URL, BETTER_AUTH_URL to the HTTPS origin and a unique random BETTER_AUTH_SECRET of at least 32 characters. Apply migrations before starting the built server. Never seed demo credentials in a production database. Run the notification script periodically with the same database environment. Production requires PostgreSQL and disables swap mutations pending regional review.

Child records are scoped to household membership. Provider access is limited by staff membership. Never expose database credentials, child profiles or session tokens. Review authorization, session configuration, backup and restore, abuse controls, data retention and operational monitoring before a pilot.

## Care credits and safeguarding

Credits use integer quarter-hour units. Confirmation reserves units from the requester; cancellation releases them. After the requester confirms completion, the provider confirms and receives the reserved units. Unique references prevent duplicate ledger entries. Reservations and settlement run in database transactions. Credits have no cash value and cannot be purchased or withdrawn.

Circles are private and invitations expire after 24 hours. The demo request form requires guardian consent and excludes potentially contagious illness. The platform does not verify identities, licensing or safety. Real swaps remain disabled in production until jurisdiction specific safeguarding, licensing and insurance review is completed.

## Further documentation

See [architecture and operations](docs/architecture.md) for API routes, accounting, notification delivery, security and safeguarding.

## Deployment considerations

The local workspace uses fictional data. A childcare pilot requires jurisdiction-specific safeguarding, licensing and insurance review, incident response procedures, accessibility and security assessment, and operational monitoring. Production swap mutations remain disabled. See the deployment guidance above before handling real household data.

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use.

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you’re working on: work@withrana.com
