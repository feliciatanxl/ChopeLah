# Infrastructure (planned)

No AWS resources have been provisioned. Templates will be added as CloudFormation
when the backend work begins, targeting the AWS Academy Learner Lab:

- Region `us-east-1`, using the existing `LabRole` (Learner Lab cannot create IAM roles).
- Keep within the US$50 budget: on-demand DynamoDB, Lambda, API Gateway, S3, SNS and
  EventBridge Scheduler are all pay-per-use; avoid NAT gateways, RDS, ECS and ElastiCache.

Planned stacks:

| Stack | Resources |
| --- | --- |
| `chopelah-data` | DynamoDB tables (`Equipment`, `Units`, `Loans`, `Reservations`, `Notifications`, `Audit`), S3 bucket for equipment photos |
| `chopelah-api` | API Gateway REST API, Cognito authoriser, Lambda functions (role: `LabRole`) |
| `chopelah-auth` | Cognito user pool with `student` and `staff` groups, app client (no secret, PKCE) |
| `chopelah-automation` | EventBridge Scheduler daily rule (08:00 SGT = 00:00 UTC) → reminder Lambda → SNS topic / SES |
| `chopelah-observability` | CloudWatch log groups with 14-day retention, alarms on Lambda errors |

Frontend hosting is AWS Amplify Hosting using `/amplify.yml` (or S3 + CloudFront).
