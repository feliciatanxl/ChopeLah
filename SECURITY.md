# Security Policy

## Supported Branches

| Branch | Status | Notes |
| --- | --- | --- |
| `feature/ui-ux-refinement` | Active | Latest frontend + UI/UX updates and backend integration |
| `feature/backend-development` | Active (`part2-local-v1`) | Verified Part 2 Node.js 24 backend & DynamoDB integration |
| `feature/initial-frontend` | Frozen (`part1-frontend-v2`) | Part 1 client-side demo build |

## Security Architecture Highlights

ChopeLah separates untrusted browser state from server-side enforcement:

- **Authentication & Scopes:** AWS deployments validate Amazon API Gateway Cognito User Pool authorizer claims (`sub`, `cognito:groups`, `custom:campusId` or `TRUSTED_CAMPUS_MAP`) and enforce the `chopelah/api` OAuth 2.0 scope via Authorization Code + PKCE (`client/src/services/auth.js`, `server/src/auth/cognito.js`). Client-supplied roles, borrower IDs, or campuses are never trusted.
- **Lambda Isolation:** `server/src/lambda.js` strictly enforces `STORAGE_MODE=dynamodb`. Local dev auth (`localAuth.js`), loopback uploads (`localUpload.js`), in-memory repos, seed data, and `.env*` files are excluded from `server/dist/chopelah-lambda.zip`.
- **Atomic Concurrency Locks:** Double-lending and duplicate asset tags/serials are blocked server-side using DynamoDB `TransactWriteItems` across `ChopeLah-Reservations`, `ChopeLah-UnitPossession`, and `ChopeLah-Units` uniqueness keys.
- **Private Media Uploads:** Equipment photos are stored in a private S3 bucket with short-lived presigned PUT/GET URLs and `HeadObject` MIME/size verification before attachment.

## Secret & Credential Hygiene

Contributors must **never** commit:

- `.env`, `.env.local`, `.env.production`, or real `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` values
- AWS Academy Learner Lab session tokens or Cognito user credentials
- Local DynamoDB SQLite files, uploaded binaries, or Lambda ZIP artifacts

Use `.env.example` placeholders for configuration and dummy credentials (`local`/`local`) when testing against DynamoDB Local on `127.0.0.1:8000`.

## Reporting a Vulnerability

If you discover a security vulnerability, **do not open a public GitHub issue** with exploit details.

1. Use **GitHub Private Vulnerability Reporting** (`Security` tab -> `Advisories` -> `Report a vulnerability`) on https://github.com/feliciatanxl/ChopeLah, **or** contact the repository maintainer directly.
2. Include the affected file/route, reproduction steps, and potential impact.
3. We aim to acknowledge reports within 48 hours and coordinate a fix before public disclosure.
