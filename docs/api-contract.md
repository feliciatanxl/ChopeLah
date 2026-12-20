# API contract

Implemented by the Node.js 24 backend (`server/src/app.js`, exported for Lambda in `server/src/lambda.js` and served on loopback in `server/src/local.js`) and consumed by `client/src/services/httpApi.js` when `VITE_API_MODE=http`. `VITE_API_MODE=mock` continues to use `client/src/services/mockApi.js`.

## Authentication, campus isolation, and errors

- All protected routes require an `Authorization: Bearer <token>` header:
  - In AWS Lambda (`src/lambda.js`): verified API Gateway Cognito authorizer claims (`sub`, `cognito:groups`, `custom:campusId` or server-side `TRUSTED_CAMPUS_MAP`). Client-supplied role, campus, or borrower fields are never trusted.
  - In local development (`src/local.js` when `ENABLE_LOCAL_TEST_AUTH=true`): local HMAC-signed tokens issued by `/__local-auth/login`. Local test auth routes are bound to loopback and excluded from the Lambda ZIP.
- Public catalogue routes (`GET /health`, `GET /reference`, `GET /equipment*`) return only public catalogue and aggregate availability data — never borrower identities, unit serial numbers, or staff notes.
- Errors use a uniform JSON envelope: `{ "code": "<ERROR_CODE>", "message": "<human-readable message>" }`.
- Domain and security codes: `VALIDATION_ERROR` (400), `INVALID_DATES` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `UNAVAILABLE` (409), `CONFLICT` (409), `HAS_OVERDUE` (409), `LIMIT` (409), `INVALID_TRANSITION` (409), `NOT_IMPLEMENTED` (501).

## Implemented routes

### Public & reference

| Method & path | Auth | Notes & query/body | Mock equivalent |
| --- | --- | --- | --- |
| `GET /health` | public | Returns `{ status, service, storage, region }` | — |
| `GET /reference` | public | Campuses, categories, collection points, public policy settings, kits, project spotlights, and quick presets | (reference slice of store) |
| `GET /equipment` | public | Filters/paginates catalogue: `q`, `cat`, `loc`, `avail`, `start`, `end`, `dur`, `sort`, `page`, `pageSize`; returns items, counts, pagination metadata, and full-duration `suggestion` when unavailable | `filterEquipment` |
| `GET /equipment/{id}` | public | Public equipment detail, specification highlights, and date-window unit count (`start`, `end`); returns public data only | (detail slice) |
| `GET /equipment/{id}/availability` | public | Per-day availability (`from`, `days`, `length`) plus full-duration next-window suggestion (`length` consecutive loanable days) | `dailyAvailability` |

### Personal & student routes

| Method & path | Role | Notes & query/body | Mock equivalent |
| --- | --- | --- | --- |
| `GET /me` | any authenticated | Current actor profile (`id`, `name`, `email`, `role`, `campusId`), favourites, recent IDs, user notifications, unread count, preferences | (session/store slice) |
| `POST /me/favourites/{id}/toggle` | any authenticated | Toggles equipment bookmark for caller | `toggleFavourite` |
| `POST /me/recent` | any authenticated | `{ equipmentId }` records recently viewed item | `recordView` |
| `POST /me/notifications/read` | any authenticated | `{ ids }` marks matching user/staff notifications read | `markNotificationsRead` |
| `PATCH /me/preferences` | any authenticated | Updates `{ emailReminders }` | `updatePreferences` |
| `GET /loans/mine` | any authenticated | Caller's own requests/loans with equipment/unit display summaries, extension eligibility, and audit history | (student store slice) |
| `GET /loans/{id}` | owner or campus staff | Detailed single loan view, allocated unit summary, and loan audit trail; returns 403 for another student or another campus | (detail lookup) |
| `POST /loans` | any authenticated | `{ equipmentId, startDate, endDate, purpose, projectType, ack, termsAccepted }` creates `pending` request (no unit locked yet) | `requestLoan` |
| `POST /loans/kit` | any authenticated | `{ kitId, startDate, endDate, purpose, projectType, termsAccepted }` creates atomic batch of `pending` requests for a kit | `requestKit` |
| `POST /loans/{id}/cancel` | owner or campus staff | `{ reason }` cancels a `pending`, `approved`, or `ready` loan and releases any held reservations | `cancelLoan` |
| `POST /loans/{id}/extension` | owner | `{ newEnd, reason }` requests an extension on `on_loan` items (max 1 per loan unless staff overrides; enforced server-side) | `requestExtension` |

### Staff operations, inventory & uploads

