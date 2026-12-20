# ChopeLah Part 2 — AWS Deployment Checklist

Target environment: **AWS Academy Learner Lab**, region **`us-east-1`**, existing **`LabRole`** IAM role, **US$50** Learner Lab budget (all pay-per-request / on-demand serverless services).

> **Important Learner Lab guardrails:** Do **not** create new IAM users, IAM roles, NAT Gateways, provisioned capacity tables, or OpenSearch domains. Reuse the existing `LabRole` and pay-per-use serverless tiers only.

---

## 1. Required AWS Services

| Service | Purpose | Cost Profile (Learner Lab US$50) |
| --- | --- | --- |
| **Amazon DynamoDB** | 8 tables + GSIs with atomic `TransactWriteItems` locks | On-demand (`PAY_PER_REQUEST`), pennies per 10k requests |
| **Amazon S3** | Private equipment photo object store + static SPA hosting (or Amplify Hosting) | Standard storage + presigned PUT/GET only |
| **Amazon Cognito** | User Pool (`student`, `staff` groups), Resource Server (`chopelah/api`), Hosted UI PKCE | Free tier up to 10,000 MAUs (Cognito Essentials) |
| **AWS Lambda** | Runs `server/dist/chopelah-lambda.zip` (`nodejs24.x`, handler `src/lambda.handler`) | Free tier 1M requests / 400k GB-s monthly |
| **Amazon API Gateway (REST API)** | REST proxy (`/{proxy+}`) with `COGNITO_USER_POOLS` Authorizer | ~$3.50 per million requests |
| **Amazon CloudWatch Logs** | Lambda execution & API Gateway structured error/access logs | Short retention (7–14 days) to cap storage cost |

---

## 2. Eight DynamoDB Tables & Indexes (`PAY_PER_REQUEST`)

Definitions match [server/src/repositories/dynamo/tables.js](../server/src/repositories/dynamo/tables.js).

| Table Name | Primary Key (`HASH` / `RANGE`) | Global Secondary Indexes (Projection: `ALL`) | Notes |
| --- | --- | --- | --- |
| `ChopeLah-Equipment` | PK: `campusId` (S), SK: `equipmentId` (S) | `byCategory`: PK `campusCategory` (S), SK `equipmentId` (S) | Campus-partitioned public equipment catalogue models. |
| `ChopeLah-Units` | PK: `pk` (S), SK: `sk` (S) | `byCampus`: PK `campusId` (S), SK `sk` (S) | Holds physical units (`pk=<equipmentId>`, `sk=<unitId>`) **and** uniqueness lock rows (`pk=UNIQUE#ASSET_TAG#<campusId>`, `pk=UNIQUE#SERIAL#<campusId>`). |
| `ChopeLah-Loans` | PK: `loanId` (S) | `byUser`: PK `userId` (S), SK `createdSort` (S)<br>`byStatus`: PK `campusStatus` (S), SK `startSort` (S) | Loan state, `bookedStart` + actual `start`, history, extension/collection/return payloads. |
| `ChopeLah-Reservations` | PK: `unitKey` (S), SK: `date` (S) | — | One item per held inclusive SGT date (`unitKey = <campusId>#<unitId>`, `date = YYYY-MM-DD`). |
| `ChopeLah-UnitPossession` | PK: `unitKey` (S) | — | Physical custody lock present only while `on_loan`; prevents double handover / overdue re-issue. |
| `ChopeLah-Notifications` | PK: `audience` (S), SK: `sortKey` (S) | — | In-app notifications (`<userId>` or `staff#<campusId>`). |
| `ChopeLah-Audit` | PK: `campusId` (S), SK: `sortKey` (S) | `byLoan`: PK `loanId` (S), SK `sortKey` (S) | Append-only audit events written atomically inside state-transition transactions. |
| `ChopeLah-Meta` | PK: `pk` (S), SK: `sk` (S) | — | Reference lists, per-campus `SETTINGS`, user directory, favourites, recents, preferences. |

---

## 3. Private S3 Photo Bucket Configuration

