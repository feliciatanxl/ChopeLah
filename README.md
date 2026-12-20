# ChopeLah

**See it. Chope it. Borrow it.** A campus equipment loan and inventory system for polytechnic students and staff, named after the Singaporean habit of reserving a hawker-centre seat with a tissue packet.

> Pre-AWS local integration stage: the React frontend and Node.js 24 Lambda-compatible API are wired for HTTP API + DynamoDB Local testing. No live AWS resources have been provisioned or deployed yet.

## Run it

```bash
cd client
npm install
npm run dev        # http://localhost:5173
npm run lint
npm test           # Vitest: domain rules + UI tests
npm run build      # production build in client/dist
npm run art        # regenerate the equipment SVG renders
```

See [server/README.md](server/README.md) and [docs/aws-deployment.md](docs/aws-deployment.md) for local API, DynamoDB Local, Lambda packaging, and AWS setup details.

Optional Playwright checks (need Chrome or Edge installed; uses `playwright-core`):

```bash
node scripts/e2e-flow.mjs http://localhost:5173
node scripts/ui-regressions.mjs http://localhost:4173
```

## What's inside

- **Public:** homepage with hawker-table hero, category bento, equipment showcase, project discovery, how-it-works, FAQ, AI assistant; catalogue with URL-persisted filters, grid/list, pagination; equipment detail with gallery/zoom, live availability calendar and smart alternatives; project kits; help centre.
- **Auth:** sign in (Cognito OAuth 2.0 Authorization Code + PKCE when configured), forgot password, verification code, reset password, student account setup (no staff self-registration).
- **Student portal:** personalised home, requests, loans with progress and extension requests, order-style tracking timeline, digital collection pass with QR (opaque reference only), history, notifications, preferences and category subscriptions.
- **Staff portal:** dashboard with live KPIs and charts, analytics, inventory (models vs physical units, asset tags, serials, photos via S3 presigned uploads, CSV export, bulk archive), categories, maintenance, approval queue with unit allocation and conflict detection, active loans / collections / returns / overdue boards with condition records, users, notifications, read-only audit log, settings.

## Repository layout

```
client/          React app (Vite). src/{components,features,layouts,pages,routes,domain,services,store,hooks,lib,tokens,styles,tests}
server/          Node.js 24 Lambda-compatible REST API + DynamoDB repositories + S3 storage + tests
infrastructure/  Planned CloudFormation stacks (no AWS resources provisioned yet)
docs/            design-system, architecture, api-contract, aws-deployment, image-sources, ai-use-log, progress
amplify.yml      Amplify Hosting build spec (appRoot: client) + SPA rewrite rule
```

## Configuration

Copy `client/.env.example` to `client/.env.local` (and `server/.env.example` to `server/.env` for local backend work). Only `VITE_*` values reach the browser, so client env files must never contain AWS secret keys or passwords. All normal client builds run in HTTP API mode (`VITE_API_BASE_URL`).

## Known limitations

- AWS services (Cognito, API Gateway, DynamoDB, S3, Amplify, EventBridge Scheduler, SNS/SES) are not provisioned or connected yet.
- Client-side guards and validation are convenience UX only; the backend enforces auth, roles, campus isolation and transactional allocation atomically (`docs/architecture.md`).
- Equipment images fall back to original SVG illustrations unless staff upload photos to S3.
- Accessibility targets WCAG 2.2 AA in design, but no assistive-technology testing has been done.

## Upcoming AWS integration

Live provisioning of Cognito, DynamoDB tables, private S3 bucket, Lambda + API Gateway, Amplify Hosting, EventBridge/SNS/SES automation, multi-campus rollout, and live AWS verification evidence.
