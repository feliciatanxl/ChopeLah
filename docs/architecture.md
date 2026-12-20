# Architecture

## Today: frontend with a mock service layer

```
React UI (pages, features, components)
   │  reads via hooks/useData.js          writes via services/index.js → api.*
   ▼                                                 ▼
store/db.js (Zustand + localStorage) ◄── services/mockApi.js ── domain/*.js (pure rules)
```

- **`src/domain/`** — the business rules as pure functions `(db, actor, input) → { db, ... }`:
  availability, loan lifecycle, inventory, reminders, catalogue search and dashboard statistics.
  They never mutate their input and throw `DomainError` with user-safe messages. These are what the
  unit tests cover and what the future Lambda handlers should reuse.
- **`src/services/`** — `api` is either `mockApi` (default) or `httpApi`, chosen by
  `VITE_API_MODE`. Every method is async and mirrors a REST endpoint in `api-contract.md`.
- **`src/store/`** — the demo database, the demo session (only a user id) and toasts.
- **`src/mocks/seed.js`** — builds fictional data relative to today's date in Asia/Singapore, so
  due dates, overdue items and history never go stale. "Reset demo data" rebuilds it.
- **`src/domain/automations.js`** — the simulated daily scheduler: collection/return reminders,
  overdue alerts, expiring unapproved requests and releasing no-shows. Each message has a dedupe key,
  so it is safe to run on every load.

### Key rules

| Rule | Where |
| --- | --- |
| Pending requests never hold a unit; approval allocates one specific unit | `loans.approveRequest` |
| A unit can't be held by two approved/ready/on-loan loans on overlapping days | `availability.isUnitFree` |
| Late items keep blocking their unit until returned | `availability.effectiveEnd` |
| "Overdue" is derived, never stored | `availability.effectiveStatus` |
| Valid transitions only: pending→approved/rejected/cancelled, approved→ready/cancelled, ready→on_loan/cancelled, on_loan→returned | `constants.TRANSITIONS` |
| Weekday collection/return, lead time, booking window, max loan length | `availability.validateDates` |
| Students with overdue items can't request; open-request limit | `loans.assertCanRequest` |
| Extensions only if the same unit is free for the extra days | `loans.decideExtension` |
| Units on loan or reserved can't be sent to maintenance or archived | `inventory.*` |
| Handover re-checks the physical unit: it must exist, match the model, be serviceable, not still be out with another borrower (even if overdue) and not be held by another booking from today to the return date | `availability.handoverBlocker`, `loans.confirmCollection` |
| The counter shortcut (approved → ready → on loan) is one all-or-nothing step | `loans.handOver`, `mockApi.handOver` |
| Suggested alternative dates keep the full requested length; if no single unit is free throughout, nothing is suggested | `availability.nextAvailableRange` |

## Limits of the demo (important)

- **Not a security boundary.** Route guards (`routes/guards.jsx`) and client validation only shape
  the UI. Anyone can edit localStorage. Real authorisation must be enforced by API Gateway's Cognito
  authoriser and checked again in every Lambda (role from the `cognito:groups` claim).
- **No concurrency control.** Each browser has its own copy of the data. Double-booking prevention
  across users needs server-side conditional writes (below).
- **No real notifications.** Messages marked "Simulated" are written to the local inbox only.

## Target & implemented AWS / local design (Part 2 backend)

```
Browser (Vite SPA: mock mode OR http mode)
   │
   ├─► Cognito User Pool (groups: student, staff; custom:campusId / TRUSTED_CAMPUS_MAP)
   │      (local dev only: loopback /__local-auth/* HMAC test harness, excluded from Lambda ZIP)
   │
   └─► API Gateway REST Lambda Proxy (Cognito authoriser) ──► Lambda (Node.js 24 ESM, role LabRole)
                                                               │
                     ┌─────────────────────────────────────────┼──────────────────────────────────┐
                     ▼                                         ▼                                  ▼
             DynamoDB (8 tables)                     S3 (private photos,               CloudWatch Logs
                                                     presigned PUT & GET)
```

### Server layout (`server/`)

- **Shared app (`src/app.js`)**: one REST router used identically by AWS Lambda (`src/lambda.js`) and the local loopback HTTP runner (`src/local.js`). Enforces CORS origin allowlist, Bearer token authentication, campus isolation, input validation (`src/validation/schemas.js`), and uniform `{ code, message }` error envelopes.
- **Domain rules (`src/domain/`)**: pure Node ESM modules (`dates.js`, `availability.js`, `catalogue.js`, `stats.js`) with Singapore (`Asia/Singapore`, UTC+8) calendar semantics, zero React/Vite/browser dependencies.
- **Repositories (`src/repositories/`)**:
  - `dynamo/repo.js`: AWS SDK v3 `DynamoDBDocumentClient` implementation using `TransactWriteCommand` (`ConditionExpression` + `attribute_not_exists`) for atomic bookings, handovers, returns, cancellations, reallocations, extensions, and unique asset-tag/serial locks.
  - `memory/repo.js`: in-process transactional adapter for fast unit tests and zero-dependency local dev without Docker/Java. (`src/lambda.js` rejects non-DynamoDB storage modes so production never falls back to sample data.)
- **Uploads (`src/storage/`)**: `s3.js` creates short-lived staff-only presigned PUT URLs under server-generated keys (`campuses/<campusId>/equipment/<uuid>.<ext>`), verifies object existence/size/type with `HeadObject` before attaching, and returns short-lived presigned GET URLs (`photoUrls`) alongside durable object keys (`photos`). `localUpload.js` provides a loopback substitute writing to `.local-uploads/`.

