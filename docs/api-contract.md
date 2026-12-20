# API contract (planned)

Implemented today by `client/src/services/mockApi.js`; `httpApi.js` already calls these paths.
All routes require a Cognito access token except `GET /equipment*`. Errors return
`{ code, message }` with the same codes the domain layer uses (`INVALID_DATES`, `UNAVAILABLE`,
`CONFLICT`, `INVALID_TRANSITION`, `FORBIDDEN`, `HAS_OVERDUE`, `LIMIT`, …).

| Method & path | Role | Mock method |
| --- | --- | --- |
| `GET /equipment?cat=&q=&start=&end=` | public | (read via store) |
| `GET /equipment/{id}/availability?from=&days=` | public | `dailyAvailability` |
| `POST /loans` | student | `requestLoan` |
| `POST /loans/kit` | student | `requestKit` |
| `POST /loans/{id}/cancel` | owner, staff | `cancelLoan` |
| `POST /loans/{id}/approve` `{ unitId, remark }` | staff | `approveLoan` |
| `POST /loans/{id}/reject` `{ reason }` | staff | `rejectLoan` |
| `POST /loans/{id}/ready` | staff | `markReady` |
| `POST /loans/{id}/collect` `{ condition, notes }` | staff | `confirmCollection` |
| `POST /loans/{id}/return` `{ condition, notes, damage, sendToMaintenance }` | staff | `confirmReturn` |
| `POST /loans/{id}/extension` `{ newEnd, reason }` | owner | `requestExtension` |
| `POST /loans/{id}/extension/decision` `{ approve, remark }` | staff | `decideExtension` |
| `POST /loans/{id}/reallocate` `{ unitId }` | staff | `reallocateUnit` |
| `POST /loans/{id}/remind` | staff | `sendReminder` |
| `POST /waitlist`, `DELETE /waitlist/{id}` | student | `joinWaitlist`, `leaveWaitlist` |
| `POST /equipment`, `PATCH /equipment/{id}` | staff | `createEquipment`, `updateEquipment` |
| `POST /equipment/{id}/archive` / `restore` | staff | `archiveEquipment`, `restoreEquipment` |
| `POST /equipment/{id}/units`, `PATCH /units/{id}` | staff | `addUnit`, `updateUnit` |
| `POST /units/{id}/maintenance` `{ on, reason }`, `POST /units/{id}/archive` | staff | `setMaintenance`, `archiveUnit` |
| `POST /me/favourites/{id}/toggle`, `POST /me/recent` | any | `toggleFavourite`, `recordView` |
| `POST /me/notifications/read` `{ ids }`, `PATCH /me/preferences` | any | `markNotificationsRead`, `updatePreferences` |
| `PATCH /settings` | staff | `updateSettings` |
| `POST /uploads/equipment-photo` → pre-signed S3 PUT URL | staff | (demo stores data URLs locally) |
