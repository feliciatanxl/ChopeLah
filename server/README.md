# ChopeLah API (`server/`)

Node.js 24 ESM backend for ChopeLah, using AWS SDK v3, DynamoDB (`TransactWriteItems`), and private S3 presigned photo uploads. Exports an API Gateway REST API Lambda proxy handler (`src/lambda.js`) and includes a loopback-only local HTTP runner (`src/local.js`) sharing the exact same routes and service rules.

## Structure

```
server/
  src/
    lambda.js                 # AWS Lambda proxy handler (Cognito claims + DynamoDB + S3)
    local.js                  # Loopback-only (127.0.0.1) dev server + local test auth & local upload substitute
    app.js                    # Shared REST router, CORS allowlist, error mapping
    config.js                 # Environment config (never silently falls back to sample data in Lambda)
    auth/
      cognito.js              # Verified API Gateway Cognito authorizer claim & campus extraction
      localAuth.js            # Local-only signed bearer tokens (excluded from Lambda ZIP)
    domain/                   # Pure business rules (no React, Vite aliases, or localStorage)
    validation/               # Request schema & input guards
    services/                 # Equipment, loan lifecycle, personal (/me), settings, and upload services
    repositories/
      dynamo/                 # Real AWS SDK v3 DynamoDB adapter + table schemas
      memory/                 # In-memory dev/test adapter (excluded from Lambda ZIP)
    storage/
      s3.js                   # Private S3 presigned PUT, HeadObject verification, presigned GET
      localUpload.js          # Loopback upload substitute (excluded from Lambda ZIP)
    seed/                     # Fictional catalogue, physical units, and relative-date loans
  scripts/
    setup-db.mjs              # Idempotent DynamoDB Local table creation (guarded against remote endpoints)
    seed-db.mjs               # Idempotent local seed (guarded against remote endpoints)
    package-lambda.mjs        # Builds & verifies server/dist/chopelah-lambda.zip
  tests/                      # Concurrency, handover, availability, security, and DynamoDB Local tests
```

## Quick Start (PowerShell)

### 1. Install dependencies & configure environment

```powershell
cd server
npm install
Copy-Item .env.example .env
```

By default `.env.example` sets `STORAGE_MODE=memory` and `ENABLE_LOCAL_TEST_AUTH=true` on `127.0.0.1:3001` so you can run locally even before starting DynamoDB Local.

### 2. Run with DynamoDB Local (recommended for persistence)

Start DynamoDB Local on `http://127.0.0.1:8000` (using Docker or the official DynamoDB Local ZIP + Java 21+ with `-dbPath` for persistent SQLite storage):

```powershell
# Option A: Official DynamoDB Local JAR (no Docker required, Java 17+)
$jre = "C:\Users\felth\.chopelah-tools\jre21\jdk-21.0.13.1+2-jre\bin\java.exe"
$ddb = "C:\Users\felth\.chopelah-tools\dynamodb-local"
$data = "C:\Users\felth\.chopelah-tools\dynamodb-data"
& $jre "-Djava.library.path=$ddb\DynamoDBLocal_lib" -jar "$ddb\DynamoDBLocal.jar" -port 8000 -dbPath $data -sharedDb -disableTelemetry

# Option B: Docker
docker run -p 8000:8000 amazon/dynamodb-local
```

Then in a PowerShell terminal:

```powershell
cd server
$env:DYNAMODB_ENDPOINT="http://127.0.0.1:8000"
$env:STORAGE_MODE="dynamodb"
$env:AWS_ACCESS_KEY_ID="local"
$env:AWS_SECRET_ACCESS_KEY="local"
npm run db:setup
npm run db:seed
npm run dev
```

Both `db:setup` and `db:seed` refuse to run unless `DYNAMODB_ENDPOINT` points to `localhost` or `127.0.0.1`. See [docs/aws-deployment.md](../docs/aws-deployment.md) for Cognito OAuth 2.0 PKCE setup and AWS Academy (`us-east-1`, `LabRole`) deployment steps.

### 3. Run the React frontend against the local API

In a second PowerShell terminal:

```powershell
cd client
npm install
$env:VITE_API_BASE_URL="http://127.0.0.1:3001"
npm run dev
```

*(Authenticated browser testing against AWS uses Cognito `VITE_COGNITO_*` env vars; automated API/E2E verification runs via `npm test` and `node scripts/e2e-http.mjs`.)*

### 4. Lint, test, and package Lambda ZIP

```powershell
cd server
npm run lint
npm test
# When DynamoDB Local is running on http://127.0.0.1:8000:
npm run test:dynamo
# Build and verify the self-contained Lambda ZIP:
npm run package
```

## DynamoDB Keys, Indexes, and Guards (Plain English)