### DynamoDB schema (`server/src/repositories/dynamo/tables.js`)

| Table | Primary Key | GSIs | Purpose & guards |
| --- | --- | --- | --- |
| `ChopeLah-Equipment` | PK `campusId`, SK `equipmentId` | `byCategory` (`campusCategory`, `equipmentId`) | Equipment catalogue models, category/collection metadata, public photo keys. |
| `ChopeLah-Units` | PK `pk`, SK `sk` | `byCampus` (`campusId`, `sk`) | Stores physical units (`pk=equipmentId, sk=unitId`) AND campus-scoped conditional uniqueness locks (`pk=UNIQUE#ASSET_TAG#<campusId>, sk=<TAG>` and `pk=UNIQUE#SERIAL#<campusId>, sk=<SERIAL>`). Creating/updating a unit claims or swaps these lock items in a transaction with `attribute_not_exists(pk)` because GSIs cannot enforce uniqueness. |
| `ChopeLah-Loans` | PK `loanId` | `byUser` (`userId`, `createdSort`), `byStatus` (`campusStatus`, `startSort`) | Loan requests, bookings, `bookedStart` + actual `start` collection date, extension state, condition/damage notes. |
| `ChopeLah-Reservations` | PK `unitKey` (`campusId#unitId`), SK `date` | — | One item per reserved inclusive Singapore calendar date (`YYYY-MM-DD`). Prevents overlapping bookings atomically via `attribute_not_exists(date)` in a `TransactWriteItems` batch (explicitly checked against DynamoDB's 100-item transaction cap). |
| `ChopeLah-UnitPossession` | PK `unitKey` (`campusId#unitId`) | — | Tracks physical custody (`loanId`, `holderUserId`, `handedOverAt`). Prevents double handover—even if a prior holder is overdue—and requires matching `loanId` on return. |
| `ChopeLah-Notifications` | PK `audience`, SK `sortKey` | — | Per-user and staff-campus in-app notifications. |
| `ChopeLah-Audit` | PK `campusId`, SK `sortKey` | `byLoan` (`loanId`, `sortKey`) | Append-only audit events written atomically inside the same `TransactWriteItems` transaction as each state change (`ConditionCheck` / `Put`). |
| `ChopeLah-Meta` | PK `pk`, SK `sk` | — | Campus lending policies/settings, campuses, categories, collection points, kits, and project spotlights. |

### Transaction & handover guards (plain English)

1. **Pending requests hold no unit:** `POST /loans` records a `pending` request and counts model capacity, without touching `Reservations` or `UnitPossession`.
2. **Approval allocates dates atomically:** `approveLoanAtomic` checks the loan is `pending`, reads the chosen unit, and runs a single `TransactWriteItems` containing: `Update` on the loan (`ConditionExpression: #st = :pending`), `ConditionCheck` on the unit (`status = available`, right `equipmentId` and `campusId`), one `Put` (`attribute_not_exists(date)`) in `Reservations` per inclusive SGT day, plus audit and notification `Put`s. Overlapping approvals fail cleanly with HTTP `409 CONFLICT` and zero partial writes.
3. **Handover checks custody separately from calendar dates:** `collectLoanAtomic` supports both `ready -> on_loan` and the combined `approved -> ready -> on_loan` shortcut in **one** transaction. It verifies the assigned unit matches the model, is `available` (not retired/archived/maintenance), puts a new custody lock in `UnitPossession` guarded by `attribute_not_exists(unitKey)` (so an overdue borrower's unit cannot be handed to someone else), conditionally updates `Loans` (storing `bookedStart` if changed and `start = today`), claims any extra early-collection dates in `Reservations` with `attribute_not_exists(date)`, and writes one `Audit` event. If anything blocks handover, the entire transaction rolls back — leaving `approved` intact with no misleading "ready" notification.
4. **Return verifies matching holder:** `returnLoanAtomic` deletes the `UnitPossession` item only if `loanId = :expectedLoanId`, deletes only future/held `Reservations` where `loanId = :expectedLoanId`, updates unit condition/maintenance if flagged, marks the loan `returned`, and records audit/notification items together.

### Catalogue search & scaling limits

`GET /equipment` filters and scores equipment in memory per campus (`domain/catalogue.js` with token synonym matching over name, brand, category, summary, accessories, and specs) and derives free-unit counts from `Units` minus `Reservations` and active `UnitPossession` overdue holds. For the current ~40–200 models per campus, querying one campus partition and scoring in memory executes in sub-millisecond time without external search infrastructure. Beyond ~1,000–2,000 models per campus (above typical DynamoDB `Query` 1 MB page limits or pagination thresholds), text search should move to pre-tokenised index items or Amazon OpenSearch.

### Packaging distinction

- **Lambda deployment ZIP (`server/dist/chopelah-lambda.zip` via `npm run package`)**: self-contained production Node ESM bundle (`src/lambda.js`, services, domain, `dynamo` repo, S3 adapter, production `node_modules`) with `src/auth/localAuth.js`, `src/local.js`, `tests/`, and `.local-uploads/` explicitly excluded.
- **Assignment source ZIP**: the clean repository export (source + docs, without `node_modules/`, `dist/`, `.env`, or scratch build outputs).

Multi-campus & future work: every record carries `campusId`; staff are scoped to their campus via Cognito claims or `TRUSTED_CAMPUS_MAP` (`City Campus` remains `planned`). EventBridge + SNS/SES reminder delivery, multi-campus provisioning, and waitlist endpoints remain for later parts.
