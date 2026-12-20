/**
 * AWS Lambda handler for Amazon API Gateway REST API (Lambda proxy integration).
 *
 * Security:
 * - No local test harness, demo reset, or test identity headers exist here.
 * - Production Lambda always uses DynamoDB and verified Cognito authorizer claims.
 * - Never falls back to in-memory or sample data.
 */
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { actorFromCognitoEvent } from './auth/cognito.js';
import { createDynamoClients } from './repositories/dynamo/client.js';
import { DynamoRepo } from './repositories/dynamo/repo.js';
import { S3PhotoStorage } from './storage/s3.js';
import { DomainError } from './domain/constants.js';

let cachedApp = null;

function getApp() {
  if (cachedApp) return cachedApp;
  const config = loadConfig(process.env);
  if (config.storageMode !== 'dynamodb') {
    throw new Error('Lambda handler requires STORAGE_MODE=dynamodb.');
  }
  const { doc } = createDynamoClients(config);
  const repo = new DynamoRepo(doc, config.tables);
  const storage = config.s3Bucket
    ? new S3PhotoStorage({
        bucket: config.s3Bucket,
        region: config.region,
        maxBytes: config.uploadMaxBytes,
        ttlSeconds: config.presignTtlSeconds,
      })
    : null;

  cachedApp = createApp({
    repo,
    storage,
    config,
    resolveActor: (req) => actorFromCognitoEvent(req.rawEvent, config),
  });
  return cachedApp;
}

function parseBody(event) {
  if (!event?.body) return undefined;
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  if (!raw.trim()) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new DomainError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
  }
}

export async function handler(event) {
  try {
    const app = getApp();
    const path = event?.path || event?.rawPath || '/';
    let body;
    try {
      body = parseBody(event);
    } catch (err) {
      return {
        statusCode: err.statusCode || 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ code: err.code || 'VALIDATION_ERROR', message: err.message }),
      };
    }

    return app.handle({
      method: event?.httpMethod || event?.requestContext?.http?.method || 'GET',
      path,
      query: event?.queryStringParameters || {},
      headers: event?.headers || {},
      body,
      rawEvent: event,
    });
  } catch (err) {
    console.error('[ChopeLah Lambda fatal]', err?.name, err?.message);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Internal server error.' }),
    };
  }
}
