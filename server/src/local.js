/**
 * Loopback-only local HTTP server sharing the exact same route and service logic
 * as the Lambda handler, plus an explicitly-enabled local test auth harness and
 * local upload substitute (neither of which is packaged into the Lambda ZIP).
 */
import http from 'node:http';
import { URL } from 'node:url';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { signLocalToken, verifyLocalToken } from './auth/localAuth.js';
import { createDynamoClients } from './repositories/dynamo/client.js';
import { DynamoRepo } from './repositories/dynamo/repo.js';
import { MemoryRepo } from './repositories/memory/repo.js';
import { LocalPhotoStorage } from './storage/localUpload.js';
import { S3PhotoStorage } from './storage/s3.js';
import { buildSeed } from './seed/seed.js';
import { USERS } from './seed/users.js';
import { DomainError } from './domain/constants.js';

function assertLoopbackHost(host) {
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error(`Refusing to bind local dev server to non-loopback host "${host}".`);
  }
}

async function readStream(req, limitBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limitBytes) {
      throw new DomainError('PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size.', 413);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function createLocalServer(overrides = {}) {
  const config = { ...loadConfig(process.env), ...overrides };
  assertLoopbackHost(config.host);

  let repo;
  if (overrides.repo) {
    repo = overrides.repo;
  } else if (config.storageMode === 'dynamodb') {
    const { doc } = createDynamoClients(config);
    repo = new DynamoRepo(doc, config.tables);
  } else {
    repo = new MemoryRepo(buildSeed(undefined, config.defaultCampusId));
  }

  const localStorage = !config.s3Bucket
    ? new LocalPhotoStorage({
        baseUrl: `http://${config.host}:${config.port}`,
        maxBytes: config.uploadMaxBytes,
        ttlSeconds: config.presignTtlSeconds,
      })
    : null;

  const storage = config.s3Bucket
    ? new S3PhotoStorage({
        bucket: config.s3Bucket,
        region: config.region,
        maxBytes: config.uploadMaxBytes,
        ttlSeconds: config.presignTtlSeconds,
      })
    : localStorage;

  const usersById = new Map(USERS.map((u) => [u.id, u]));

  const app = createApp({
    repo,
    storage,
    config,
    resolveActor: async (req) => {
      if (!config.enableLocalTestAuth) {
        throw new DomainError('UNAUTHENTICATED', 'Local test auth is disabled.', 401);
      }
      const authHeader = req.headers?.authorization || req.headers?.Authorization;
      return verifyLocalToken(authHeader, config.localTestSecret, usersById);
    },
  });

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    const cors = origin && config.corsOrigins.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Content-Type,Authorization',
          'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
          Vary: 'Origin',
        }
      : {};

    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${config.host}:${config.port}`);
    const pathname = url.pathname;

    try {
      // Local-only upload PUT endpoint
      if (localStorage && req.method === 'PUT' && pathname.startsWith('/__local-uploads/')) {
        const ticket = decodeURIComponent(pathname.slice('/__local-uploads/'.length));
        const buf = await readStream(req, config.uploadMaxBytes + 1024);
        const result = localStorage.acceptLocalPut(ticket, req.headers['content-type'], buf);
        res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
        res.end(JSON.stringify(result));
        return;
      }

      // Local-only uploaded object fetch
      if (localStorage && req.method === 'GET' && pathname.startsWith('/uploads/object/')) {
        const key = decodeURIComponent(pathname.slice('/uploads/object/'.length));
        const obj = localStorage.getLocalObject(key);
        if (!obj) {
          res.writeHead(404, { 'Content-Type': 'application/json', ...cors });
          res.end(JSON.stringify({ code: 'NOT_FOUND', message: 'Image not found.' }));
          return;
        }
        res.writeHead(200, {
          'Content-Type': obj.contentType,
          'Content-Length': obj.size,
          'Cache-Control': 'private, max-age=300',
          ...cors,
        });
        res.end(obj.buffer);
        return;
      }

      // Local-only test authentication endpoints (loopback only, excluded from Lambda ZIP)
      if (config.enableLocalTestAuth && pathname === '/__local-auth/accounts' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
        res.end(
          JSON.stringify({
            accounts: USERS.filter((u) => ['stu-felicia', 'stu-marcus', 'staff-ravi'].includes(u.id)).map((u) => ({
              id: u.id,
              role: u.role,
              name: u.name,
              email: u.email,
              campusId: u.campusId,
            })),
          }),
        );
        return;
      }

      if (config.enableLocalTestAuth && pathname === '/__local-auth/login' && req.method === 'POST') {
        const raw = await readStream(req, 16 * 1024);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const user = usersById.get(body.userId);
        if (!user) {
          res.writeHead(404, { 'Content-Type': 'application/json', ...cors });
          res.end(JSON.stringify({ code: 'NOT_FOUND', message: 'Unknown local test account.' }));
          return;
        }
        const token = signLocalToken(user, config.localTestSecret);
        res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
        res.end(JSON.stringify({ token, user }));
        return;
      }

      // Standard API request
      let body;
      if (['POST', 'PATCH', 'PUT'].includes(req.method || '')) {
        const raw = await readStream(req, 512 * 1024);
        if (raw.length > 0) {
          body = JSON.parse(raw.toString('utf8'));
        }
      }
      const query = Object.fromEntries(url.searchParams.entries());
      const out = await app.handle({
        method: req.method,
        path: pathname,
        query,
        headers: req.headers,
        body,
      });
      res.writeHead(out.statusCode, { ...out.headers, ...cors });
      res.end(out.body);
    } catch (err) {
      const status = err instanceof DomainError ? err.statusCode : err instanceof SyntaxError ? 400 : 500;
      const code = err instanceof DomainError ? err.code : err instanceof SyntaxError ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR';
      const message = err instanceof DomainError ? err.message : err instanceof SyntaxError ? 'Invalid JSON body.' : 'Server error.';
      res.writeHead(status, { 'Content-Type': 'application/json', ...cors });
      res.end(JSON.stringify({ code, message }));
    }
  });

  return {
    server,
    repo,
    storage: localStorage,
    config,
    async listen() {
      await new Promise((resolve) => server.listen(config.port, config.host, resolve));
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : config.port;
      if (localStorage) localStorage.setBaseUrl(`http://${config.host}:${actualPort}`);
      return { host: config.host, port: actualPort, url: `http://${config.host}:${actualPort}` };
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

// Run when invoked directly via `node src/local.js`
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('local.js')) {
  const instance = await createLocalServer();
  const { url } = await instance.listen();
  console.log(
    `ChopeLah local API listening on ${url} (storage=${instance.config.storageMode}, localTestAuth=${instance.config.enableLocalTestAuth})`,
  );
}