1. Create private bucket in `us-east-1` (for example `chopelah-photos-<account-id>-dev`).
2. Keep **Block all public access** enabled (`BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets` = `true`). All object reads use short-lived server-signed `GET` URLs.
3. Configure S3 Bucket **CORS** to allow direct browser presigned `PUT` uploads from the hosted SPA origin only:
   ```json
   [
     {
       "AllowedHeaders": ["Content-Type"],
       "AllowedMethods": ["PUT", "HEAD", "GET"],
       "AllowedOrigins": ["https://<your-frontend-domain>"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 300
     }
   ]
   ```

---

## 4. Amazon Cognito Configuration (OAuth 2.0 PKCE + Custom Scope)

> **Why PKCE Hosted UI is required:** The browser SDK `amazon-cognito-identity-js` (`USER_SRP_AUTH`) only mints access tokens carrying `aws.cognito.signin.user.admin`; it cannot request custom resource-server OAuth scopes (`chopelah/api`). When API Gateway's `COGNITO_USER_POOLS` authorizer requires scope `chopelah/api`, it rejects ID tokens and rejects SRP-only access tokens. The frontend therefore uses **OAuth 2.0 Authorization Code flow with PKCE (`S256`)** via Cognito Hosted UI (`client/src/services/auth.js`).

1. **User Pool (`us-east-1`):**
   - Sign-in identifiers: Email.
   - Custom attribute (optional if using Cognito ID tokens or Pre-Token trigger; otherwise configure `TRUSTED_CAMPUS_MAP`): `custom:campusId` (String, mutable = false or admin-only).
   - **Groups:** create `student` and `staff`. Assign users explicitly (`admin-add-user-to-group`).
2. **Resource Server:**
   - Identifier: `chopelah`
   - Scope: `api` (resulting full scope string: **`chopelah/api`**).
3. **Hosted UI Domain:**
   - Configure Cognito prefix domain, e.g. `https://<prefix>.auth.us-east-1.amazoncognito.com`.
4. **App Client (Public SPA client — NO client secret):**
   - Allowed OAuth flows: **Authorization code grant** (`Implicit grant` disabled).
   - Allowed OAuth scopes: **`openid`**, **`profile`**, **`email`**, **`chopelah/api`**.
   - Callback URLs: `https://<your-frontend-domain>/auth/callback` (and `http://127.0.0.1:5173/auth/callback` for local QA if needed).
   - Sign-out URLs: `https://<your-frontend-domain>/sign-in`.
   - Supported identity providers: Cognito user pool.
5. **Campus membership mapping (important for Access Tokens):**
   - Standard Cognito **Access Tokens** (`token_use = access`) contain `sub`, `username`, `cognito:groups`, and `scope`, **not** `email` or `custom:campusId` (unless an optional Pre-Token Generation v2 Lambda trigger copies `custom:campusId` onto the access token).
   - Without a Pre-Token trigger, map each user's Cognito `sub` or `username` in Lambda's `TRUSTED_CAMPUS_MAP` env var (`<sub-1>=north,<sub-2>=north`) so [actorFromCognitoEvent](../server/src/auth/cognito.js) resolves trusted campus membership without trusting any client header/body.

---

## 5. AWS Lambda Function & Environment Variables

- **Package:** `server/dist/chopelah-lambda.zip` (generated via `cd server && npm run package`, excludes `local.js`, `localAuth.js`, `localUpload.js`, `memory/`, `seed/`, `tests/`, `.env*`).
- **Runtime:** `nodejs24.x` (`us-east-1`)
- **Handler:** `src/lambda.handler`
- **Execution role:** existing `LabRole`
- **Memory / Timeout:** `512 MB` / `15s`

