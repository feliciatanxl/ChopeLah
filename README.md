# ChopeLah

**See it. Chope it. Borrow it.** A campus equipment loan and inventory system for polytechnic
students and staff, named after the Singaporean habit of reserving a hawker-centre seat with a
tissue packet.

> IT2126 Cloud Application Development project. This is the **frontend stage**: the app runs
> end-to-end in the browser on fictional demo data. No AWS resources are deployed yet.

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

Optional checks (need Chrome or Edge installed; uses `playwright-core`, no browser download):

```bash
node scripts/e2e-flow.mjs http://localhost:5173          # full request → approve → collect → return walkthrough
node scripts/ui-regressions.mjs http://localhost:4173    # search, double-lending, layout and overflow checks (run after npm run build && npx vite preview)
node scripts/screenshots.mjs http://localhost:5173 screenshots "/@1440" "/app@390#student" "/staff@1440#staff"
```

## Demo access

On **Sign in**, choose a demonstration account (no passwords exist):

| Account | Shows |
| --- | --- |
| Student — Felicia Tan | Camera on loan, mic ready to collect, VR headset pending, history |
| Student (overdue) — Marcus Lim | Overdue GoPro; new requests blocked |
| Staff — Ravi Kumar | Dashboard, approval queue (including a no-free-unit conflict), inventory, audit log |

The **Demo** button (bottom right, desktop) switches accounts and **resets demo data**.
Data lives in `localStorage` only. The password-reset demo code is `246810`.

## What's inside

- **Public:** homepage with hawker-table hero, category bento, popular items, “What are you
  working on?” project discovery, how-it-works, FAQ; catalogue with URL-persisted filters, grid/list,
  pagination, favourites and recently viewed; equipment detail with gallery/zoom, live availability
  calendar and smart alternatives; project kits; help centre.
- **Auth:** sign in, forgot password, verification code, reset password, student account setup
  (student email domain only — no staff self-registration).
- **Student portal:** personalised home, requests, loans with progress and extension requests,
  order-style tracking timeline, digital collection pass with QR (opaque reference only), history,
  notifications with filters and reminder preview, preferences and category subscriptions.
- **Staff portal:** dashboard with live KPIs and charts, analytics, inventory (models vs physical
  units, asset tags, serials, photos, CSV export, bulk archive), categories, maintenance, approval
  queue with unit allocation and conflict detection, active loans / collections / returns / overdue
  boards with condition records, users, notifications, read-only audit log, settings.

## Repository layout

```
client/      React app (Vite). src/{components,features,layouts,pages,routes,domain,services,store,mocks,hooks,lib,tokens,styles,tests}
server/      Planned Lambda API (README only)
infrastructure/  Planned CloudFormation stacks (README only)
docs/        design-system, architecture, api-contract, image-sources, ai-use-log, progress
amplify.yml  Amplify Hosting build spec (appRoot: client) + SPA rewrite rule
```

## Configuration

Copy `client/.env.example` to `client/.env.local`. Only `VITE_*` values reach the browser, so it
must never contain AWS secret keys or passwords. `VITE_API_MODE=mock` (default) or `http`.

## Known limitations

- Client-side guards and validation are **not security**; local storage is per-browser, so there is
  no cross-user consistency. The backend must enforce auth, roles and allocation atomically
  (`docs/architecture.md`).
- Equipment images are original SVG illustrations, not product photographs.
- Notifications and emails are simulated.
- Categories are fixed in this build.
- Accessibility targets WCAG 2.2 AA in design, but no assistive-technology testing has been done.

## Still required for the assignment

DynamoDB + Lambda + API Gateway (Part 2), Cognito and enhancements (Part 3), EventBridge/SNS
automation and multi-campus rollout (Part 4), Amplify deployment, and real evidence of each.
