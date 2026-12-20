# ChopeLah API (planned — Part 2 onwards)

Nothing is deployed from this folder yet. The frontend runs entirely on the
in-browser mock service layer (`client/src/services/mockApi.js`).

## Plan

- **Runtime:** Node.js 20 Lambda functions behind Amazon API Gateway (REST, Cognito authoriser).
- **Data:** DynamoDB (see table design in `docs/architecture.md`).
- **Business rules:** port `client/src/domain/*.js` (pure functions, already unit-tested) into a
  shared `server/src/domain` package so the API enforces exactly the rules the UI previews.
- **Concurrency:** approval uses a DynamoDB `TransactWriteItems` with a condition on the loan
  status and a per-unit-per-day reservation item, so two staff members can't allocate the same
  unit for overlapping dates.
- **Endpoints:** see `docs/api-contract.md`.

Suggested layout once work starts:

```
server/
  src/handlers/   # one file per route group (loans, equipment, units, me, settings)
  src/domain/     # shared rules (copied/linked from client/src/domain)
  src/lib/        # DynamoDB client, auth helpers, response helpers
  tests/
```