| Lambda Env Variable | Value | Notes |
| --- | --- | --- |
| `AWS_REGION` | `us-east-1` | Default Learner Lab region |
| `STORAGE_MODE` | `dynamodb` | **Required** in Lambda (`src/config.js` throws otherwise) |
| `DYNAMODB_ENDPOINT` | *(unset / empty)* | Must be empty in AWS |
| `TABLE_EQUIPMENT` | `ChopeLah-Equipment` | Matches DynamoDB table name |
| `TABLE_UNITS` | `ChopeLah-Units` | |
| `TABLE_LOANS` | `ChopeLah-Loans` | |
| `TABLE_RESERVATIONS` | `ChopeLah-Reservations` | |
| `TABLE_POSSESSION` | `ChopeLah-UnitPossession` | |
| `TABLE_NOTIFICATIONS` | `ChopeLah-Notifications` | |
| `TABLE_AUDIT` | `ChopeLah-Audit` | |
| `TABLE_META` | `ChopeLah-Meta` | |
| `S3_PHOTO_BUCKET` | `<private-photo-bucket-name>` | Enables `S3PhotoStorage` presigned PUT/GET & `HeadObject` verification |
| `UPLOAD_MAX_BYTES` | `1048576` | 1 MB image cap |
| `PRESIGN_TTL_SECONDS` | `300` | 5-minute presigned PUT expiry |
| `CORS_ORIGINS` | `https://<your-frontend-domain>` | Exact origin allowlist (comma-separated, no wildcard `*`) |
| `DEFAULT_CAMPUS_ID` | `north` | Public catalogue default campus |
| `REQUIRED_SCOPE` | `chopelah/api` | Enforced in `actorFromCognitoEvent` for access tokens |
| `TRUSTED_CAMPUS_MAP` | `<sub1>=north,<sub2>=north` | Server-side campus mapping when access tokens lack `custom:campusId` |

*(Do **not** set `ENABLE_LOCAL_TEST_AUTH` or `LOCAL_TEST_SECRET` in AWS Lambda.)*

---

## 6. API Gateway (REST API, Lambda Proxy) Routes & Authorizer

Create a **REST API** (Regional endpoint) in `us-east-1` with **Lambda Proxy Integration** (`ANY` or explicit method integrations pointing to `src/lambda.handler`):

1. **Cognito Authorizer:**
   - Type: `Cognito`, User Pool: your ChopeLah pool, Token Source: `Authorization`.
   - Attach the authorizer **with Authorization Scope `chopelah/api`** to all protected resource methods (`/me*`, `/loans*`, `/staff*`, `POST/PATCH /equipment*`, `PATCH /units*`, `POST /units*`, `POST /uploads/equipment-photo`, `PATCH /settings`).
2. **Public routes (Authorization = `NONE`):**
   - `GET /health`
   - `GET /reference`
   - `GET /equipment`
   - `GET /equipment/{id}`
   - `GET /equipment/{id}/availability`
3. **CORS Preflight (`OPTIONS`):**
   - Leave `OPTIONS` methods unauthenticated (`Authorization = NONE`) so browsers can complete preflight requests (`204`, allowlisted `Origin`, headers `Content-Type,Authorization`, methods `GET,POST,PATCH,DELETE,OPTIONS`).
4. **Stage deployment:** Deploy to `prod` (or `v1`) stage and record the Invoke URL (`https://<api-id>.execute-api.us-east-1.amazonaws.com/prod`).

---

## 7. Required `LabRole` Permissions Checklist

