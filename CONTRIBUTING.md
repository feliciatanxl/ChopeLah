# Contributing to ChopeLah

Thank you for helping improve **ChopeLah**! Please review our [Code of Conduct](CODE_OF_CONDUCT.md) and [Security Policy](SECURITY.md) before opening a pull request.

## Prerequisites

- **Node.js 24+** (`server/` and `client/`)
- **Google Chrome** or **Microsoft Edge** (used by `playwright-core` E2E & UI regression scripts)
- Optional for persistent database tests: **Java 17+** + official **DynamoDB Local** (or Docker) running on `http://127.0.0.1:8000`

## Local Development Setup

### 1. Frontend (`client/`)

```powershell
cd client
npm install
npm run dev        # http://localhost:5173 (mock mode by default)
```

To run the frontend against the local backend (`http://127.0.0.1:3001`):

```powershell
cd client
$env:VITE_API_MODE="http"
$env:VITE_API_BASE_URL="http://127.0.0.1:3001"
$env:VITE_ENABLE_LOCAL_TEST_AUTH="true"
npm run dev
```

### 2. Backend (`server/`)

```powershell
cd server
npm install
Copy-Item .env.example .env
npm run dev        # loopback API at http://127.0.0.1:3001
```

See [server/README.md](server/README.md) for running with **DynamoDB Local** (`npm run db:setup`, `npm run db:seed`) and building the Lambda ZIP (`npm run package`).

## Branching & Commit Conventions

- Branch from the active integration branch (`feature/ui-ux-refinement` or `feature/backend-development`) rather than committing directly to `main`.
- Preserve existing annotated tags (`part1-frontend-v1`, `part1-frontend-v2`, `part2-local-v1`).
- Use clear, scoped commit messages following Conventional Commits (for example `feat(ui): ...`, `fix(api): ...`, `test: ...`, `docs: ...`).

## Required Checks Before Opening a PR

Run all relevant checks and confirm zero errors:

```powershell
# Frontend checks
cd client
npm run lint
npm test
npm run build

# Playwright end-to-end & UI regression checks (against vite preview on 4173)
node scripts/e2e-flow.mjs http://127.0.0.1:4173
node scripts/ui-regressions.mjs http://127.0.0.1:4173

# Backend checks
cd ../server
npm run lint
npm test
npm run package
```

## Pull Request Guidelines

- Keep changes focused on one feature or fix per PR.
- Never commit `.env` files, credentials, `node_modules/`, `dist/`, screenshots, or local database files.
- Update [docs/api-contract.md](docs/api-contract.md), [docs/architecture.md](docs/architecture.md), or [docs/aws-deployment.md](docs/aws-deployment.md) when routes, schema, or deployment requirements change.
- Describe the exact checks you ran (and any skipped integration suites) in your PR description.
