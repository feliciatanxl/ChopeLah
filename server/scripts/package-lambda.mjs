/**
 * Builds a self-contained AWS Lambda deployment ZIP at server/dist/chopelah-lambda.zip.
 * Excludes local test harness (src/local.js, src/auth/localAuth.js, src/storage/localUpload.js),
 * in-memory adapter, seed scripts, tests, and .env files.
 *
 * Also verifies the extracted package loads src/lambda.js and exports handler.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';
import extract from 'extract-zip';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');
const distDir = path.join(serverDir, 'dist');
const zipPath = path.join(distDir, 'chopelah-lambda.zip');

const INCLUDED_SRC = [
  'src/lambda.js',
  'src/app.js',
  'src/config.js',
  'src/auth/cognito.js',
  'src/domain',
  'src/validation',
  'src/services',
  'src/repositories/dynamo',
  'src/storage/s3.js',
];

const EXCLUDED_PATTERNS = [
  'local.js',
  'localAuth.js',
  'localUpload.js',
  'repositories/memory',
  'seed/',
  '.env',
];

fs.mkdirSync(distDir, { recursive: true });
const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chopelah-lambda-stage-'));

try {
  // Stage runtime files
  fs.copyFileSync(path.join(serverDir, 'package.json'), path.join(stageDir, 'package.json'));
  fs.copyFileSync(path.join(serverDir, 'package-lock.json'), path.join(stageDir, 'package-lock.json'));

  for (const rel of INCLUDED_SRC) {
    const src = path.join(serverDir, rel);
    const dest = path.join(stageDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(src, dest, { recursive: true });
  }

  // Install production-only dependencies into the staging folder
  if (process.platform === 'win32') {
    execFileSync('cmd.exe', ['/d', '/s', '/c', 'npm ci --omit=dev --ignore-scripts'], {
      cwd: stageDir,
      stdio: 'inherit',
    });
  } else {
    execFileSync('npm', ['ci', '--omit=dev', '--ignore-scripts'], {
      cwd: stageDir,
      stdio: 'inherit',
    });
  }

  // Assert no excluded files exist in stageDir
  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.name === 'node_modules') continue;
      if (ent.isDirectory()) out.push(...walk(full));
      else out.push(path.relative(stageDir, full).replace(/\\/g, '/'));
    }
    return out;
  };
  const stagedFiles = walk(stageDir);
  for (const f of stagedFiles) {
    if (EXCLUDED_PATTERNS.some((ex) => f.includes(ex))) {
      throw new Error(`Security check failed: excluded file "${f}" found in Lambda package!`);
    }
  }

  // Create ZIP
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(stageDir, false);
    archive.finalize();
  });

  const stats = fs.statSync(zipPath);
  console.log(`✓ Packaged ${zipPath} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);

  // Verify the handler loads from an extracted copy of the ZIP
  const verifyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chopelah-lambda-verify-'));
  try {
    await extract(zipPath, { dir: verifyDir });
    const probe = `
      import('./src/lambda.js').then(async ({ handler }) => {
        if (typeof handler !== 'function') throw new Error('handler export missing');
        const res = await handler({ httpMethod: 'GET', path: '/health', headers: {}, queryStringParameters: {} });
        const body = JSON.parse(res.body);
        if (res.statusCode !== 200 || body.status !== 'ok') {
          throw new Error('Unexpected health response: ' + res.body);
        }
        console.log('✓ Extracted Lambda handler verified:', res.statusCode, body);
      });
    `;
    execFileSync(process.execPath, ['--input-type=module', '-e', probe], {
      cwd: verifyDir,
      env: { ...process.env, STORAGE_MODE: 'dynamodb', AWS_REGION: 'us-east-1' },
      stdio: 'inherit',
    });
  } finally {
    fs.rmSync(verifyDir, { recursive: true, force: true });
  }
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}