| Method & path | Role | Notes & query/body | Mock equivalent |
| --- | --- | --- | --- |
| `GET /staff/dashboard` | staff | Campus KPIs, action queues (`approvals`, `pickups`, `returns`, `extensions`), fleet breakdown, overdue count | (dashboard computed view) |
| `GET /staff/loans` | staff | Lists campus loans (`mode=queue\|all\|returns`) with borrower, unit, overdue/possession flags | (staff queue/loans) |
| `GET /staff/inventory` | staff | Campus equipment models and all physical units (serials, asset tags, condition, maintenance, active holder) | (staff inventory) |
| `GET /staff/equipment/{id}` | staff | Full staff equipment detail including private unit records, active/upcoming reservations, and notes | (staff equipment detail) |
| `GET /staff/audit` | staff | Campus append-only audit log entries ordered newest-first | (audit slice) |
| `GET /staff/users` | staff | Campus borrower summary (active loans, overdue count) for staff triage | (users slice) |
| `POST /loans/{id}/approve` | staff | `{ unitId, remark }` atomically locks `pending -> approved` + reserves every inclusive Singapore date | `approveLoan` |
| `POST /loans/{id}/reject` | staff | `{ reason }` transitions `pending -> rejected` | `rejectLoan` |
| `POST /loans/{id}/ready` | staff | Transitions `approved -> ready` and notifies borrower | `markReady` |
| `POST /loans/{id}/collect` | staff | `{ condition, notes }` supports `ready -> on_loan` and combined `approved -> ready -> on_loan` in one transaction with `UnitPossession` check and `bookedStart` preservation | `confirmCollection` |
| `POST /loans/{id}/return` | staff | `{ condition, notes, damage, sendToMaintenance }` verifies matching `loanId` on `UnitPossession`, releases held dates, optionally opens maintenance | `confirmReturn` |
| `POST /loans/{id}/extension/decision` | staff | `{ approve, remark }` atomically reserves additional dates on approval or rejects | `decideExtension` |
| `POST /loans/{id}/reallocate` | staff | `{ unitId }` atomically swaps held reservation dates to another serviceable unit | `reallocateUnit` |
| `POST /loans/{id}/remind` | staff | Records a staff reminder notification and audit entry for overdue/pickup items | `sendReminder` |
| `POST /equipment` | staff | Creates an equipment model + verified photo key + optional initial units (with atomic asset-tag/serial uniqueness locks) | `createEquipment` |
| `PATCH /equipment/{id}` | staff | Updates equipment metadata and attaches verified photo keys | `updateEquipment` |
| `POST /equipment/{id}/archive` | staff | Archives equipment model when no active bookings block it | `archiveEquipment` |
| `POST /equipment/{id}/restore` | staff | Restores archived equipment model | `restoreEquipment` |
| `POST /equipment/{id}/units` | staff | Adds a physical unit with conditional campus-scoped `UNIQUE#ASSET_TAG` and `UNIQUE#SERIAL` records | `addUnit` |
| `PATCH /units/{id}` | staff | Updates unit metadata, asset tag/serial (updating uniqueness locks atomically), or condition | `updateUnit` |
| `POST /units/{id}/maintenance` | staff | `{ on, reason }` toggles unit maintenance status | `setMaintenance` |
| `POST /units/{id}/archive` | staff | Archives a physical unit when not held on an active loan | `archiveUnit` |
| `POST /uploads/equipment-photo` | staff | `{ contentType, sizeBytes, filename }` validates JPG/PNG/WebP (<= 1 MB), generates server-side key, returns presigned PUT upload descriptor + read URL | `POST /uploads/equipment-photo` |
| `PATCH /settings` | staff | Updates campus lending policy caps, weekend rules, and notice banner | `updateSettings` |

## Local-only development routes (excluded from Lambda package)

Served only by `server/src/local.js` on `127.0.0.1`:
- `GET /__local-auth/accounts` and `POST /__local-auth/login` (only active when `ENABLE_LOCAL_TEST_AUTH=true`).
- `PUT /__local-uploads/{ticket}` and `GET /uploads/object/{key}` (loopback S3 upload/read substitute storing files in `.local-uploads/`).

## Unimplemented in Part 2

| Method & path | Behaviour in Part 2 |
| --- | --- |
| `POST /waitlist`, `DELETE /waitlist/{id}` | `httpApi.joinWaitlist` / `httpApi.leaveWaitlist` fail explicitly with `NOT_IMPLEMENTED` (501); waitlist actions are disabled/marked unavailable in HTTP mode so the UI never fakes success. |
| Email/SNS reminders & multi-campus rollout | Out of scope for Part 2; `POST /loans/{id}/remind` writes an in-app notification + audit event only, and `City Campus` remains `planned`. |