Verify before deploying that the Learner Lab `LabRole` allows (or check IAM simulator / Learner Lab policy):
- **DynamoDB:** `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, `Scan`, `ConditionCheckItem`, `BatchWriteItem` on `arn:aws:dynamodb:us-east-1:*:table/ChopeLah-*` and `table/ChopeLah-*/index/*`.
- **S3:** `s3:PutObject`, `s3:GetObject`, `s3:HeadObject` on `arn:aws:s3:::<private-photo-bucket-name>/equipment/*`.
- **CloudWatch Logs:** `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents` on Lambda log group `/aws/lambda/<function-name>`.

---

## 8. CloudWatch Logging & Retention

- Confirm `/aws/lambda/<function-name>` receives startup & error logs from `src/lambda.js` / `src/app.js`.
- Verify logs emit only `{ method, path, errorName, errorMessage }` — never JWTs, `Authorization` headers, S3 URLs, or personal fields.
- Set Log Group retention to **7 or 14 days** to avoid unnecessary log storage charges.

---

## 9. Frontend Environment Variables (`client/` Build)

Set these at build time (e.g. `client/.env.production` or Amplify Hosting environment variables; never commit secrets):

```env
VITE_API_BASE_URL=https://<api-id>.execute-api.us-east-1.amazonaws.com/prod
VITE_COGNITO_REGION=us-east-1
VITE_COGNITO_USER_POOL_ID=us-east-1_<poolId>
VITE_COGNITO_CLIENT_ID=<spaClientId>
VITE_COGNITO_DOMAIN=https://<prefix>.auth.us-east-1.amazoncognito.com
VITE_COGNITO_REDIRECT_URI=https://<your-frontend-domain>/auth/callback
VITE_COGNITO_SCOPE=openid profile email chopelah/api
# Optional institutional email domain check during account registration:
VITE_STUDENT_EMAIL_DOMAIN=
```

*(Note: `client/src/services/config.js` always uses HTTP mode and no longer reads legacy `VITE_API_MODE`, `VITE_ENABLE_DEMO_AUTH`, or `VITE_ENABLE_LOCAL_TEST_AUTH` flags.)*

---

## 10. Deployment Order

1. Create the 8 DynamoDB tables (`PAY_PER_REQUEST`) and GSIs.
2. Seed **only legitimate operational data** into DynamoDB (`ChopeLah-Meta`: `pk=REF` items for `campuses`, `locations#north`, `categories`, `kits`, `projects`, and `pk=SETTINGS` `sk=north`; `ChopeLah-Equipment`: approved catalogue models; `ChopeLah-Units`: real physical inventory + `UNIQUE#ASSET_TAG` / `UNIQUE#SERIAL` lock items) via an authorised admin/catalogue import script or AWS CLI batch import. Do **not** run `server/scripts/seed-db.mjs` against production (and do not import demo users, fake borrowing history, or simulated notifications/audit entries).
3. Create the private S3 photo bucket with public access blocked + CORS policy.
4. Create the Cognito User Pool, `student`/`staff` groups, `chopelah/api` resource server scope, Hosted UI domain, and SPA App Client.
5. Build `server/dist/chopelah-lambda.zip` (`cd server && npm run package`), upload to Lambda (`nodejs24.x`, `src/lambda.handler`, `LabRole`), and set environment variables.
6. Create/deploy the API Gateway REST API + Cognito Authorizer (`chopelah/api`) + `OPTIONS` CORS routes.
7. Build the React frontend (`cd client && npm run build`) with production `VITE_*` variables and deploy `client/dist/` to static hosting (S3+CloudFront / Amplify Hosting).

---

## 11. Post-Deployment Verification & Emulator Limitations

### DynamoDB Local Emulator Limitations vs Live AWS DynamoDB
DynamoDB Local runs on a single JVM + SQLite backend on `127.0.0.1:8000` and therefore:
- Does **not** simulate distributed storage-node replication, real `ConsistentRead` vs eventual-consistency GSI propagation lag (which is why `ChopeLah-Units` uses synchronous primary-key uniqueness lock items instead of a GSI), real `TransactWriteItems` 4 MB payload/throughput throttling, or real AWS STS/IAM `LabRole` permission denials.
- Does **not** exercise real API Gateway REST `COGNITO_USER_POOLS` JWT signature/scope validation or real S3 presigned URL CORS/IAM checks.

### Mandatory Live AWS Post-Deployment Checks
1. **Health & public catalogue:** `GET <api>/health` returns `200 { status: 'ok', storage: 'dynamodb', region: 'us-east-1' }`; `GET <api>/equipment` returns public fields without serials or borrowers.
2. **Auth & scope checks:** unauthenticated `GET /loans/mine` returns `401`; SRP-only access token without `chopelah/api` returns `403`; PKCE Hosted UI sign-in for student & staff completes `/auth/callback`, attaches `chopelah/api` access token, and loads `/me`; student calling `/staff/*` returns `403`.
3. **S3 presigned upload + CORS:** staff signs in, requests `POST /uploads/equipment-photo`, uploads image directly from browser to S3 via `PUT`, creates equipment (`HeadObject` verification succeeds), and refreshes page to verify signed `GET` URL loads the image.
4. **Live concurrency & locking repeat:** repeat the two-session concurrent approval race (`POST /loans/{id}/approve` from two browser/script clients on the same unit + overlapping dates) and concurrent handover race (`POST /loans/{id}/collect`) against live AWS DynamoDB to confirm one `200`, one `409 CONFLICT`, one `Reservations` set, one `UnitPossession`, and zero duplicate audit/notification writes.
5. **CloudWatch check:** inspect `/aws/lambda/<fn>` confirming error/success traces with zero leaked bearer tokens or secrets.