- **`ChopeLah-Equipment`** (`PK: campusId`, `SK: equipmentId`, GSI `byCategory`: `campusCategory` / `equipmentId`): Equipment models partitioned by campus. Public endpoints return only catalogue fields and derived availability counts — never unit serials or borrower IDs.
- **`ChopeLah-Units`** (`PK: pk`, `SK: sk`, GSI `byCampus`: `campusId` / `sk`): Stores physical units (`pk = equipmentId`, `sk = unitId`) **and** campus-scoped uniqueness lock items (`pk = UNIQUE#ASSET_TAG#<campusId>`, `sk = assetTag`; `pk = UNIQUE#SERIAL#<campusId>`, `sk = serial`). Because a DynamoDB GSI is eventually consistent and cannot reject duplicates, `createUnit` writes the unit and its uniqueness lock items in one `TransactWriteItems` with `attribute_not_exists(pk)`, guaranteeing unique asset tags and serials per campus.
- **`ChopeLah-Loans`** (`PK: loanId`, GSI `byUser`: `userId` / `createdSort`, GSI `byStatus`: `campusStatus` / `startSort`): Stores loan requests, approvals, `bookedStart` (original booked collection date preserved when early/late collection shifts `start` to `today`), `collection`, `return`, and `extension`.
- **`ChopeLah-Reservations`** (`PK: unitKey` = `campusId#unitId`, `SK: date` = `YYYY-MM-DD`): One item per physical unit per inclusive Singapore calendar date. Pending requests write **no** reservations. On approval (`approveLoanAtomic`), one `TransactWriteItems` checks `status = pending`, checks the unit is `available`, and inserts one reservation item per date with `attribute_not_exists(unitKey)`. Concurrent overlapping approvals fail atomically with HTTP `409 CONFLICT` and zero partial writes.
- **`ChopeLah-UnitPossession`** (`PK: unitKey` = `campusId#unitId`): Present **only** while a unit is physically out with a borrower (`on_loan`). On handover (`collectLoanAtomic`), a single transaction:
  1. Conditionally transitions the loan from `approved` or `ready` to `on_loan` (supporting the counter shortcut atomically — if handover fails, an `approved` loan stays `approved` and no `ready` notification is sent).
  2. Verifies the assigned unit belongs to the right model/campus and is `available` (not in maintenance or retired).
  3. Inserts the `UnitPossession` lock with `attribute_not_exists(loanId)`, blocking concurrent handovers and blocking overdue units from being handed to the next borrower until returned.
  4. On early collection, acquires all extra dates from `today` up to `bookedStart - 1` in `Reservations` and verifies ownership of the existing dates in the same transaction.
  5. On return (`returnLoanAtomic`), deletes `UnitPossession` **only if `loanId` matches** (`ConditionExpression: loanId = :lid`), updates condition/maintenance status, and releases only reservations belonging to `loanId`.
- **`ChopeLah-Notifications`** (`PK: audience`, `SK: at#id`) and **`ChopeLah-Audit`** (`PK: campusId`, `SK: at#id`, GSI `byLoan`): Written inside the same transactions as state changes so failed or conflicted actions never leave partial audit entries or notifications.
- **`ChopeLah-Meta`** (`PK: pk`, `SK: sk`): Reference lists (`campuses`, `locations#<campusId>`, `categories`, `kits`, `projects`), per-campus `SETTINGS`, student `FAV`/`RECENT`/`PREF`, and campus user directory metadata.

## Lambda Deployment ZIP vs Assignment Source ZIP

- **Lambda deployment ZIP (`server/dist/chopelah-lambda.zip`)**: Built by `npm run package`. Contains **only** `src/lambda.js`, `src/app.js`, `src/config.js`, `src/auth/cognito.js`, `src/domain/`, `src/validation/`, `src/services/`, `src/repositories/dynamo/`, `src/storage/s3.js`, `package.json`, `package-lock.json`, and production `node_modules`. It **excludes** `local.js`, `localAuth.js`, `localUpload.js`, `repositories/memory/`, `seed/`, `tests/`, `scripts/`, and `.env*`.
- **Assignment source ZIP**: The full repository source (without `node_modules`, `dist`, or `.env` files) submitted for coursework review.

## AWS Academy Target & Required Permissions (`LabRole`)

- **Region:** `us-east-1` · **Role:** existing `LabRole` (do not create new IAM roles/users in Learner Lab) · **Budget:** pay-per-use on-demand DynamoDB, Lambda, API Gateway REST API, private S3 bucket, and CloudWatch Logs.
- **Required `LabRole` permissions to verify before deployment:**
  - DynamoDB: `GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, `Scan`, `ConditionCheckItem`, `BatchWriteItem` on `ChopeLah-*` tables and their GSIs.
  - S3: `PutObject`, `GetObject`, `HeadObject` on the private equipment photo bucket (`equipment/*`).
  - CloudWatch Logs: `CreateLogGroup`, `CreateLogStream`, `PutLogEvents`.
