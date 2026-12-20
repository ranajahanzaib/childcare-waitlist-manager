# Contributing

Bug reports, documentation improvements and feature proposals are welcome. Use the issue templates to describe the problem and include reproduction steps where applicable. Report vulnerabilities through the private process in [the security policy](.github/SECURITY.md).

## Development

Install Node.js 22 and pnpm, then run the following commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm db:setup
pnpm dev
```

The local database and accounts contain fictional data. Stop the development server before running database scripts against the embedded database. See the [README](README.md) for PostgreSQL setup.

## Changes

Create a branch for the change and include tests for behavior changes. Run the checks below before opening a pull request.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

For browser tests, install Chromium with `pnpm exec playwright install chromium` and run `pnpm e2e`.

Describe the change and its verification in the pull request. Do not include real household data, credentials or session tokens in issues, tests or screenshots. Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md).
