# Architecture

The App Router renders household and portal views on the server. Client components handle interactions and call server actions. All writes resolve the session and check household, circle or provider ownership on the server.

PostgreSQL is the production store. Drizzle schemas live in `src/db/schema.ts` and migrations in `drizzle/`. Local development can use persistent PGlite when DATABASE_URL is absent. PGlite is single process, so stop the server before running database scripts.

The authentication adapter uses Better Auth. The user role cannot be set during registration. Provider staff membership grants access to one provider. Platform administrators can review reports and disputes.

## API

- `/api/auth/*` exposes Better Auth endpoints.
- `GET /api/calendar` downloads the signed in household's recurring arrangements as ICS.
- `GET /api/export` downloads household data as JSON.
- `GET /api/documents/[id]` downloads an application document owned by the signed-in household.
- `GET /api/health` identifies the application process.
- Server actions in `src/lib/actions.ts` and `src/lib/portal.ts` validate mutations with Zod.

## Notifications

Run `pnpm notify` periodically against the application database. It schedules reminders and delivers due jobs. Email is opt in per user. Configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD and SMTP_FROM for SMTP delivery. Development logs local delivery identifiers. Failed deliveries are retried up to five times. SMTP can deliver twice if the process fails after sending and before recording success.

## Credit accounting

One credit equals four integer units. A confirmed booking deducts available units and reserves the same units. Cancellation releases the reserve. After both participants confirm completion, settlement clears the reserve and credits the caregiver. Unique references prevent duplicate settlement. Transactions lock household rows in a consistent order when checking balances and overlapping bookings. Adjustments require a circle owner and a reason. The ledger is append only through application code.

## Safeguarding and moderation

Circle invitations expire after 24 hours and require owner approval. Membership can be removed or blocked. Requests require guardian consent and an illness eligibility declaration. Participants can report a dispute and authorized administrators can resolve the reserved credits. Do not enter child names or precise addresses in shared request descriptions. The platform does not independently verify caregivers or licensing.

Swap mutations are disabled in production pending jurisdiction specific safeguarding, licensing and insurance review. Before enabling a pilot, establish review ownership, eligibility policies, incident response, data retention and operational monitoring.

## Security and deployment

Use a private PostgreSQL connection, HTTPS, a random BETTER_AUTH_SECRET and the public origin in BETTER_AUTH_URL. Apply migrations before starting the server. Keep demo seeds out of production. Use a separate database role for migrations and restrict application database privileges. Run the notification worker on a schedule and monitor exhausted retries. Protect backups and test restoration.

Account deletion requires password verification and explicit confirmation. Owners must transfer circles with other members and resolve active care arrangements first. Accounting retains anonymous household references. Provider staff and administrators require an organization access transfer before deletion.
