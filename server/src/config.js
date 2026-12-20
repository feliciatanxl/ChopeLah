/**
 * Server configuration. Reads environment variables with safe local defaults.
 * Production Lambda requires STORAGE_MODE=dynamodb (never falls back to sample data).
 */
export function loadConfig(env = process.env) {
  const isLambda = Boolean(env.AWS_LAMBDA_FUNCTION_NAME);
  const storageMode = env.STORAGE_MODE || (isLambda ? 'dynamodb' : 'memory');

  if (isLambda && storageMode !== 'dynamodb') {
    throw new Error('Production Lambda requires STORAGE_MODE=dynamodb.');
  }

  const corsOrigins = (env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const trustedCampusMap = {};
  if (env.TRUSTED_CAMPUS_MAP) {
    for (const pair of env.TRUSTED_CAMPUS_MAP.split(',')) {
      const [k, v] = pair.split('=').map((s) => s.trim());
      if (k && v) trustedCampusMap[k.toLowerCase()] = v;
    }
  }

  return {
    isLambda,
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT) || 3001,
    storageMode,
    region: env.AWS_REGION || 'us-east-1',
    dynamoEndpoint: env.DYNAMODB_ENDPOINT ? env.DYNAMODB_ENDPOINT.trim() : '',
    tables: {
      equipment: env.TABLE_EQUIPMENT || 'ChopeLah-Equipment',
      units: env.TABLE_UNITS || 'ChopeLah-Units',
      loans: env.TABLE_LOANS || 'ChopeLah-Loans',
      reservations: env.TABLE_RESERVATIONS || 'ChopeLah-Reservations',
      possession: env.TABLE_POSSESSION || 'ChopeLah-UnitPossession',
      notifications: env.TABLE_NOTIFICATIONS || 'ChopeLah-Notifications',
      audit: env.TABLE_AUDIT || 'ChopeLah-Audit',
      meta: env.TABLE_META || 'ChopeLah-Meta',
    },
    s3Bucket: env.S3_PHOTO_BUCKET ? env.S3_PHOTO_BUCKET.trim() : '',
    uploadMaxBytes: Number(env.UPLOAD_MAX_BYTES) || 1024 * 1024,
    presignTtlSeconds: Number(env.PRESIGN_TTL_SECONDS) || 300,
    corsOrigins,
    defaultCampusId: env.DEFAULT_CAMPUS_ID || 'north',
    trustedCampusMap,
    requiredScope: env.REQUIRED_SCOPE !== undefined ? env.REQUIRED_SCOPE.trim() : 'chopelah/api',
    enableLocalTestAuth: !isLambda && env.ENABLE_LOCAL_TEST_AUTH === 'true',
    localTestSecret: env.LOCAL_TEST_SECRET || 'local-dev-only-secret',
  };
}
