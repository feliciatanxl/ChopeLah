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

## Target AWS design (Parts 2–4)

```
Browser ──► Amplify Hosting (S3 + CloudFront)
   │
   ├─► Cognito user pool (groups: student, staff)   ── hosted UI / Amplify Auth, PKCE
   │
   └─► API Gateway (REST, Cognito authoriser) ──► Lambda (Node.js 20, role LabRole)
                                                     │
                     ┌───────────────────────────────┼─────────────────────────┐
                     ▼                               ▼                         ▼
               DynamoDB tables                 S3 (equipment photos,     CloudWatch Logs
                                               pre-signed uploads)
EventBridge Scheduler (daily 08:00 SGT) ──► reminder Lambda ──► SNS topic / SES email
Secrets Manager — only if a third-party secret is introduced (none needed today)
```

### DynamoDB sketch

| Table | Key | Notes |
| --- | --- | --- |
| `Equipment` | PK `campusId`, SK `equipmentId` | GSI `category` for catalogue filters |
| `Units` | PK `equipmentId`, SK `unitId` | `assetTag` and `serial` unique via GSI |
| `Loans` | PK `loanId` | GSI1 `userId#createdAt` (my loans), GSI2 `status#start` (queues) |
| `Reservations` | PK `unitId`, SK `date` | One item per unit per held day. Approval writes them in a `TransactWriteItems` with `attribute_not_exists` so overlapping allocations fail atomically. |
| `UnitPossession` | PK `unitId` | Who physically has the unit now. **Handover** must also be atomic: one transaction that (a) conditions the loan on `status IN (approved, ready)`, (b) conditions this item on `attribute_not_exists(loanId)` (nobody else still holds the unit, including overdue borrowers), (c) re-checks the unit is `available`, and (d) writes the loan as `on_loan`. Return deletes the possession item. |

The browser tests (`src/tests/regressions.test.js`, `scripts/ui-regressions.mjs`) prove the rules on
one browser's data only. They do **not** prove safety when two staff members act at the same time;
that needs the conditional writes above plus a server-side test that fires concurrent handovers.
| `Notifications` | PK `audience`, SK `at#id` | TTL after 90 days |
| `Audit` | PK `entityId`, SK `at#id` | Append-only; the API role has no update/delete permission on this table |

Multi-campus: every record carries `campusId`; staff are scoped to their campus by a Cognito
custom attribute checked in Lambda. `City Campus` is already modelled as "planned".
